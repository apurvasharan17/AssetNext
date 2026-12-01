import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { dashboardStats } from '@/app/backend/services/stats.service';

export const GET = route(async (req) => {
  await authorize(req);
  return json(await dashboardStats());
});
