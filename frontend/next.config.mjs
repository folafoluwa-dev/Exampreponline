const target = process.env.API_PROXY_TARGET || 'http://localhost:3000';

/** Proxying /api/v1 through Next keeps the backend's auth cookies same-origin (no CORS setup needed). */
const nextConfig = {
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${target}/api/v1/:path*` }];
  },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    }];
  },
};
export default nextConfig;
