import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listLogs } from '@/app/backend/services/activity.service';

export const GET = route(async (req) => {
  const user = await authorize(req);
  return json(await listLogs(user, req.nextUrl.searchParams.get('limit')));
});
