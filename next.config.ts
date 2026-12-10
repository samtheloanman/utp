import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";

/* ─── Server-side localStorage polyfill ─────────────────────
   wagmi/RainbowKit/MetaMask SDK access localStorage at import
   time. Since `use client` modules still get evaluated on the
   server during SSR in Next.js dev mode, we provide a no-op
   polyfill at the earliest possible point (config evaluation).
─────────────────────────────────────────────────────────────── */
if (typeof globalThis.localStorage === 'undefined') {
  const storage: Record<string, string> = {};
  const mock = {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => { storage[key] = value; },
    removeItem: (key: string) => { delete storage[key]; },
    clear: () => { Object.keys(storage).forEach(k => delete storage[k]); },
    get length() { return Object.keys(storage).length; },
    key: (i: number) => Object.keys(storage)[i] ?? null,
  };
  (globalThis as Record<string, unknown>).localStorage = mock;
  (globalThis as Record<string, unknown>).sessionStorage = mock;
}

const nextConfig: NextConfig = {
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        'porto': false,
        'porto/internal': false,
      };
    }
    return config;
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Dark "uBTC" pages retired 2026-10-18 — see archive/design-dark-v1/README.md
  async redirects() {
    return [
      { source: '/launch', destination: '/', permanent: false },
      { source: '/vault', destination: '/', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      // Every page refuses to be framed except the read-only /embed/* routes,
      // which journalists and creators may iframe from any site.
      {
        source: '/((?!embed/).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      },
      {
        source: '/embed/:path*',
        headers: [{ key: 'Content-Security-Policy', value: 'frame-ancestors *' }],
      },
    ];
  },
};

export default withBotId(nextConfig);
