import type { Types } from 'mongoose';
import { Allocation, Asset, Department, User, type AllocationDoc, type UserDoc } from '../models';
import { HttpError } from '../lib/http';
import { log, notify } from '../lib/activity';

type Id = Types.ObjectId | string;

export async function holderName(holderType: 'employee' | 'department', holderId: Id): Promise<string> {
  if (holderType === 'department') return (await Department.findById(holderId))?.name || 'Unknown department';
  return (await User.findById(holderId))?.name || 'Unknown';
}

async function enrich(alloc: AllocationDoc) {
  const asset = await Asset.findById(alloc.assetId);
  return {
    ...alloc.toJSON(),
    asset: asset ? { id: asset.id, tag: asset.tag, name: asset.name, status: asset.status } : null,
    holderName: await holderName(alloc.holderType, alloc.holderId),
  };
}

export async function listAllocations(status?: string | null) {
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  const list = await Allocation.find(filter).sort({ allocatedAt: -1 });
  return Promise.all(list.map(enrich));
}

// The double-allocation conflict rule lives HERE, not in the UI.
export async function createAllocation(
  actor: UserDoc,
  input: { assetId?: string; holderType?: 'employee' | 'department'; holderId?: string; expectedReturn?: string },
) {
  const { assetId, holderType = 'employee', holderId, expectedReturn } = input;
  if (!assetId || !holderId) throw new HttpError(400, 'Asset and holder are required');
  const asset = await Asset.findById(assetId);
  if (!asset) throw new HttpError(404, 'Asset not found');

  if (asset.status === 'Allocated') {
    const current = await Allocation.findOne({ assetId, status: 'Active' });
    const name = current ? await holderName(current.holderType, current.holderId) : 'someone';
    throw new HttpError(409, `${asset.tag} is currently held by ${name}. Raise a transfer request instead.`);
  }
  if (asset.status !== 'Available') {
    throw new HttpError(409, `${asset.tag} is ${asset.status} and cannot be allocated right now.`);
  }

  const alloc = await Allocation.create({
    assetId,
    holderType,
    holderId,
    allocatedById: actor.id,
    expectedReturn: expectedReturn ? new Date(expectedReturn) : null,
  });
  asset.status = 'Allocated';
  await asset.save();

  const name = await holderName(holderType, holderId);
  await log(actor.id, `Allocated ${asset.tag} to ${name}`);
  if (holderType === 'employee') {
    await notify(holderId, 'Asset Assigned', `${asset.name} (${asset.tag}) has been allocated to you.`);
  } else {
    const dept = await Department.findById(holderId);
    if (dept?.headId) await notify(dept.headId, 'Asset Assigned', `${asset.name} (${asset.tag}) has been allocated to ${dept.name}.`);
  }
  return enrich(alloc);
}

// Check-in: closes the allocation, asset reverts to Available
export async function returnAllocation(actor: UserDoc, id: string, input: { checkinNotes?: string; condition?: string }) {
  const alloc = await Allocation.findById(id);
  if (!alloc) throw new HttpError(404, 'Allocation not found');
  if (alloc.status !== 'Active') throw new HttpError(400, 'This allocation is already closed');

  const { checkinNotes, condition } = input;
  alloc.status = 'Returned';
  alloc.returnedAt = new Date();
  alloc.checkinNotes = checkinNotes || null;
  await alloc.save();

  const asset = await Asset.findById(alloc.assetId);
  if (asset) {
    asset.status = 'Available';
    if (condition) asset.condition = condition;
    await asset.save();
    await log(actor.id, `Checked in ${asset.tag} — back to Available`);
    if (alloc.holderType === 'employee') {
      await notify(alloc.holderId, 'Return Recorded', `${asset.name} (${asset.tag}) has been checked in.`);
    }
  }
  return enrich(alloc);
}
