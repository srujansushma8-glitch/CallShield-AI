import type { NextConfig } from "next";
import path from "path";

const isProd = process.env.NODE_ENV === "production";
const configuredApiUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
let apiOrigin = "http://localhost:8000";
if (configuredApiUrl) {
  try {
    apiOrigin = new URL(configuredApiUrl).origin;
  } catch {
    apiOrigin = "'self'";
  }
}

const connectSources = Array.from(
  new Set(
    isProd && configuredApiUrl
      ? ["'self'", apiOrigin]
      : [
          "'self'",
          apiOrigin,
          "http://localhost:8000",
          "http://127.0.0.1:8000",
          ...(isProd ? [] : ["ws://localhost:3000", "ws://127.0.0.1:3000"]),
        ]
  )
).join(" ");

const mediaSources = Array.from(
  new Set(
    isProd && configuredApiUrl
      ? ["'self'", "blob:", apiOrigin]
      : ["'self'", "blob:", apiOrigin, "http://localhost:8000", "http://127.0.0.1:8000"]
  )
).join(" ");

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src ${connectSources}`,
  `media-src ${mediaSources}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isProd
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(__dirname),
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

export default nextConfig;
