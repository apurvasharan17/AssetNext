import { route, json } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { cancelBooking } from '@/app/backend/services/booking.service';

export const POST = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req);
  return json(await cancelBooking(user, id));
});
