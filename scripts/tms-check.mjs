import { lookup } from "node:dns/promises";
import { writeFileSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
const host = "d1koyi9gmfyw6w.cloudfront.net";
const path = "private/local-rescue-v1/sandbox.env";
async function check() {
  await lookup(host);
  console.log("Official host resolved.");
  if (!process.argv.includes("--create-isolated-tenant")) return;
  if (existsSync(path)) throw Error();
  const response = await fetch("https://" + host + "/v1/sandbox/tenants", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify({ name: "RescueFlow isolated verification" }),
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error();
  const data = await response.json();
  if (
    typeof data.api_key !== "string" ||
    !/^[-.A-Za-z0-9_]{8,512}$/.test(data.api_key)
  )
    throw Error();
  writeFileSync(path, "TMS_API_KEY=" + data.api_key + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Saved a dedicated sandbox credential privately.");
}
check().catch(() => {
  console.error(
    "Stopped. Check DNS, existing private sandbox configuration or provisional tenant response format. Do not repeat an uncertain creation.",
  );
  process.exitCode = 1;
});
