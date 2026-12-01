import { ActivityLog, Notification } from '../models';
import type { Types } from 'mongoose';

type Id = Types.ObjectId | string;

/** Append to the organization activity log — who did what, when. */
export const log = (actorId: Id, action: string) => ActivityLog.create({ actorId, action });

/** Drop an in-app notification into a user's inbox. */
export const notify = (userId: Id, type: string, message: string) =>
  Notification.create({ userId, type, message });
