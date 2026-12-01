'use client';

import { useEffect, useMemo, useState } from 'react';
import { bookingService, assetService } from '@/lib/api/services';
import { ApiError } from '@/lib/api/client';
import { Modal, Badge, TagChip, Empty, Loading, useToast, fmtDateTime, errMsg } from '@/components/ui';
import { useUser } from '@/context/AuthContext';
import type { Asset, Booking } from '@/types';

type DateLike = string | number | Date;

const DAY_START = 8;   // calendar shows 8:00–20:00
const DAY_END = 20;
const SPAN = DAY_END - DAY_START;

const startOfWeek = (d: DateLike) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
};
const addDays = (d: DateLike, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const toLocalInput = (d: DateLike) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};
const fmtT = (d: DateLike) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/* ---------- Book / reschedule form ---------- */
// Booking a slot needs `resource`; rescheduling only needs `booking` (its asset is embedded).
interface BookingFormProps { resource?: Pick<Asset, 'id' | 'name'> | null; booking?: Booking; onDone: () => void; onClose: () => void }

function BookingForm({ resource, booking, onDone, onClose }: BookingFormProps) {
  const toast = useToast();
  const defaultStart = () => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 1);
    return d;
  };
  const [form, setForm] = useState(booking ? {
    start: toLocalInput(booking.start), end: toLocalInput(booking.end), purpose: booking.purpose,
  } : {
    start: toLocalInput(defaultStart()), end: toLocalInput(addHours(defaultStart(), 1)), purpose: '',
  });
  const [clash, setClash] = useState('');
  const [busy, setBusy] = useState(false);

  function addHours(d: DateLike, n: number) { const x = new Date(d); x.setHours(x.getHours() + n); return x; }

  const save = async () => {
    setBusy(true);
    setClash('');
    try {
      const payload = { start: new Date(form.start).toISOString(), end: new Date(form.end).toISOString(), purpose: form.purpose };
      if (booking) {
        await bookingService.reschedule(booking.id, payload);
        toast('Booking rescheduled');
      } else {
        await bookingService.create({ ...payload, assetId: resource?.id });
        toast(`${resource?.name} booked ${fmtT(form.start)}–${fmtT(form.end)}`);
      }
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setClash(errMsg(e));
      else toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={booking ? `Reschedule ${booking.asset?.name}` : `Book ${resource?.name}`} onClose={onClose}
      footer={<>
        <button className="btn btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={busy}>
          {busy ? 'Checking…' : booking ? 'Save new time' : 'Book slot'}
        </button>
      </>}>
      <div className="field-row">
        <div className="field">
          <label>Starts</label>
          <input type="datetime-local" value={form.start} onChange={(e) => { setForm({ ...form, start: e.target.value }); setClash(''); }} />
        </div>
        <div className="field">
          <label>Ends</label>
          <input type="datetime-local" value={form.end} onChange={(e) => { setForm({ ...form, end: e.target.value }); setClash(''); }} />
        </div>
      </div>
      <div className="field">
        <label>Purpose</label>
        <input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="e.g. Sprint planning" />
      </div>
      {clash && (
        <div className="demo-box" style={{ background: 'var(--danger-soft)' }}>
          <b style={{ color: 'var(--danger)' }}>Slot unavailable</b>
          {clash}
        </div>
      )}
      <div className="field-hint">Back-to-back slots are fine — a booking may start exactly when another ends. You'll get a reminder 15 minutes before the slot.</div>
    </Modal>
  );
}

