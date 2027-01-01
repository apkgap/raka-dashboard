import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

function nextConfig(phase: string): NextConfig {
  const isProd = phase !== PHASE_DEVELOPMENT_SERVER;
  const securityHeaders = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
    ...(isProd
      ? [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ]
      : []),
  ];

  const backendOrigin = (
    process.env.API_PROXY_TARGET ??
    (process.env.NEXT_PUBLIC_API_BASE_URL?.startsWith("http")
      ? process.env.NEXT_PUBLIC_API_BASE_URL.replace(/\/api\/v1\/?$/, "")
      : "https://raka-dashboard.onrender.com")
  ).replace(/\/$/, "");

  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
    output: "standalone",
    devIndicators: false,
    poweredByHeader: false,
    async rewrites() {
      if (!isProd) {
        return [];
      }
      return [
        {
          source: "/api/v1/:path*",
          destination: `${backendOrigin}/api/v1/:path*`,
        },
        {
          source: "/media/:path*",
          destination: `${backendOrigin}/media/:path*`,
        },
      ];
    },
    async headers() {
      return [
        {
          source: "/:path*",
          headers: securityHeaders,
        },
      ];
    },
  };
}

export default nextConfig;
