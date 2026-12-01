import { route, json, body } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { listBookings, createBooking } from '@/app/backend/services/booking.service';

// GET /api/bookings?assetId=&mine=true
export const GET = route(async (req) => {
  const user = await authorize(req);
  const q = req.nextUrl.searchParams;
  return json(await listBookings(user, { assetId: q.get('assetId'), mine: q.get('mine') }));
});

export const POST = route(async (req) => {
  const user = await authorize(req);
  return json(await createBooking(user, await body(req)), 201);
});
