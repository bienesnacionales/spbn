/** @type {import('next').NextConfig} */
const config = { poweredByHeader: false, devIndicators: false, distDir: process.env.NEXT_DIST_DIR ?? '.next', experimental: { cpus: 2 } };
export default config;
