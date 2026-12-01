// Read lazily so `next build` never needs real secrets at build time.
export const config = {
  get mongoUri(): string {
    return process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/assetflow';
  },
  get jwtSecret(): string {
    const s = process.env.JWT_SECRET;
    if (!s) {
      if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is not set');
      return 'dev-only-secret-change-me';
    }
    return s;
  },
  get jwtExpires(): string {
    return process.env.JWT_EXPIRES || '7d';
  },
};
