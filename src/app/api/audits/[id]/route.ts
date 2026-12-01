import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { getAudit } from '@/app/backend/services/audit.service';

export const GET = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req);
  return json(await getAudit(user, id));
});
