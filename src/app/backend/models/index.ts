import mongoose, { Schema, Types, type HydratedDocument, type Model } from 'mongoose';
import { ROLES, ASSET_STATUSES, MAINTENANCE_STATUSES, type Role, type AssetStatus, type MaintenanceStatus } from './constants';

export * from './constants';

/** A reference field: stored as ObjectId, but string ids are accepted on write. */
type Ref = Types.ObjectId | string;
type Timestamps = { createdAt: Date; updatedAt: Date };

// Every document serializes with `id` (string) instead of `_id`/`__v`,
// matching what the frontend and API.md expect.
const opts = {
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
  toJSON: {
    virtuals: true,
    versionKey: false,
    transform: (_doc: unknown, ret: Record<string, any>) => {
      ret.id = ret._id.toString();
      delete ret._id;
      delete ret.password; // never leak hashes
      return ret;
    },
  },
} as const;

/** Reuse compiled models across hot reloads / warm serverless invocations. */
function makeModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T>) || mongoose.model<T>(name, schema);
}

// ---------- User ----------
export interface IUser extends Timestamps {
  name: string;
  email: string;
  password: string;
  role: Role;
  departmentId: Ref | null;
  status: 'Active' | 'Inactive';
}
export const User = makeModel<IUser>('User', new Schema<IUser>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ROLES, default: 'Employee' },
  departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
}, opts));
export type UserDoc = HydratedDocument<IUser>;

// ---------- Department ----------
export interface IDepartment extends Timestamps {
  name: string;
  headId: Ref | null;
  parentId: Ref | null;
  status: 'Active' | 'Inactive';
}
export const Department = makeModel<IDepartment>('Department', new Schema<IDepartment>({
  name: { type: String, required: true, trim: true },
  headId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  parentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
}, opts));

// ---------- Category ----------
export interface ICategory extends Timestamps {
  name: string;
  description: string;
  customFields: { key: string; label: string }[];
}
export const Category = makeModel<ICategory>('Category', new Schema<ICategory>({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  customFields: [{ _id: false, key: String, label: String }],
}, opts));

// ---------- Asset ----------
export interface IAsset extends Timestamps {
  tag: string;
  name: string;
  categoryId: Ref;
  serial: string;
  acquisitionDate: string;
  cost: number;
  condition: string;
  location: string;
  status: AssetStatus;
  shared: boolean;
  customValues: Map<string, string> | Record<string, string>;
  photo: string | null; // base64 data URL
}
export const Asset = makeModel<IAsset>('Asset', new Schema<IAsset>({
  tag: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true },
  categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
  serial: { type: String, default: '' },
  acquisitionDate: { type: String, default: '' },
  cost: { type: Number, default: 0 },
  condition: { type: String, default: 'Good' },
  location: { type: String, default: '' },
  status: { type: String, enum: ASSET_STATUSES, default: 'Available' },
  shared: { type: Boolean, default: false },
  customValues: { type: Map, of: String, default: {} },
  photo: { type: String, default: null },
}, opts));
export type AssetDoc = HydratedDocument<IAsset>;

// Atomic sequence for AF-#### asset tags (no race conditions on concurrent registers)
export interface ICounter { _id: string; seq: number }
export const Counter = makeModel<ICounter>('Counter', new Schema<ICounter>({
  _id: String,
  seq: { type: Number, default: 0 },
}));

// ---------- Allocation ----------
export interface IAllocation extends Timestamps {
  assetId: Ref;
  holderType: 'employee' | 'department';
  holderId: Ref;
  allocatedById: Ref;
  allocatedAt: Date;
  expectedReturn: Date | null;
  returnedAt: Date | null;
  checkinNotes: string | null;
  status: 'Active' | 'Returned';
}
export const Allocation = makeModel<IAllocation>('Allocation', new Schema<IAllocation>({
  assetId: { type: Schema.Types.ObjectId, ref: 'Asset', required: true },
  holderType: { type: String, enum: ['employee', 'department'], default: 'employee' },
  holderId: { type: Schema.Types.ObjectId, required: true },
  allocatedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  allocatedAt: { type: Date, default: Date.now },
  expectedReturn: { type: Date, default: null },
  returnedAt: { type: Date, default: null },
  checkinNotes: { type: String, default: null },
  status: { type: String, enum: ['Active', 'Returned'], default: 'Active' },
}, opts));
export type AllocationDoc = HydratedDocument<IAllocation>;

