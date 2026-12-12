/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['simulator.test'],
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

module.exports = nextConfig;
