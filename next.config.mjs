import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

/** @type {import("next").NextConfig} */
const config = {
  turbopack: { root: import.meta.dirname },
  devIndicators: false,
  async headers() {
    return [
      "/",
      "/ops/:path*",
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
export default function nextConfig(phase) {
  if (
    phase === "phase-development-server" &&
    process.env.ENABLE_SANDBOX_DESK === "true" &&
    process.env.OPS_SANDBOX_CHECK_IDS === undefined &&
    process.env.TMS_API_KEY
  ) {
    const base = join(import.meta.dirname, "private", "local-rescue-v1");
    try {
      const journalKey = parseEnv(readFileSync(join(base, "sandbox.env"), "utf8")).TMS_API_KEY;
      if (journalKey === process.env.TMS_API_KEY.trim()) {
        const ids = readdirSync(base)
          .filter((name) => /^9d-.+\.json$/.test(name))
          .map((name) => JSON.parse(readFileSync(join(base, name), "utf8")).item?.ndr_id)
          .filter((id) => typeof id === "string" && /^[\w-]{1,128}$/.test(id));
        process.env.OPS_SANDBOX_CHECK_IDS = [...new Set(ids)].join(",");
      }
    } catch (error) {
      if (error?.code !== "ENOENT") throw Error("Cannot read the private sandbox provenance records.");
    }
  }
  return config;
}