// ---------- Transfer ----------
export interface ITransfer extends Timestamps {
  assetId: Ref;
  fromHolderId: Ref;
  toHolderId: Ref;
  requestedById: Ref;
  status: 'Requested' | 'Approved' | 'Rejected';
  decidedById: Ref | null;
  decidedAt: Date | null;
}
export const Transfer = makeModel<ITransfer>('Transfer', new Schema<ITransfer>({
  assetId: { type: Schema.Types.ObjectId, ref: 'Asset', required: true },
  fromHolderId: { type: Schema.Types.ObjectId, required: true },
  toHolderId: { type: Schema.Types.ObjectId, required: true },
  requestedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['Requested', 'Approved', 'Rejected'], default: 'Requested' },
  decidedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  decidedAt: { type: Date, default: null },
}, opts));
export type TransferDoc = HydratedDocument<ITransfer>;

// ---------- Booking ----------
export interface IBooking extends Timestamps {
  assetId: Ref;
  userId: Ref;
  start: Date;
  end: Date;
  purpose: string;
  status: 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';
  reminderSent: boolean;
}
export const Booking = makeModel<IBooking>('Booking', new Schema<IBooking>({
  assetId: { type: Schema.Types.ObjectId, ref: 'Asset', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  purpose: { type: String, default: '' },
  status: { type: String, enum: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'], default: 'Upcoming' },
  reminderSent: { type: Boolean, default: false },
}, opts));
export type BookingDoc = HydratedDocument<IBooking>;

// ---------- Maintenance ----------
export interface IMaintenance extends Timestamps {
  assetId: Ref;
  raisedById: Ref;
  issue: string;
  priority: 'Low' | 'Medium' | 'High';
  status: MaintenanceStatus;
  technician: string | null;
  photo: string | null;
  resolutionNotes: string | null;
  decidedAt: Date | null;
  resolvedAt: Date | null;
}
export const Maintenance = makeModel<IMaintenance>('Maintenance', new Schema<IMaintenance>({
  assetId: { type: Schema.Types.ObjectId, ref: 'Asset', required: true },
  raisedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  issue: { type: String, required: true },
  priority: { type: String, enum: ['Low', 'Medium', 'High'], default: 'Medium' },
  status: { type: String, enum: MAINTENANCE_STATUSES, default: 'Pending' },
  technician: { type: String, default: null },
  photo: { type: String, default: null },
  resolutionNotes: { type: String, default: null },
  decidedAt: { type: Date, default: null },
  resolvedAt: { type: Date, default: null },
}, opts));
export type MaintenanceDoc = HydratedDocument<IMaintenance>;

// ---------- Audit ----------
export type AuditResult = 'Verified' | 'Missing' | 'Damaged';
export interface IAuditItem {
  assetId: Ref;
  result: AuditResult | null;
  notes: string | null;
  checkedById: Ref | null;
  checkedAt: Date | null;
}
export interface IAudit extends Timestamps {
  name: string;
  scopeType: 'all' | 'department' | 'location';
  scopeValue: string | null; // departmentId or location text
  scopeLabel: string;
  dateFrom: string;
  dateTo: string;
  auditorIds: Ref[];
  status: 'Open' | 'Closed';
  items: IAuditItem[];
  createdById: Ref;
  closedById: Ref | null;
  closedAt: Date | null;
}
export const Audit = makeModel<IAudit>('Audit', new Schema<IAudit>({
  name: { type: String, required: true, trim: true },
  scopeType: { type: String, enum: ['all', 'department', 'location'], default: 'all' },
  scopeValue: { type: String, default: null },
  scopeLabel: { type: String, default: 'All assets' },
  dateFrom: { type: String, default: '' },
  dateTo: { type: String, default: '' },
  auditorIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  status: { type: String, enum: ['Open', 'Closed'], default: 'Open' },
  items: [{
    _id: false,
    assetId: { type: Schema.Types.ObjectId, ref: 'Asset' },
    result: { type: String, enum: ['Verified', 'Missing', 'Damaged', null], default: null },
    notes: { type: String, default: null },
    checkedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    checkedAt: { type: Date, default: null },
  }],
  createdById: { type: Schema.Types.ObjectId, ref: 'User' },
  closedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  closedAt: { type: Date, default: null },
}, opts));
export type AuditDoc = HydratedDocument<IAudit>;

// ---------- Notification ----------
export interface INotification extends Timestamps {
  userId: Ref;
  type: string;
  message: string;
  read: boolean;
}
export const Notification = makeModel<INotification>('Notification', new Schema<INotification>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true },
  message: { type: String, required: true },
  read: { type: Boolean, default: false },
}, opts));

// ---------- ActivityLog ----------
export interface IActivityLog extends Timestamps {
  actorId: Ref;
  action: string;
  at: Date;
}
export const ActivityLog = makeModel<IActivityLog>('ActivityLog', new Schema<IActivityLog>({
  actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true },
  at: { type: Date, default: Date.now },
}, opts));
