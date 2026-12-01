import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { rescheduleBooking } from '@/app/backend/services/booking.service';

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const user = await authorize(req);
  return json(await rescheduleBooking(user, id, await body(req)));
});
