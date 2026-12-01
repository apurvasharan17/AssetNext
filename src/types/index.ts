// Shapes returned by the API (see API.md). Mongoose documents are serialized
// with `id` instead of `_id`, and dates arrive as ISO strings.

export type Role = 'Employee' | 'Department Head' | 'Asset Manager' | 'Admin';
export type AssetStatus = 'Available' | 'Allocated' | 'Reserved' | 'Under Maintenance' | 'Lost' | 'Retired' | 'Disposed';
export type MaintenanceStatus = 'Pending' | 'Approved' | 'Rejected' | 'Technician Assigned' | 'In Progress' | 'Resolved';
export type MaintenanceAction = 'approve' | 'reject' | 'assign' | 'start' | 'resolve';
export type Priority = 'Low' | 'Medium' | 'High';
export type BookingStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
export type AuditResult = 'Verified' | 'Missing' | 'Damaged';
export type ActiveStatus = 'Active' | 'Inactive';

interface Doc {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface User extends Doc {
  name: string;
  email: string;
  role: Role;
  departmentId: string | null;
  status: ActiveStatus;
}

export interface Department extends Doc {
  name: string;
  headId: string | null;
  parentId: string | null;
  status: ActiveStatus;
}

export interface CustomField { key: string; label: string }

export interface Category extends Doc {
  name: string;
  description: string;
  customFields: CustomField[];
}

export interface Asset extends Doc {
  tag: string;
  name: string;
  categoryId: string;
  serial: string;
  acquisitionDate: string;
  cost: number;
  condition: string;
  location: string;
  status: AssetStatus;
  shared: boolean;
  customValues: Record<string, string>;
  photo: string | null;
}

export interface AssetRef { id: string; tag: string; name: string; status?: AssetStatus; location?: string; condition?: string }

export interface Allocation extends Doc {
  assetId: string;
  holderType: 'employee' | 'department';
  holderId: string;
  allocatedById: string;
  allocatedAt: string;
  expectedReturn: string | null;
  returnedAt: string | null;
  checkinNotes: string | null;
  status: 'Active' | 'Returned';
  asset: AssetRef | null;
  holderName: string;
}

export interface Transfer extends Doc {
  assetId: string;
  fromHolderId: string;
  toHolderId: string;
  requestedById: string;
  status: 'Requested' | 'Approved' | 'Rejected';
  decidedById: string | null;
  decidedAt: string | null;
  asset: AssetRef | null;
  fromName: string;
  toName: string;
  requestedByName: string;
}

export interface Booking extends Doc {
  assetId: string;
  userId: string;
  start: string;
  end: string;
  purpose: string;
  status: BookingStatus;
  asset: AssetRef | null;
  userName: string;
}

export interface MaintenanceRequest extends Doc {
  assetId: string;
  raisedById: string;
  issue: string;
  priority: Priority;
  status: MaintenanceStatus;
  technician: string | null;
  photo: string | null;
  resolutionNotes: string | null;
  decidedAt: string | null;
  resolvedAt: string | null;
  asset: AssetRef | null;
  raisedByName: string;
}

export interface AuditCounts { total: number; verified: number; missing: number; damaged: number; unchecked: number }

export interface AuditSummary extends Doc {
  name: string;
  scopeType: 'all' | 'department' | 'location';
  scopeValue: string | null;
  scopeLabel: string;
  dateFrom: string;
  dateTo: string;
  auditorIds: string[];
  status: 'Open' | 'Closed';
  createdById: string;
  closedById: string | null;
  closedAt: string | null;
  auditorNames: string[];
  createdByName: string;
  counts: AuditCounts;
}

export interface AuditItem {
  assetId: string;
  result: AuditResult | null;
  notes: string | null;
  checkedAt: string | null;
  checkedByName: string | null;
  asset: AssetRef | null;
}

export interface AuditDetail extends AuditSummary {
  items: AuditItem[];
}

export interface Notification extends Doc {
  userId: string;
  type: string;
  message: string;
  read: boolean;
}

export interface ActivityLog extends Doc {
  actorId: string;
  action: string;
  at: string;
  actorName: string;
}

export interface AssetHistory {
  allocations: (Omit<Allocation, 'asset'> & { holderName: string })[];
  maintenance: (Omit<MaintenanceRequest, 'asset'> & { raisedByName: string })[];
}

export interface ReturnRow extends Omit<Allocation, 'asset' | 'holderName'> {
  asset: Asset | null;
  holder: User | null;
}

export interface DashboardStats {
  assetsAvailable: number;
  assetsAllocated: number;
  maintenanceToday: number;
  activeBookings: number;
  pendingTransfers: number;
  overdueReturns: ReturnRow[];
  upcomingReturns: ReturnRow[];
}

export interface ReportsData {
  statusBreakdown: Record<string, number>;
  mostUsed: { asset: AssetRef; allocations: number; bookings: number; total: number }[];
  idle: AssetRef[];
  maintByCategory: Record<string, number>;
  maintTopAssets: { asset: AssetRef; count: number }[];
  attention: { asset: AssetRef; reasons: string[] }[];
  deptSummary: { department: string; count: number; value: number }[];
  heatmap: number[][];
}

export interface AuthResponse { token: string; user: User }
