import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable modern optimizations
  experimental: {
    optimizePackageImports: ['lucide-react', 'date-fns'],
  },
  
  // Optimize images
  images: {
    formats: ['image/webp', 'image/avif'],
  },
  
  // Bundle analyzer for development
  webpack: (config, { dev, isServer }) => {
    // Optimize production bundles
    if (!dev && !isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@react-pdf/renderer': false, // Load dynamically
      }
    }
    
    return config
  },
  
  // Enable static optimization
  output: 'standalone',
  
  // Performance optimizations
  swcMinify: true,
  compress: true,
  
  // Headers for caching
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options', 
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
        ],
      },
      {
        source: '/api/(.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=60, stale-while-revalidate=300',
          },
        ],
      },
    ]
  },
};

export default nextConfig;