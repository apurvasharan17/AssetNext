import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listAssets, createAsset } from '@/app/backend/services/asset.service';

// GET /api/assets?query=&categoryId=&status=&shared=
export const GET = route(async (req) => {
  await authorize(req);
  const q = req.nextUrl.searchParams;
  return json(await listAssets({
    query: q.get('query'),
    categoryId: q.get('categoryId'),
    status: q.get('status'),
    shared: q.get('shared'),
  }));
});

export const POST = route(async (req) => {
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await createAsset(user, await body(req)), 201);
});
