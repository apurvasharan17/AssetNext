import { Audit, Asset, User, Department, Allocation, type AuditDoc, type AuditResult, type IAudit, type UserDoc } from '../models';
import { HttpError } from '../lib/http';
import { log, notify } from '../lib/activity';

const isManager = (u: UserDoc) => ['Admin', 'Asset Manager'].includes(u.role);
const isAuditor = (audit: AuditDoc, u: UserDoc) => audit.auditorIds.some((id) => String(id) === String(u.id));

function counts(audit: AuditDoc) {
  const c = { total: audit.items.length, verified: 0, missing: 0, damaged: 0, unchecked: 0 };
  for (const it of audit.items) {
    if (it.result === 'Verified') c.verified++;
    else if (it.result === 'Missing') c.missing++;
    else if (it.result === 'Damaged') c.damaged++;
    else c.unchecked++;
  }
  return c;
}

async function summary(audit: AuditDoc) {
  const auditors = await User.find({ _id: { $in: audit.auditorIds } });
  const createdBy = await User.findById(audit.createdById);
  return {
    ...audit.toJSON(),
    items: undefined,
    auditorNames: auditors.map((a) => a.name),
    createdByName: createdBy?.name || 'Unknown',
    counts: counts(audit),
  };
}

async function detail(audit: AuditDoc) {
  const base = await summary(audit);
  const items = await Promise.all(audit.items.map(async (it) => {
    const [asset, checkedBy] = await Promise.all([
      Asset.findById(it.assetId),
      it.checkedById ? User.findById(it.checkedById) : null,
    ]);
    return {
      assetId: String(it.assetId),
      result: it.result,
      notes: it.notes,
      checkedAt: it.checkedAt,
      checkedByName: checkedBy?.name || null,
      asset: asset ? { id: asset.id, tag: asset.tag, name: asset.name, location: asset.location, status: asset.status } : null,
    };
  }));
  return { ...base, items };
}

// Resolve which assets fall inside the cycle's scope, snapshotted at creation.
async function assetsInScope(scopeType: IAudit['scopeType'], scopeValue?: string | null) {
  const all = await Asset.find({ status: { $ne: 'Disposed' } });
  if (scopeType === 'all') return all;
  if (scopeType === 'location') {
    const q = (scopeValue || '').toLowerCase();
    return all.filter((a) => (a.location || '').toLowerCase().includes(q));
  }
  // department: assets actively allocated to the department itself,
  // or to employees who belong to it.
  const deptUsers = await User.find({ departmentId: scopeValue });
  const userIds = new Set(deptUsers.map((u) => String(u.id)));
  const active = await Allocation.find({ status: 'Active' });
  const inDept = new Set(
    active
      .filter((al) =>
        (al.holderType === 'department' && String(al.holderId) === String(scopeValue)) ||
        (al.holderType === 'employee' && userIds.has(String(al.holderId))))
      .map((al) => String(al.assetId)),
  );
  return all.filter((a) => inDept.has(String(a.id)));
}

// Managers see every cycle; others only cycles they audit.
export async function listAudits(user: UserDoc) {
  const filter = isManager(user) ? {} : { auditorIds: user.id };
  const list = await Audit.find(filter).sort({ createdAt: -1 });
  return Promise.all(list.map(summary));
}

export async function getAudit(user: UserDoc, id: string) {
  const audit = await Audit.findById(id);
  if (!audit) throw new HttpError(404, 'Audit cycle not found');
  if (!isManager(user) && !isAuditor(audit, user)) {
    throw new HttpError(403, 'You are not assigned to this audit cycle');
  }
  return detail(audit);
}

