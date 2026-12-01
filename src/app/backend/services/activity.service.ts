import { ActivityLog, Notification, User, type UserDoc } from '../models';

// Admin & Asset Manager see the full organization log; everyone else sees
// their own actions — who did what, when.
export async function listLogs(user: UserDoc, limitParam?: string | null) {
  const full = ['Admin', 'Asset Manager'].includes(user.role);
  const filter = full ? {} : { actorId: user.id };
  const limit = Math.min(Number(limitParam) || 200, 500);
  const [list, users] = await Promise.all([
    ActivityLog.find(filter).sort({ at: -1 }).limit(limit),
    User.find({}, { name: 1 }),
  ]);
  const names = new Map(users.map((u) => [String(u.id), u.name]));
  return list.map((l) => ({ ...l.toJSON(), actorName: names.get(String(l.actorId)) || 'Unknown' }));
}

export const listNotifications = (user: UserDoc) =>
  Notification.find({ userId: user.id }).sort({ createdAt: -1 });

export const readAllNotifications = (user: UserDoc) =>
  Notification.updateMany({ userId: user.id, read: false }, { read: true });

export const readNotification = (user: UserDoc, id: string) =>
  Notification.updateOne({ _id: id, userId: user.id }, { read: true });
