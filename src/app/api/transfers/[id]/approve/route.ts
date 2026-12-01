import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { approveTransfer } from '@/app/backend/services/transfer.service';

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req, 'Admin', 'Asset Manager', 'Department Head');
  return json(await approveTransfer(user, id));
});
