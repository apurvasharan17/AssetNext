import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { readNotification } from '@/app/backend/services/activity.service';

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req);
  await readNotification(user, id);
  return json({ ok: true });
});
