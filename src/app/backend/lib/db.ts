import mongoose from 'mongoose';
import { config } from '../config';

// Serverless functions (and Next dev hot reloads) re-run module code, so the
// connection promise is cached on globalThis and reused across invocations.
type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const g = globalThis as unknown as { _mongoose?: Cache };
const cache: Cache = g._mongoose ?? (g._mongoose = { conn: null, promise: null });

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = mongoose.connect(config.mongoUri, { bufferCommands: false });
  }
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null; // let the next request retry
    throw err;
  }
  return cache.conn;
}
