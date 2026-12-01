import { api, qs } from './client';
import type {
  ActivityLog, Allocation, Asset, AssetHistory, AuditDetail, AuditSummary, AuthResponse, Booking, Category,
  DashboardStats, Department, MaintenanceAction, MaintenanceRequest, Notification, ReportsData, Transfer, User,
} from '@/types';

type Payload = Record<string, unknown>;
type Ok = { ok: true };

export const authService = {
  login: (email: string, password: string) => api.post<AuthResponse>('/auth/login', { email, password }),
  signup: (payload: { name: string; email: string; password: string }) => api.post<AuthResponse>('/auth/signup', payload),
  me: () => api.get<User>('/auth/me'),
  forgotPassword: (email: string) => api.post<{ message: string }>('/auth/forgot-password', { email }),
};

export const departmentService = {
  list: () => api.get<Department[]>('/departments'),
  create: (payload: Payload) => api.post<Department>('/departments', payload),
  update: (id: string, payload: Payload) => api.patch<Department>(`/departments/${id}`, payload),
};

export const categoryService = {
  list: () => api.get<Category[]>('/categories'),
  create: (payload: Payload) => api.post<Category>('/categories', payload),
  update: (id: string, payload: Payload) => api.patch<Category>(`/categories/${id}`, payload),
};

export const employeeService = {
  list: () => api.get<User[]>('/employees'),
  update: (id: string, payload: Payload) => api.patch<User>(`/employees/${id}`, payload),
};

export const assetService = {
  list: (params: { query?: string; categoryId?: string; status?: string; shared?: boolean | string } = {}) =>
    api.get<Asset[]>(`/assets${qs(params)}`),
  get: (id: string) => api.get<Asset>(`/assets/${id}`),
  history: (id: string) => api.get<AssetHistory>(`/assets/${id}/history`),
  create: (payload: Payload) => api.post<Asset>('/assets', payload),
  update: (id: string, payload: Payload) => api.patch<Asset>(`/assets/${id}`, payload),
};

export const allocationService = {
  list: (params: { status?: string } = {}) => api.get<Allocation[]>(`/allocations${qs(params)}`),
  create: (payload: Payload) => api.post<Allocation>('/allocations', payload),
  markReturned: (id: string, payload: Payload) => api.post<Allocation>(`/allocations/${id}/return`, payload),
};

export const transferService = {
  list: () => api.get<Transfer[]>('/transfers'),
  create: (payload: Payload) => api.post<Transfer>('/transfers', payload),
  approve: (id: string) => api.post<Transfer>(`/transfers/${id}/approve`),
  reject: (id: string) => api.post<Transfer>(`/transfers/${id}/reject`),
};

export const bookingService = {
  list: (params: { assetId?: string; mine?: boolean | string } = {}) => api.get<Booking[]>(`/bookings${qs(params)}`),
  create: (payload: Payload) => api.post<Booking>('/bookings', payload),
  reschedule: (id: string, payload: Payload) => api.patch<Booking>(`/bookings/${id}`, payload),
  cancel: (id: string) => api.post<Booking>(`/bookings/${id}/cancel`),
};

export const maintenanceService = {
  list: (params: { status?: string } = {}) => api.get<MaintenanceRequest[]>(`/maintenance${qs(params)}`),
  create: (payload: Payload) => api.post<MaintenanceRequest>('/maintenance', payload),
  act: (id: string, action: MaintenanceAction, payload?: Payload) =>
    api.post<MaintenanceRequest>(`/maintenance/${id}/${action}`, payload),
};

export const auditService = {
  list: () => api.get<AuditSummary[]>('/audits'),
  get: (id: string) => api.get<AuditDetail>(`/audits/${id}`),
  create: (payload: Payload) => api.post<AuditSummary>('/audits', payload),
  mark: (id: string, assetId: string, payload: Payload) => api.post<AuditDetail>(`/audits/${id}/items/${assetId}/mark`, payload),
  close: (id: string) => api.post<AuditDetail>(`/audits/${id}/close`),
};

export const statsService = {
  dashboard: () => api.get<DashboardStats>('/stats/dashboard'),
  reports: () => api.get<ReportsData>('/stats/reports'),
};

export const logService = {
  list: () => api.get<ActivityLog[]>('/logs'),
};

export const notificationService = {
  list: () => api.get<Notification[]>('/notifications'),
  readAll: () => api.post<Ok>('/notifications/read-all'),
  read: (id: string) => api.post<Ok>(`/notifications/${id}/read`),
};
