import { NextResponse, type NextRequest } from 'next/server';
import { connectDB } from './db';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

type Params = Record<string, string>;
type Handler<P extends Params> = (req: NextRequest, params: P) => Promise<Response>;

/**
 * Replaces Express's `wrap()` + central error middleware: connects to Mongo,
 * resolves route params, runs the handler and maps errors to JSON responses.
 */
export function route<P extends Params = Params>(fn: Handler<P>) {
  return async (req: NextRequest, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      await connectDB();
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await fn(req, params);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

function errorResponse(err: unknown): Response {
  const e = err as { code?: number; name?: string; status?: number; message?: string };
  if (e.code === 11000) return json({ message: 'A record with this value already exists' }, 409);
  if (e.name === 'ValidationError' || e.name === 'CastError') return json({ message: e.message }, 400);
  if (e.name === 'MongooseServerSelectionError' || e.name === 'MongoNetworkError') {
    console.error(err);
    return json({ message: 'Database unavailable — check MONGO_URI and that MongoDB is reachable' }, 503);
  }
  const status = e.status || 500;
  if (status === 500) console.error(err);
  return json({ message: e.message || 'Something went wrong' }, status);
}

/** Parse a JSON body; an empty or invalid body becomes {}. */
export async function body<T = Record<string, any>>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
