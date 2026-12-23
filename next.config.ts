import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Tailwind CSS pelo carregador do Turbopack (dev e build)
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } } },
  headers() {
    return Promise.resolve([{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }]);
  },
};

export default config;
