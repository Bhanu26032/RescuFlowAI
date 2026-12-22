/** @type {import("next").NextConfig} */
const config = {
  turbopack: { root: import.meta.dirname },
  devIndicators: false,
  async headers() {
    return [
      "/ops/:path*",
      "/login",
      "/api/ops",
      "/chat/:path*",
      "/api/customer/:path*",
    ].map((source) => ({
      source,
      headers: [
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cache-Control", value: "private, no-store" },
        { key: "X-Frame-Options", value: "DENY" },
        {
          key: "Content-Security-Policy",
          value:
            "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
        },
      ],
    }));
  },
  logging: { incomingRequests: { ignore: [/^\/api\/eval\//] } },
};
export default config;
