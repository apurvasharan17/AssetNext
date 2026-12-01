import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { getAsset, updateAsset } from '@/app/backend/services/asset.service';

export const GET = route<{ id: string }>(async (req, { id }) => {
  await authorize(req);
  return json(await getAsset(id));
});

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await updateAsset(user, id, await body(req)));
});
