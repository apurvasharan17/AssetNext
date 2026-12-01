import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listMaintenance, raiseRequest } from '@/app/backend/services/maintenance.service';

export const GET = route(async (req) => {
  await authorize(req);
  return json(await listMaintenance(req.nextUrl.searchParams.get('status')));
});

// Any authenticated user can raise a request.
export const POST = route(async (req) => {
  const user = await authorize(req);
  return json(await raiseRequest(user, await body(req)), 201);
});
