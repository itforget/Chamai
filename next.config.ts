import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: { useTypeScriptCli: false },
  images: {
    // Os containers locais usam 127.0.0.1. Produção mantém o bloqueio de IPs privados.
    dangerouslyAllowLocalIP: isDevelopment,
    ...(isDevelopment ? { maximumRedirects: 0 } : {}),
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/professional-media/**",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
        port: "54321",
        pathname: "/storage/v1/object/public/professional-media/**",
      },
    ],
  },
  // Next 16.3 ativa a CLI experimental por padrão. A API estável evita um
  // problema de leitura do `tsc --showConfig` observado no build Linux.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
