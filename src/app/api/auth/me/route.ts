import { route, json } from '@/app/backend/lib/http';
import { requireAuth } from '@/app/backend/lib/auth';

export const GET = route(async (req) => json(await requireAuth(req)));
