import { route, json, body } from '@/app/backend/lib/http';
import { login } from '@/app/backend/services/auth.service';

export const POST = route(async (req) => json(await login(await body(req))));
