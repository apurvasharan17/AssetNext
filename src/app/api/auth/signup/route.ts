import { route, json, body } from '@/app/backend/lib/http';
import { signup } from '@/app/backend/services/auth.service';

export const POST = route(async (req) => json(await signup(await body(req)), 201));