/* ---------- Weekly calendar ---------- */
function WeekCalendar({ bookings, weekStart, userId }: { bookings: Booking[]; weekStart: Date; userId: string }) {
  const days = [...Array(7)].map((_, i) => addDays(weekStart, i));
  const today = new Date();

  const blocksFor = (day: Date) => bookings
    .filter((b) => b.status !== 'Cancelled' && sameDay(new Date(b.start), day))
    .map((b) => {
      const s = new Date(b.start);
      const e = new Date(b.end);
      const startH = Math.max(s.getHours() + s.getMinutes() / 60, DAY_START);
      const endH = Math.min(e.getHours() + e.getMinutes() / 60 || DAY_END, DAY_END);
      if (endH <= DAY_START || startH >= DAY_END) return null;
      return {
        ...b,
        top: ((startH - DAY_START) / SPAN) * 100,
        height: Math.max(((endH - startH) / SPAN) * 100, 4),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="cal-week">
      <div className="cal-dayhead" />
      {days.map((d) => (
        <div key={d.toISOString()} className={`cal-dayhead ${sameDay(d, today) ? 'today' : ''}`}>
          {d.toLocaleDateString('en-IN', { weekday: 'short' })}
          <b>{d.getDate()}</b>
        </div>
      ))}
      <div className="cal-gutter" style={{ height: 560 }}>
        {[...Array(SPAN + 1)].map((_, i) => (
          <span key={i} className="cal-hour" style={{ top: `${(i / SPAN) * 100}%` }}>
            {String(DAY_START + i).padStart(2, '0')}
          </span>
        ))}
      </div>
      {days.map((d) => (
        <div key={d.toISOString()} className={`cal-col ${sameDay(d, today) ? 'today' : ''}`} style={{ height: 560 }}>
          {blocksFor(d).map((b) => (
            <div key={b.id}
              className={`cal-block ${b.status === 'Ongoing' ? 'ongoing' : ''} ${b.status === 'Completed' ? 'completed' : ''} ${b.userId === userId ? 'mine' : ''}`}
              style={{ top: `${b.top}%`, height: `${b.height}%` }}
              title={`${fmtT(b.start)}–${fmtT(b.end)} · ${b.userName}${b.purpose ? ` · ${b.purpose}` : ''}`}>
              <div className="cb-time">{fmtT(b.start)}–{fmtT(b.end)}</div>
              <div className="cb-who">{b.userName}{b.purpose ? ` · ${b.purpose}` : ''}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- Page ---------- */
export default function BookingsPage() {
  const { user } = useUser();
  const toast = useToast();

  const [resources, setResources] = useState<Asset[] | null>(null);
  const [resourceId, setResourceId] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [mine, setMine] = useState<Booking[] | null>(null);
  const [weekStart, setWeekStart] = useState(startOfWeek(new Date()));
  const [tab, setTab] = useState('calendar');
  const [booking, setBooking] = useState(false);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const resource = resources?.find((r) => r.id === resourceId);

  useEffect(() => {
    assetService.list({ shared: 'true' }).then((list) => {
      const bookable = list.filter((a) => !['Retired', 'Disposed', 'Lost'].includes(a.status));
      setResources(bookable);
      if (bookable.length) setResourceId((id) => id || bookable[0].id);
    }).catch((e) => toast(errMsg(e), 'error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCalendar = (): void => {
    if (resourceId) bookingService.list({ assetId: resourceId }).then(setBookings).catch(() => {});
  };
  const loadMine = (): void => {
    bookingService.list({ mine: 'true' }).then(setMine).catch(() => setMine([]));
  };

  useEffect(loadCalendar, [resourceId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(loadMine, []); // eslint-disable-line react-hooks/exhaustive-deps

  const reload = () => { loadCalendar(); loadMine(); };

  const cancel = async (b: Booking) => {
    setCancelling(b.id);
    try {
      await bookingService.cancel(b.id);
      toast('Booking cancelled');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setCancelling(null);
    }
  };

  const weekLabel = useMemo(() => {
    const end = addDays(weekStart, 6);
    return `${weekStart.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  }, [weekStart]);

  if (!resources) return <Loading />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Resource Booking</h1>
          <div className="page-sub">Time-slot booking of shared resources — overlaps are rejected by the server.</div>
        </div>
        {resource && <button className="btn btn-primary" onClick={() => setBooking(true)}>+ Book {resource.name}</button>}
      </div>

      {resources.length === 0 ? (
        <div className="card"><Empty icon="◷" title="No bookable resources yet"
          hint='Mark an asset as "shared/bookable" in the Asset Directory to see it here.' /></div>
      ) : (
        <>
          <div className="tabs">
            <button className={`tab ${tab === 'calendar' ? 'active' : ''}`} onClick={() => setTab('calendar')}>Calendar</button>
            <button className={`tab ${tab === 'mine' ? 'active' : ''}`} onClick={() => setTab('mine')}>My bookings</button>
          </div>

          {tab === 'calendar' && (
            <div className="card cal-card">
              <div className="cal-toolbar">
                <select value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
                  {resources.map((r) => <option key={r.id} value={r.id}>{r.tag} — {r.name}</option>)}
                </select>
                <div className="spacer" />
                <button className="btn btn-outline btn-sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
                <b className="small" style={{ minWidth: 130, textAlign: 'center' }}>{weekLabel}</b>
                <button className="btn btn-outline btn-sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>Today</button>
              </div>
              <WeekCalendar bookings={bookings} weekStart={weekStart} userId={user.id} />
            </div>
          )}

          {tab === 'mine' && (!mine ? <Loading /> : mine.length === 0 ? (
            <div className="card"><Empty icon="◷" title="You have no bookings" hint="Book a slot from the calendar tab." /></div>
          ) : (
            <div className="card table-wrap">
              <table className="data">
                <thead><tr><th>Resource</th><th>Slot</th><th>Purpose</th><th>Status</th><th style={{ width: 180 }}></th></tr></thead>
                <tbody>
                  {mine.map((b) => (
                    <tr key={b.id}>
                      <td><TagChip tag={b.asset?.tag} /> <span style={{ marginLeft: 6 }}>{b.asset?.name}</span></td>
                      <td className="mono">{fmtDateTime(b.start)} → {fmtT(b.end)}</td>
                      <td className="muted">{b.purpose || '—'}</td>
                      <td><Badge status={b.status} /></td>
                      <td style={{ textAlign: 'right' }}>
                        {['Upcoming', 'Ongoing'].includes(b.status) && (
                          <>
                            {b.status === 'Upcoming' && (
                              <button className="btn btn-ghost btn-sm" onClick={() => setRescheduling(b)}>Reschedule</button>
                            )}
                            <button className="btn btn-ghost btn-sm" disabled={cancelling === b.id} onClick={() => cancel(b)}>Cancel</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}

      {booking && resource && (
        <BookingForm resource={resource} onClose={() => setBooking(false)}
          onDone={() => { setBooking(false); reload(); }} />
      )}
      {rescheduling && (
        <BookingForm booking={rescheduling} resource={resource} onClose={() => setRescheduling(null)}
          onDone={() => { setRescheduling(null); reload(); }} />
      )}
    </>
  );
}
