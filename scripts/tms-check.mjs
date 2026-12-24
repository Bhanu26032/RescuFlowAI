import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";

const origin = "https://d2fx6o52qv8n2b.cloudfront.net";
const operations = [
  "POST /v1/sandbox/tenants",
  "GET /v1/ndr",
  "GET /v1/shipments/{awb}",
  ...["reattempt", "address", "payment-mode", "rto", "opt-out"].map(
    (s) => "POST /v1/shipments/{awb}/" + s,
  ),
  "GET /v1/pincodes/{pincode}",
  "POST /v1/webhooks",
  "POST /v1/sandbox/ndr",
];
const credential = /^[-.A-Za-z0-9_]{8,512}$/;
class Diagnostic extends Error {}

// Never print error messages, response bodies, authorization headers or request IDs.
export function classify(error) {
  if (error instanceof Diagnostic) return error.message;
  const code = error?.cause?.code ?? error?.code;
  if (
    ["ENOTFOUND", "ENODATA", "EAI_AGAIN", "EAI_FAIL", "ESERVFAIL"].includes(
      code,
    )
  )
    return "DNS_FAILURE (" + code + "). Check name resolution in this runtime.";
  if (code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT")
    return "CONNECTION_TIMEOUT. No connection completed in time.";
  if (
    error?.name === "TimeoutError" ||
    ["UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"].includes(code)
  )
    return "REQUEST_TIMEOUT. HTTPS request or response exceeded the deadline.";
  if (/CERT|TLS|SSL|SELF_SIGNED/.test(code ?? ""))
    return "TLS_FAILURE. Certificate or secure connection verification failed.";
  if (["EACCES", "EPERM", "ENOSPC", "EROFS", "ENOENT", "EEXIST"].includes(code))
    return "PRIVATE_STORAGE_ERROR. Check private directory access and existing records.";
  return "NETWORK_ERROR. Connection failed or was interrupted.";
}

async function request(send, path, init = {}, log) {
  const response = await send(origin + path, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  log?.(
    (init.method ?? "GET") +
      " " +
      path.split("?")[0] +
      " HTTP " +
      response.status,
  );
  if (!response.ok || response.status === 202) {
    const hint =
      {
        401: " Credentials rejected.",
        403: " Access denied.",
        429: " Rate limited. Observe Retry-After.",
        202: " Outcome unconfirmed.",
      }[response.status] ?? "";
    throw new Diagnostic("HTTP_ERROR " + response.status + "." + hint);
  }
  return response.text();
}
function decode(body, schema) {
  let value;
  try {
    value = JSON.parse(body);
  } catch {
    throw new Diagnostic("INVALID_JSON. Expected a JSON response.");
  }
  const result = schema.safeParse(value);
  if (!result.success)
    throw new Diagnostic(
      "INVALID_SCHEMA. Response differs from the expected TMS contract.",
    );
  return result.data;
}
export async function check(
  args,
  {
    send = fetch,
    dir = "private/local-rescue-v1",
    key = process.env.TMS_API_KEY,
    schemas,
    TmsClient,
    budget,
    clock,
    log = console.log,
  } = {},
) {
  const auth = args[0] === "--authenticated",
    create = args[0] === "--create-isolated-tenant";
  if (args.length > 1 || (args.length && !auth && !create))
    throw new Diagnostic(
      "USAGE. Choose no flag, --authenticated or --create-isolated-tenant.",
    );
  const file = join(dir, "sandbox.env"),
    marker = join(dir, "tenant-attempt.json");
  if (create && (key || existsSync(file) || existsSync(marker)))
    throw new Diagnostic(
      "CREATION_BLOCKED. Credential or prior creation record exists. Reconcile before any further creation.",
    );
  if (auth) {
    if (!key && existsSync(file))
      key = parseEnv(readFileSync(file, "utf8")).TMS_API_KEY;
    if (!key)
      throw new Diagnostic(
        "MISSING_CREDENTIALS. Configure server-side TMS_API_KEY or private sandbox.env.",
      );
    if (!credential.test(key))
      throw new Diagnostic(
        "INVALID_CREDENTIAL_FORMAT. Check the dedicated sandbox key.",
      );
  }
  const docs = (await request(send, "/", {}, log))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
  if (
    !/Dellivery TMS API/i.test(docs) ||
    !operations.every((op) => docs.includes(op)) ||
    !docs.includes("Idempotency-Key") ||
    !docs.includes("Bearer")
  )
    throw new Diagnostic(
      "DOCUMENTATION_MISMATCH. HTTPS responded but expected contract markers are missing.",
    );
  log(
    "HTTPS documentation matched 11 operation markers, Bearer and Idempotency-Key.",
  );
  if (!auth && !create) return;
  if (auth) {
    let pool;
    try {
      if (!budget) {
        const { openDatabase, SharedBudget } = await import("../dist/db/store.js");
        try {
          pool = openDatabase();
        } catch {
          throw new Diagnostic("DATABASE_CONFIGURATION. Configure the application database for shared TMS pacing.");
        }
        budget = new SharedBudget(pool);
      }
      const Client = TmsClient ?? (await import("../dist/tms/client.js")).Tms;
      const client = new Client(key, budget, async (url, init) => {
        const response = await send(url, init);
        log("GET /v1/ndr HTTP " + response.status);
        return response;
      }, clock);
      await client.pages("open", 1).next();
    } catch (error) {
      if (error instanceof Diagnostic) throw error;
      if (Number.isInteger(error?.status))
        throw new Diagnostic("HTTP_ERROR " + error.status + ". Authenticated GET failed.");
      if (error?.code === "response")
        throw new Diagnostic("INVALID_RESPONSE. Expected a valid first NDR page.");
      if (["timeout", "network", "deadline", "cancelled", "throttled", "transient"].includes(error?.code))
        throw new Diagnostic("TMS_READ_UNAVAILABLE (" + error.code + "). Bounded read did not complete.");
      throw new Diagnostic("TMS_READ_UNAVAILABLE. Check database connectivity, migrations and shared rate limits.");
    } finally {
      if (pool) await pool.end();
    }
    log(
      "Authenticated GET succeeded. The returned page matched the observed NDR schema.",
    );
    return;
  }
  const contract = schemas ?? (await import("../dist/tms/schemas.js"));
  // Exclusive durable guard before the only POST. Keep it even on timeout or invalid JSON.
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const id = randomUUID();
  const options = { flag: "wx", mode: 0o600, flush: true };
  writeFileSync(
    marker,
    JSON.stringify({ id, started: new Date().toISOString() }),
    options,
  );
  try {
    const body = await request(
      send,
      "/v1/sandbox/tenants",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": id },
        body: JSON.stringify({ name: "RescueFlow isolated verification" }),
      },
      log,
    );
    const tenant = decode(body, contract.tenant);
    if (!credential.test(tenant.api_key))
      throw new Diagnostic(
        "INVALID_SCHEMA. Unsupported tenant credential format.",
      );
    writeFileSync(file, "TMS_API_KEY=" + tenant.api_key + "\n", options);
    log("Dedicated sandbox credential saved privately.");
  } catch (error) {
    throw new Diagnostic(
      classify(error) +
        " Tenant outcome uncertain. Do not repeat creation. Reconcile the private attempt record.",
    );
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  check(process.argv.slice(2)).catch((error) => {
    console.error(classify(error));
    process.exitCode = 1;
  });
