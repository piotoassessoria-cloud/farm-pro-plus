import type { NextConfig } from "next";

const tunnelHost = (process.env.TUNNEL_HOSTNAME || '').trim().toLowerCase()

const nextConfig: NextConfig = {
  /* config options here */
  // Dev via Cloudflare Tunnel (ou outro host ≠ localhost): sem isto o Next bloqueia
  // /_next/* e HMR com "Unauthorized", e o login fica em "Carregando acesso…".
  allowedDevOrigins: [
    '*.trycloudflare.com',
    '*.cfargotunnel.com',
    '*.ngrok-free.app',
    '*.ngrok-free.dev',
    '*.ngrok.app',
    '*.ngrok.io',
    ...(tunnelHost ? [tunnelHost] : []),
  ],
  cacheComponents: true,
  experimental: {
    agentUpgrade: 'security',
  },
  serverExternalPackages: ['xml-crypto', 'node-forge', '@xmldom/xmldom', 'nodemailer', '@prisma/client', 'prisma', 'puppeteer-core', 'bwip-js'],
  partialPrefetching: true,
  async redirects() {
    return [
      { source: '/transportes/viagens', destination: '/transportes/fretes', permanent: false },
      { source: '/transportes/despesas', destination: '/transportes/custos', permanent: false },
      { source: '/transportes/abastecimentos', destination: '/transportes/custos', permanent: false },
      { source: '/transportes/preventivas', destination: '/transportes/manutencao?aba=preventiva', permanent: false },
      { source: '/transportes/manutencoes', destination: '/transportes/manutencao?aba=corretiva', permanent: false },
    ]
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
