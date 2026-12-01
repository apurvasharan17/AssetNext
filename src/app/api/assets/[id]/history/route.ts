import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { assetHistory } from '@/app/backend/services/asset.service';

export const GET = route<{ id: string }>(async (req, { id }) => {
  await authorize(req);
  return json(await assetHistory(id));
});
