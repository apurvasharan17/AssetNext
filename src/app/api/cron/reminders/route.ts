import { route, json, HttpError } from '@/app/backend/lib/http';
import { reminderSweep } from '@/app/backend/services/booking.service';

// Optional: point Vercel Cron (Pro plan) or any external scheduler here. Vercel sends
// `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
export const GET = route(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    throw new HttpError(401, 'Unauthorized');
  }
  return json({ sent: await reminderSweep() });
});
