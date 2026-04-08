import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  serverExternalPackages: ['@modelcontextprotocol/sdk'],
  output: 'standalone',
}

export default nextConfig
