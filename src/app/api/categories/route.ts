import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listCategories, createCategory } from '@/app/backend/services/org.service';

export const GET = route(async (req) => {
  await authorize(req);
  return json(await listCategories());
});

export const POST = route(async (req) => {
  const user = await authorize(req, 'Admin');
  return json(await createCategory(user, await body(req)), 201);
});
