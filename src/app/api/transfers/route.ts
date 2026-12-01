import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listTransfers, requestTransfer } from '@/app/backend/services/transfer.service';

export const GET = route(async (req) => {
  await authorize(req);
  return json(await listTransfers());
});

// Any authenticated user can request a transfer.
export const POST = route(async (req) => {
  const user = await authorize(req);
  return json(await requestTransfer(user, await body(req)), 201);
});
