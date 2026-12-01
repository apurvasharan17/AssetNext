import { Asset, Allocation, Booking, Maintenance, Transfer, User, Category, Department, type AllocationDoc } from '../models';
import { zonedParts } from '../lib/time';

export async function dashboardStats() {
  const now = new Date();
  const in14 = new Date(now.getTime() + 14 * 86400000);

  const [assetsAvailable, assetsAllocated, maintenanceToday, activeBookings, pendingTransfers] = await Promise.all([
    Asset.countDocuments({ status: 'Available' }),
    Asset.countDocuments({ status: 'Allocated' }),
    Maintenance.countDocuments({ status: { $nin: ['Resolved', 'Rejected'] } }),
    // Stored status stays "Upcoming" until cancelled, so filter on time instead.
    Booking.countDocuments({ status: { $ne: 'Cancelled' }, end: { $gt: now } }),
    Transfer.countDocuments({ status: 'Requested' }),
  ]);

  const enrich = (allocs: AllocationDoc[]) =>
    Promise.all(allocs.map(async (a) => {
      const [asset, holder] = await Promise.all([Asset.findById(a.assetId), User.findById(a.holderId)]);
      return { ...a.toJSON(), asset, holder };
    }));

  const [overdue, upcoming] = await Promise.all([
    Allocation.find({ status: 'Active', expectedReturn: { $ne: null, $lt: now } }),
    Allocation.find({ status: 'Active', expectedReturn: { $gte: now, $lte: in14 } }),
  ]);

  return {
    assetsAvailable,
    assetsAllocated,
    maintenanceToday,
    activeBookings,
    pendingTransfers,
    overdueReturns: await enrich(overdue),
    upcomingReturns: await enrich(upcoming),
  };
}

type AssetRef = { id: string; tag: string; name: string; status?: string; condition?: string };

export async function reports() {
  const [assets, allocations, bookings, maintenance, categories, departments, users] = await Promise.all([
    Asset.find(), Allocation.find(), Booking.find(), Maintenance.find(),
    Category.find(), Department.find(), User.find(),
  ]);
  const catName = (id: unknown) => categories.find((c) => String(c.id) === String(id))?.name || 'Uncategorized';

  // Lifecycle breakdown
  const statusBreakdown: Record<string, number> = {};
  for (const a of assets) statusBreakdown[a.status] = (statusBreakdown[a.status] || 0) + 1;

  // Utilization: allocation + booking activity per asset
  const activity = new Map<string, { asset: AssetRef; allocations: number; bookings: number }>();
  for (const a of assets) activity.set(String(a.id), { asset: { id: a.id, tag: a.tag, name: a.name, status: a.status }, allocations: 0, bookings: 0 });
  for (const al of allocations) {
    const row = activity.get(String(al.assetId));
    if (row) row.allocations += 1;
  }
  for (const b of bookings) {
    if (b.status === 'Cancelled') continue;
    const row = activity.get(String(b.assetId));
    if (row) row.bookings += 1;
  }
  const ranked = [...activity.values()].map((x) => ({ ...x, total: x.allocations + x.bookings }));
  const mostUsed = ranked.filter((x) => x.total > 0).sort((a, b) => b.total - a.total).slice(0, 6);
  const idle = ranked
    .filter((x) => x.total === 0 && !['Retired', 'Disposed', 'Lost'].includes(x.asset.status!))
    .map((x) => x.asset);

  // Maintenance frequency
  const maintByCategory: Record<string, number> = {};
  const maintByAsset = new Map<string, { asset: AssetRef; count: number }>();
  for (const m of maintenance) {
    const asset = assets.find((a) => String(a.id) === String(m.assetId));
    if (!asset) continue;
    const cn = catName(asset.categoryId);
    maintByCategory[cn] = (maintByCategory[cn] || 0) + 1;
    const key = String(asset.id);
    if (!maintByAsset.has(key)) maintByAsset.set(key, { asset: { id: asset.id, tag: asset.tag, name: asset.name }, count: 0 });
    maintByAsset.get(key)!.count += 1;
  }
  const maintTopAssets = [...maintByAsset.values()].sort((a, b) => b.count - a.count).slice(0, 6);

  // Needs attention: open maintenance, poor condition, or 4+ years old
  const now = Date.now();
  const openMaint = new Set(maintenance.filter((m) => !['Resolved', 'Rejected'].includes(m.status)).map((m) => String(m.assetId)));
  const attention = assets
    .filter((a) => !['Retired', 'Disposed', 'Lost'].includes(a.status))
    .map((a) => {
      const reasons: string[] = [];
      if (openMaint.has(String(a.id))) reasons.push('Open maintenance');
      if (a.condition === 'Poor') reasons.push('Condition: Poor');
      if (a.acquisitionDate && (now - new Date(a.acquisitionDate).getTime()) / 31557600000 >= 4) reasons.push('4+ years old');
      return reasons.length
        ? { asset: { id: a.id, tag: a.tag, name: a.name, condition: a.condition, status: a.status }, reasons }
        : null;
    })
    .filter(Boolean);

  // Department-wise allocation summary (active allocations)
  const userDept = new Map(users.map((u) => [String(u.id), u.departmentId ? String(u.departmentId) : null]));
  const deptAgg = new Map(departments.map((d) => [String(d.id), { department: d.name, count: 0, value: 0 }]));
  for (const al of allocations.filter((x) => x.status === 'Active')) {
    const deptId = al.holderType === 'department' ? String(al.holderId) : userDept.get(String(al.holderId));
    if (!deptId || !deptAgg.has(deptId)) continue;
    const row = deptAgg.get(deptId)!;
    row.count += 1;
    const asset = assets.find((a) => String(a.id) === String(al.assetId));
    row.value += asset?.cost || 0;
  }
  const deptSummary = [...deptAgg.values()].sort((a, b) => b.count - a.count);

  // Booking heatmap: weekday (Mon..Sun) x hour (8..19), in APP_TIMEZONE
  const heatmap: number[][] = Array.from({ length: 7 }, () => Array(12).fill(0));
  for (const b of bookings.filter((x) => x.status !== 'Cancelled')) {
    const s = zonedParts(new Date(b.start));
    const e = zonedParts(new Date(b.end));
    const from = Math.max(s.hour, 8);
    const to = Math.min(e.hour + (e.minute > 0 ? 1 : 0), 20);
    for (let h = from; h < to; h++) heatmap[s.day][h - 8]++;
  }

  return { statusBreakdown, mostUsed, idle, maintByCategory, maintTopAssets, attention, deptSummary, heatmap };
}
