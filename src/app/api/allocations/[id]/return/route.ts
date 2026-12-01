import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { returnAllocation } from '@/app/backend/services/allocation.service';

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await returnAllocation(user, id, await body(req)));
});
