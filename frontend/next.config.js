/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ['axios', 'swr'],
  },
}

module.exports = nextConfig