export async function createAudit(
  actor: UserDoc,
  input: { name?: string; scopeType?: IAudit['scopeType']; scopeValue?: string; dateFrom?: string; dateTo?: string; auditorIds?: string[] },
) {
  const { name, scopeType = 'all', scopeValue, dateFrom, dateTo, auditorIds } = input;
  if (!name?.trim()) throw new HttpError(400, 'Give the cycle a name');
  if (!Array.isArray(auditorIds) || auditorIds.length === 0) {
    throw new HttpError(400, 'Assign at least one auditor');
  }
  if (scopeType !== 'all' && !scopeValue) throw new HttpError(400, 'Pick the department or location for the scope');

  let scopeLabel = 'All assets';
  if (scopeType === 'location') scopeLabel = `Location: ${scopeValue}`;
  if (scopeType === 'department') {
    const dept = await Department.findById(scopeValue);
    if (!dept) throw new HttpError(400, 'Unknown department');
    scopeLabel = `Department: ${dept.name}`;
  }

  const scoped = await assetsInScope(scopeType, scopeValue);
  if (scoped.length === 0) throw new HttpError(400, 'No assets match this scope — nothing to audit');

  const audit = await Audit.create({
    name: name.trim(),
    scopeType,
    scopeValue: scopeValue || null,
    scopeLabel,
    dateFrom: dateFrom || '',
    dateTo: dateTo || '',
    auditorIds,
    createdById: actor.id,
    items: scoped.map((a) => ({ assetId: a.id })),
  });
  await log(actor.id, `Created audit cycle "${audit.name}" (${scoped.length} assets)`);
  await Promise.all(auditorIds.map((id) =>
    notify(id, 'Audit Assigned', `You're an auditor on "${audit.name}" — ${scoped.length} assets to verify.`)));
  return summary(audit);
}

// Auditor marks an asset. One call per asset; re-marking overwrites while Open.
export async function markItem(user: UserDoc, id: string, assetId: string, input: { result?: string; notes?: string }) {
  const audit = await Audit.findById(id);
  if (!audit) throw new HttpError(404, 'Audit cycle not found');
  if (audit.status === 'Closed') throw new HttpError(400, 'This cycle is closed and locked');
  if (!isManager(user) && !isAuditor(audit, user)) {
    throw new HttpError(403, 'Only assigned auditors can mark assets in this cycle');
  }
  const { result, notes } = input;
  if (!['Verified', 'Missing', 'Damaged'].includes(result || '')) {
    throw new HttpError(400, 'Result must be Verified, Missing or Damaged');
  }
  const item = audit.items.find((it) => String(it.assetId) === assetId);
  if (!item) throw new HttpError(404, 'That asset is not part of this cycle');

  item.result = result as AuditResult;
  item.notes = notes || null;
  item.checkedById = user.id;
  item.checkedAt = new Date();
  await audit.save();

  if (result !== 'Verified') {
    const asset = await Asset.findById(assetId);
    await log(user.id, `Flagged ${asset?.tag} as ${result} in audit "${audit.name}"`);
    const managers = await User.find({ role: 'Asset Manager', status: 'Active' });
    await Promise.all(managers.map((m) =>
      notify(m.id, 'Audit Discrepancy Flagged', `${asset?.name} (${asset?.tag}) marked ${result} in "${audit.name}".`)));
  }
  return detail(audit);
}

// Close: locks the cycle and applies discrepancies to asset records.
export async function closeAudit(actor: UserDoc, id: string) {
  const audit = await Audit.findById(id);
  if (!audit) throw new HttpError(404, 'Audit cycle not found');
  if (audit.status === 'Closed') throw new HttpError(400, 'Already closed');

  let toLost = 0;
  let toPoor = 0;
  for (const it of audit.items) {
    const asset = await Asset.findById(it.assetId);
    if (!asset) continue;
    if (it.result === 'Missing') {
      asset.status = 'Lost';
      await asset.save();
      toLost++;
    } else if (it.result === 'Damaged') {
      asset.condition = 'Poor';
      await asset.save();
      toPoor++;
    }
  }

  audit.status = 'Closed';
  audit.closedById = actor.id;
  audit.closedAt = new Date();
  await audit.save();

  const c = counts(audit);
  await log(actor.id,
    `Closed audit "${audit.name}" — ${c.verified} verified, ${c.missing} missing (→ Lost), ${c.damaged} damaged, ${c.unchecked} unchecked`);
  await Promise.all(audit.auditorIds.map((uid) =>
    notify(uid, 'Audit Closed', `"${audit.name}" is closed. ${toLost} assets marked Lost, ${toPoor} conditions downgraded.`)));
  return detail(audit);
}
