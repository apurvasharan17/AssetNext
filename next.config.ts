import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Mongoose and bcrypt run only in route handlers; keep them out of the bundle.
  serverExternalPackages: ['mongoose', 'bcryptjs'],
};

export default nextConfig;
