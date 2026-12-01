import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { updateEmployee } from '@/app/backend/services/org.service';

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req, 'Admin');
  return json(await updateEmployee(user, id, await body(req)));
});
