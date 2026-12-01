import { json } from '@/app/backend/lib/http';

// Any /api path without a handler — mirrors Express's 404 fallback.
const notFound = () => json({ message: 'Route not found' }, 404);
export { notFound as GET, notFound as POST, notFound as PATCH, notFound as PUT, notFound as DELETE };
