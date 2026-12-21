import type { NextConfig } from "next";
const config: NextConfig = {
  logging: { incomingRequests: { ignore: [/^\/api\/eval\//] } },
};
export default config;
