import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listDepartments, createDepartment } from '@/app/backend/services/org.service';

export const GET = route(async (req) => {
  await authorize(req);
  return json(await listDepartments());
});

export const POST = route(async (req) => {
  const user = await authorize(req, 'Admin');
  return json(await createDepartment(user, await body(req)), 201);
});
