import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { readAllNotifications } from '@/app/backend/services/activity.service';

export const POST = route(async (req) => {
  const user = await authorize(req);
  await readAllNotifications(user);
  return json({ ok: true });
});
