import { Asset, Allocation, Maintenance, User, Category, Counter, ASSET_STATUSES, type UserDoc, type IAsset, type AssetStatus } from '../models';
import { HttpError } from '../lib/http';
import { log } from '../lib/activity';

async function nextTag(): Promise<string> {
  const c = await Counter.findOneAndUpdate(
    { _id: 'assetTag' },
    { $inc: { seq: 1 } },
    { upsert: true, new: true },
  );
  return `AF-${String(c!.seq).padStart(4, '0')}`;
}

export interface AssetFilters {
  query?: string | null;
  categoryId?: string | null;
  status?: string | null;
  shared?: string | null;
}

// query matches tag, name, serial or location (case-insensitive)
export async function listAssets({ query, categoryId, status, shared }: AssetFilters) {
  const filter: Record<string, unknown> = {};
  if (categoryId) filter.categoryId = categoryId;
  if (status) filter.status = status;
  if (shared === 'true') filter.shared = true;
  if (query?.trim()) {
    const rx = new RegExp(query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ tag: rx }, { name: rx }, { serial: rx }, { location: rx }];
  }
  return Asset.find(filter).sort({ tag: 1 });
}

export async function getAsset(id: string) {
  const asset = await Asset.findById(id);
  if (!asset) throw new HttpError(404, 'Asset not found');
  return asset;
}

// Allocation + maintenance history for one asset, holder names embedded
export async function assetHistory(id: string) {
  const [allocations, maintenance] = await Promise.all([
    Allocation.find({ assetId: id }).sort({ allocatedAt: -1 }),
    Maintenance.find({ assetId: id }).sort({ createdAt: -1 }),
  ]);
  const withNames = await Promise.all(allocations.map(async (a) => {
    const holder = await User.findById(a.holderId);
    return { ...a.toJSON(), holderName: holder?.name || 'Unknown' };
  }));
  const maintWithNames = await Promise.all(maintenance.map(async (m) => {
    const by = await User.findById(m.raisedById);
    return { ...m.toJSON(), raisedByName: by?.name || 'Unknown' };
  }));
  return { allocations: withNames, maintenance: maintWithNames };
}

type AssetInput = Partial<Omit<IAsset, 'cost'>> & { cost?: number | string };

export async function createAsset(actor: UserDoc, input: AssetInput) {
  const { name, categoryId, serial, acquisitionDate, cost, condition, location, shared, customValues, photo } = input;
  if (!name?.trim()) throw new HttpError(400, 'Asset name is required');
  if (!categoryId) throw new HttpError(400, 'Category is required');
  if (!(await Category.findById(categoryId))) throw new HttpError(400, 'Unknown category');
  const asset = await Asset.create({
    tag: await nextTag(),
    name: name.trim(),
    categoryId,
    serial: serial || '',
    acquisitionDate: acquisitionDate || '',
    cost: Number(cost) || 0,
    condition: condition || 'Good',
    location: location || '',
    shared: !!shared,
    customValues: customValues || {},
    photo: photo || null,
  });
  await log(actor.id, `Registered asset ${asset.tag} (${asset.name})`);
  return asset;
}

const EDITABLE = ['name', 'categoryId', 'serial', 'acquisitionDate', 'cost', 'condition', 'location', 'shared', 'customValues', 'photo'] as const;

export async function updateAsset(actor: UserDoc, id: string, input: AssetInput & { status?: AssetStatus }) {
  const asset = await getAsset(id);
  for (const k of EDITABLE) {
    if (input[k] !== undefined) asset.set(k, input[k]);
  }
  if (input.status !== undefined) {
    if (!ASSET_STATUSES.includes(input.status)) throw new HttpError(400, 'Unknown asset status');
    // Statuses driven by workflows (Allocated, Under Maintenance, Reserved) are
    // set by their modules; manual override here covers Lost/Retired/Disposed/Available.
    if (asset.status !== input.status) {
      await log(actor.id, `Changed status of ${asset.tag}: ${asset.status} → ${input.status}`);
      asset.status = input.status;
    }
  }
  await asset.save();
  await log(actor.id, `Updated asset ${asset.tag}`);
  return asset;
}
