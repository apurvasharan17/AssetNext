import { Booking, Asset, User, type BookingDoc, type IBooking, type UserDoc } from '../models';
import { HttpError } from '../lib/http';
import { log, notify } from '../lib/activity';
import { fmtTime, fmtDay } from '../lib/time';

// Status is derived from time, except Cancelled which is stored.
function derivedStatus(b: Pick<IBooking, 'status' | 'start' | 'end'>): IBooking['status'] {
  if (b.status === 'Cancelled') return 'Cancelled';
  const now = new Date();
  if (now >= b.end) return 'Completed';
  if (now >= b.start) return 'Ongoing';
  return 'Upcoming';
}

async function enrich(b: BookingDoc) {
  const [asset, user] = await Promise.all([Asset.findById(b.assetId), User.findById(b.userId)]);
  return {
    ...b.toJSON(),
    status: derivedStatus(b),
    asset: asset ? { id: asset.id, tag: asset.tag, name: asset.name } : null,
    userName: user?.name || 'Unknown',
  };
}

// THE overlap rule: two slots overlap iff start < other.end AND end > other.start.
// Back-to-back (10:00 start after a 10:00 end) is NOT an overlap.
function findOverlap(assetId: unknown, start: Date, end: Date, excludeId: string | null = null) {
  const filter: Record<string, unknown> = {
    assetId,
    status: { $ne: 'Cancelled' },
    start: { $lt: end },
    end: { $gt: start },
  };
  if (excludeId) filter._id = { $ne: excludeId };
  return Booking.findOne(filter);
}

function validateSlot(start: Date, end: Date) {
  if (isNaN(start.getTime()) || isNaN(end.getTime())) throw new HttpError(400, 'Start and end times are required');
  if (end <= start) throw new HttpError(400, 'End time must be after start time');
  if (end.getTime() - start.getTime() > 24 * 3600000) throw new HttpError(400, 'Bookings are limited to 24 hours');
}

const toDate = (v: unknown) => (v == null || v === '' ? new Date(NaN) : new Date(v as string));

export async function listBookings(user: UserDoc, params: { assetId?: string | null; mine?: string | null }) {
  const filter: Record<string, unknown> = {};
  if (params.assetId) filter.assetId = params.assetId;
  if (params.mine === 'true') filter.userId = user.id;
  const list = await Booking.find(filter).sort({ start: 1 });
  return Promise.all(list.map(enrich));
}

export async function createBooking(user: UserDoc, input: { assetId?: string; start?: string; end?: string; purpose?: string }) {
  const { assetId, purpose } = input;
  const start = toDate(input.start);
  const end = toDate(input.end);
  validateSlot(start, end);
  if (end <= new Date()) throw new HttpError(400, 'This slot is entirely in the past');

  const asset = await Asset.findById(assetId);
  if (!asset) throw new HttpError(404, 'Resource not found');
  if (!asset.shared) throw new HttpError(400, `${asset.tag} is not a shared/bookable resource`);

  const clash = await findOverlap(assetId, start, end);
  if (clash) {
    throw new HttpError(409,
      `${asset.name} is already booked ${fmtTime(clash.start)}–${fmtTime(clash.end)} on ${fmtDay(clash.start)}. Pick a slot that starts at or after ${fmtTime(clash.end)}, or ends by ${fmtTime(clash.start)}.`);
  }

  const booking = await Booking.create({ assetId, userId: user.id, start, end, purpose: purpose || '' });
  await log(user.id, `Booked ${asset.tag} (${fmtTime(start)}–${fmtTime(end)})`);
  await notify(user.id, 'Booking Confirmed', `${asset.name} booked ${fmtDay(start)} ${fmtTime(start)}–${fmtTime(end)}.`);
  return enrich(booking);
}

async function ownedActiveBooking(user: UserDoc, id: string, verb: string) {
  const b = await Booking.findById(id);
  if (!b) throw new HttpError(404, 'Booking not found');
  const isOwner = String(b.userId) === String(user.id);
  if (!isOwner && !['Admin', 'Asset Manager'].includes(user.role)) {
    throw new HttpError(403, `You can only ${verb} your own bookings`);
  }
  return b;
}

// Reschedule — re-runs overlap validation excluding itself
export async function rescheduleBooking(user: UserDoc, id: string, input: { start?: string; end?: string; purpose?: string }) {
  const b = await ownedActiveBooking(user, id, 'reschedule');
  if (b.status === 'Cancelled') throw new HttpError(400, 'This booking is cancelled');
  if (derivedStatus(b) === 'Completed') throw new HttpError(400, 'This booking has already ended');

  const start = input.start !== undefined ? toDate(input.start) : b.start;
  const end = input.end !== undefined ? toDate(input.end) : b.end;
  validateSlot(start, end);

  const asset = await Asset.findById(b.assetId);
  const clash = await findOverlap(b.assetId, start, end, b.id);
  if (clash) {
    throw new HttpError(409,
      `${asset?.name} is already booked ${fmtTime(clash.start)}–${fmtTime(clash.end)} then. Pick a non-overlapping slot.`);
  }

  b.start = start;
  b.end = end;
  if (input.purpose !== undefined) b.purpose = input.purpose;
  b.reminderSent = false; // new time, new reminder
  await b.save();
  await log(user.id, `Rescheduled ${asset?.tag} booking to ${fmtTime(start)}–${fmtTime(end)}`);
  await notify(b.userId, 'Booking Rescheduled', `${asset?.name} moved to ${fmtTime(start)}–${fmtTime(end)}.`);
  return enrich(b);
}

export async function cancelBooking(user: UserDoc, id: string) {
  const b = await ownedActiveBooking(user, id, 'cancel');
  if (b.status === 'Cancelled') throw new HttpError(400, 'Already cancelled');
  if (derivedStatus(b) === 'Completed') throw new HttpError(400, 'This booking has already ended');
  b.status = 'Cancelled';
  await b.save();
  const asset = await Asset.findById(b.assetId);
  await log(user.id, `Cancelled ${asset?.tag} booking`);
  await notify(b.userId, 'Booking Cancelled', `Your booking for ${asset?.name} was cancelled.`);
  return enrich(b);
}

/**
 * Reminds bookers 15 minutes before start. The Express server ran this on a
 * setInterval; serverless has no long-lived process, so it is triggered
 * (a) on every notifications fetch, throttled below, and (b) by the
 * optional Vercel Cron route /api/cron/reminders.
 */
export async function reminderSweep(): Promise<number> {
  const now = new Date();
  const soon = new Date(now.getTime() + 15 * 60000);
  const due = await Booking.find({
    status: { $ne: 'Cancelled' },
    reminderSent: { $ne: true },
    start: { $gt: now, $lte: soon },
  });
  for (const b of due) {
    // Claim atomically so two concurrent sweeps never double-notify.
    const claimed = await Booking.updateOne({ _id: b._id, reminderSent: { $ne: true } }, { reminderSent: true });
    if (!claimed.modifiedCount) continue;
    const asset = await Asset.findById(b.assetId);
    await notify(b.userId, 'Booking Reminder', `${asset?.name || 'Your resource'} booking starts at ${fmtTime(b.start)}.`);
  }
  return due.length;
}

let lastSweep = 0;
/** Runs reminderSweep at most once a minute per warm instance. */
export async function maybeSweepReminders() {
  if (Date.now() - lastSweep < 60000) return;
  lastSweep = Date.now();
  await reminderSweep().catch((e) => console.error('reminder sweep:', e.message));
}
