import { json } from '@/app/backend/lib/http';

// Always 200 regardless of whether the email exists — no account enumeration.
export const POST = async () => json({ message: 'If that email exists, a reset link has been sent.' });
