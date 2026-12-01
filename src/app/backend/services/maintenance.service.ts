import { Maintenance, Asset, User, Allocation, type MaintenanceDoc, type MaintenanceStatus, type UserDoc } from '../models';
import { HttpError } from '../lib/http';
import { log, notify } from '../lib/activity';

async function enrich(m: MaintenanceDoc) {
  const [asset, raisedBy] = await Promise.all([Asset.findById(m.assetId), User.findById(m.raisedById)]);
  return {
    ...m.toJSON(),
    asset: asset ? { id: asset.id, tag: asset.tag, name: asset.name, status: asset.status } : null,
    raisedByName: raisedBy?.name || 'Unknown',
  };
}

async function notifyManagers(type: string, message: string) {
  const managers = await User.find({ role: 'Asset Manager', status: 'Active' });
  await Promise.all(managers.map((m) => notify(m.id, type, message)));
}

// Each action is only legal from specific states — the workflow is enforced here.
export const TRANSITIONS = {
  approve: { from: ['Pending'], to: 'Approved' },
  reject: { from: ['Pending'], to: 'Rejected' },
  assign: { from: ['Approved'], to: 'Technician Assigned' },
  start: { from: ['Technician Assigned'], to: 'In Progress' },
  resolve: { from: ['In Progress', 'Technician Assigned'], to: 'Resolved' },
} as const satisfies Record<string, { from: readonly MaintenanceStatus[]; to: MaintenanceStatus }>;
export type MaintenanceAction = keyof typeof TRANSITIONS;
export const isMaintenanceAction = (a: string): a is MaintenanceAction => a in TRANSITIONS;

export async function listMaintenance(status?: string | null) {
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  const list = await Maintenance.find(filter).sort({ createdAt: -1 });
  return Promise.all(list.map(enrich));
}

// Raise a request — any authenticated user (the asset's holder in practice).
export async function raiseRequest(
  user: UserDoc,
  input: { assetId?: string; issue?: string; priority?: 'Low' | 'Medium' | 'High'; photo?: string },
) {
  const { assetId, issue, priority, photo } = input;
  if (!assetId) throw new HttpError(400, 'Select the asset that needs repair');
  if (!issue?.trim()) throw new HttpError(400, 'Describe the issue');
  const asset = await Asset.findById(assetId);
  if (!asset) throw new HttpError(404, 'Asset not found');
  if (['Retired', 'Disposed'].includes(asset.status)) {
    throw new HttpError(400, `${asset.tag} is ${asset.status} — maintenance requests aren't applicable`);
  }
  const open = await Maintenance.findOne({ assetId, status: { $nin: ['Resolved', 'Rejected'] } });
  if (open) throw new HttpError(409, `${asset.tag} already has an open maintenance request (${open.status})`);

  const m = await Maintenance.create({
    assetId,
    raisedById: user.id,
    issue: issue.trim(),
    priority: priority || 'Medium',
    photo: photo || null,
  });
  await log(user.id, `Raised maintenance request for ${asset.tag} (${m.priority})`);
  await notifyManagers('Maintenance Request', `${asset.name} (${asset.tag}) needs approval: "${m.issue.slice(0, 60)}"`);
  return enrich(m);
}

// One handler for all workflow actions, gated by TRANSITIONS.
export async function applyAction(
  actor: UserDoc,
  id: string,
  action: MaintenanceAction,
  input: { technician?: string; resolutionNotes?: string },
) {
  const t = TRANSITIONS[action];
  const m = await Maintenance.findById(id);
  if (!m) throw new HttpError(404, 'Maintenance request not found');
  if (!(t.from as readonly MaintenanceStatus[]).includes(m.status)) {
    throw new HttpError(400, `Cannot ${action} a request that is ${m.status}`);
  }

  const asset = await Asset.findById(m.assetId);

  if (action === 'assign') {
    if (!input.technician?.trim()) throw new HttpError(400, 'Technician name is required');
    m.technician = input.technician.trim();
  }
  if (action === 'approve') {
    m.decidedAt = new Date();
    // Work is approved to start — the asset leaves circulation.
    if (asset && !['Lost', 'Retired', 'Disposed'].includes(asset.status)) {
      asset.status = 'Under Maintenance';
      await asset.save();
    }
  }
  if (action === 'reject') {
    m.decidedAt = new Date();
  }
  if (action === 'resolve') {
    m.resolvedAt = new Date();
    if (input.resolutionNotes) m.resolutionNotes = input.resolutionNotes;
    // Back into circulation: Allocated if someone still holds it, else Available.
    if (asset && asset.status === 'Under Maintenance') {
      const activeAlloc = await Allocation.findOne({ assetId: asset.id, status: 'Active' });
      asset.status = activeAlloc ? 'Allocated' : 'Available';
      await asset.save();
    }
  }

  m.status = t.to;
  await m.save();

  const messages: Record<MaintenanceAction, string> = {
    approve: `Approved maintenance for ${asset?.tag}`,
    reject: `Rejected maintenance for ${asset?.tag}`,
    assign: `Assigned ${asset?.tag} maintenance to ${m.technician}`,
    start: `Started maintenance work on ${asset?.tag}`,
    resolve: `Resolved maintenance for ${asset?.tag}`,
  };
  await log(actor.id, messages[action]);
  if (action === 'approve' || action === 'reject' || action === 'resolve') {
    await notify(m.raisedById, `Maintenance ${t.to}`, `Your request for ${asset?.name} (${asset?.tag}) is now ${t.to}.`);
  }
  return enrich(m);
}
