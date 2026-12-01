import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { closeAudit } from '@/app/backend/services/audit.service';

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await closeAudit(user, id));
});
