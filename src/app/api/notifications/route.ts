import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listNotifications } from '@/app/backend/services/activity.service';
import { maybeSweepReminders } from '@/app/backend/services/booking.service';

export const GET = route(async (req) => {
  const user = await authorize(req);
  // The app polls this on every page change — a cheap moment to send due reminders.
  await maybeSweepReminders();
  return json(await listNotifications(user));
});
