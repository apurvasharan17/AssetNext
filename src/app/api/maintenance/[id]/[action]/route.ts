import { route, json, body, HttpError } from '@/app/backend/lib/http';
import { authorize } from '@/app/backend/lib/auth';
import { applyAction, isMaintenanceAction } from '@/app/backend/services/maintenance.service';

// POST /api/maintenance/:id/(approve|reject|assign|start|resolve)
export const POST = route<{ id: string; action: string }>(async (req, { id, action }) => {
  if (!isMaintenanceAction(action)) throw new HttpError(404, 'Route not found');
  const user = await authorize(req, 'Admin', 'Asset Manager');
  return json(await applyAction(user, id, action, await body(req)));
});
