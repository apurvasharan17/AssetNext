export const ROLES = ['Employee', 'Department Head', 'Asset Manager', 'Admin'] as const;
export type Role = (typeof ROLES)[number];

export const ASSET_STATUSES = [
  'Available', 'Allocated', 'Reserved', 'Under Maintenance', 'Lost', 'Retired', 'Disposed',
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const MAINTENANCE_STATUSES = [
  'Pending', 'Approved', 'Rejected', 'Technician Assigned', 'In Progress', 'Resolved',
] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];
