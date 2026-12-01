import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { markItem } from '@/app/backend/services/audit.service';

export const POST = route<{ id: string; assetId: string }>(async (req, { id, assetId }) => {
  const user = await authorize(req);
  return json(await markItem(user, id, assetId, await body(req)));
});
