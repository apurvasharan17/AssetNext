import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listEmployees } from '@/app/backend/services/org.service';

export const GET = route(async (req) => {
  await authorize(req);
  return json(await listEmployees());
});
