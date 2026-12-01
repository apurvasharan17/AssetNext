import { Transfer, Allocation, Asset, User, type TransferDoc, type UserDoc } from '../models';
import { HttpError } from '../lib/http';
import { log, notify } from '../lib/activity';
import { holderName } from './allocation.service';

async function enrich(t: TransferDoc) {
  const asset = await Asset.findById(t.assetId);
  const requestedBy = await User.findById(t.requestedById);
  return {
    ...t.toJSON(),
    asset: asset ? { id: asset.id, tag: asset.tag, name: asset.name } : null,
    fromName: await holderName('employee', t.fromHolderId),
    toName: await holderName('employee', t.toHolderId),
    requestedByName: requestedBy?.name || 'Unknown',
  };
}

export async function listTransfers() {
  const list = await Transfer.find().sort({ createdAt: -1 });
  return Promise.all(list.map(enrich));
}

// Any authenticated user can request a transfer (employees initiate them).
export async function requestTransfer(actor: UserDoc, input: { assetId?: string; toHolderId?: string }) {
  const { assetId, toHolderId } = input;
  if (!assetId || !toHolderId) throw new HttpError(400, 'Asset and new holder are required');
  const asset = await Asset.findById(assetId);
  if (!asset) throw new HttpError(404, 'Asset not found');
  const current = await Allocation.findOne({ assetId, status: 'Active' });
  if (!current) throw new HttpError(400, `${asset.tag} is not currently allocated — allocate it directly instead.`);
  if (String(current.holderId) === String(toHolderId)) {
    throw new HttpError(400, 'That person already holds this asset');
  }
  const existing = await Transfer.findOne({ assetId, status: 'Requested' });
  if (existing) throw new HttpError(409, `A transfer for ${asset.tag} is already pending approval`);

  const t = await Transfer.create({
    assetId,
    fromHolderId: current.holderId,
    toHolderId,
    requestedById: actor.id,
  });
  await log(actor.id, `Requested transfer of ${asset.tag}`);
  // Alert every Asset Manager that an approval is waiting.
  const managers = await User.find({ role: 'Asset Manager', status: 'Active' });
  await Promise.all(managers.map((m) =>
    notify(m.id, 'Transfer Requested', `Transfer of ${asset.name} (${asset.tag}) awaits approval.`)));
  return enrich(t);
}

async function pendingTransfer(id: string) {
  const t = await Transfer.findById(id);
  if (!t) throw new HttpError(404, 'Transfer not found');
  if (t.status !== 'Requested') throw new HttpError(400, `This transfer is already ${t.status.toLowerCase()}`);
  return t;
}

// Approve: close the old allocation, open the new one — history updates automatically.
export async function approveTransfer(actor: UserDoc, id: string) {
  const t = await pendingTransfer(id);
  const current = await Allocation.findOne({ assetId: t.assetId, status: 'Active' });
  if (current) {
    current.status = 'Returned';
    current.returnedAt = new Date();
    current.checkinNotes = 'Closed by approved transfer';
    await current.save();
  }
  await Allocation.create({
    assetId: t.assetId,
    holderType: 'employee',
    holderId: t.toHolderId,
    allocatedById: actor.id,
    expectedReturn: current?.expectedReturn || null,
  });

  t.status = 'Approved';
  t.decidedById = actor.id;
  t.decidedAt = new Date();
  await t.save();

  const asset = await Asset.findById(t.assetId);
  await log(actor.id, `Approved transfer of ${asset?.tag} — re-allocated`);
  await notify(t.toHolderId, 'Transfer Approved', `${asset?.name} (${asset?.tag}) is now allocated to you.`);
  await notify(t.requestedById, 'Transfer Approved', `Your transfer request for ${asset?.tag} was approved.`);
  return enrich(t);
}

export async function rejectTransfer(actor: UserDoc, id: string) {
  const t = await pendingTransfer(id);
  t.status = 'Rejected';
  t.decidedById = actor.id;
  t.decidedAt = new Date();
  await t.save();
  const asset = await Asset.findById(t.assetId);
  await log(actor.id, `Rejected transfer of ${asset?.tag}`);
  await notify(t.requestedById, 'Transfer Rejected', `Your transfer request for ${asset?.tag} was rejected.`);
  return enrich(t);
}
