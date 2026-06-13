/** @type {import('next').NextConfig} */
const FRONTEND_PORT = 3106;
const BACKEND_PORT = 8106;

module.exports = {
  reactStrictMode: true,
  transpilePackages: [],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `http://localhost:${BACKEND_PORT}/api/:path*`,
      },
      {
        source: '/health',
        destination: `http://localhost:${BACKEND_PORT}/health`,
      },
    ];
  },
};
