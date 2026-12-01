import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listAllocations, createAllocation } from '@/app/backend/services/allocation.service';

// GET /api/allocations?status=Active|Returned
export const GET = route(async (req) => {
  await authorize(req);
  return json(await listAllocations(req.nextUrl.searchParams.get('status')));
});

export const POST = route(async (req) => {
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await createAllocation(user, await body(req)), 201);
});
