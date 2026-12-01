import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listAudits, createAudit } from '@/app/backend/services/audit.service';

export const GET = route(async (req) => {
  const user = await authorize(req);
  return json(await listAudits(user));
});

export const POST = route(async (req) => {
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await createAudit(user, await body(req)), 201);
});
