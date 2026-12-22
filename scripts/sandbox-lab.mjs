// Explicitly authorized, one synthetic record per operation. No arbitrary AWB input.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { evaluate } from "../dist/ai/evaluator.js";
import { openDatabase, SharedBudget } from "../dist/db/store.js";
import { Tms } from "../dist/tms/client.js";
import { validDays } from "../dist/security/gateway.js";
import { pilotBrands } from "../dist/conversations/policy.js";
import { tmsOrigin } from "../dist/config/schema.js";
const cases = {
  reattempt: [
    "FUTURE_DELIVERY_REQUESTED",
    "en",
    [validDays(new Date()).at(-1) + " morning", "evening", "Yes"],
  ],
  address: [
    "ADDRESS_ISSUE",
    "hi",
    ["12 Lab Road, near Test Park, city: Delhi, 000000", "999999"],
  ],
  "payment-mode": [
    "COD_NOT_READY",
    "hinglish",
    ["UPI se pay karna hai", "Yes"],
  ],
  rto: ["CUSTOMER_REFUSED", "ta", ["திருப்பி அனுப்புங்கள்", "ஆம்"]],
  "opt-out": ["CUSTOMER_NOT_REACHABLE", "en", ["STOP"]],
};
const op = process.argv[2],
  base = "private/local-rescue-v1/";
function check(ok) {
  if (!ok) throw Error("check");
}
async function run() {
  check(Object.hasOwn(cases, op) && process.argv[3] === "--synthetic-only");
  const cfg = parseEnv(readFileSync(base + "eval.env", "utf8")),
    url = new URL(cfg.DATABASE_URL);
  check(
    url.hostname === "127.0.0.1" &&
      url.pathname === "/rf_eval" &&
      url.port === "55472" &&
      !url.search,
  );
  Object.assign(process.env, cfg, {
    NODE_ENV: "test",
    AI_PROVIDER: "local",
    ENABLE_EVAL_API: "true",
  });
  const key = parseEnv(readFileSync(base + "sandbox.env", "utf8")).TMS_API_KEY;
  const file = base + "9d-" + op + ".json";
  const [reason_code, language, turns] = cases[op];
  if (!existsSync(file))
    writeFileSync(file, JSON.stringify({ id: randomUUID() }), {
      flag: "wx",
      mode: 0o600,
    });
  const state = JSON.parse(readFileSync(file, "utf8"));
  const save = () =>
    writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  check(!state.started);
  if (op !== "opt-out" && existsSync(base + "9d-opt-out.json"))
    throw Error("shared contact may be suppressed");
  const pool = openDatabase(),
    original = fetch;
  let target,
    attempts = 0,
    idem,
    before = 0;
  globalThis.fetch = async (u, i) => {
    const { pathname, origin } = new URL(u);
    check(origin === tmsOrigin);
    const write = i.method === "POST" && pathname !== "/v1/sandbox/ndr";
    if (write) {
      check(target && pathname === "/v1/shipments/" + target + "/" + op);
      const token = i.headers["Idempotency-Key"];
      check(token && (!idem || token === idem));
      idem = token;
      attempts++;
    }
    const start = performance.now(),
      r = await original(u, i);
    const j = await r
      .clone()
      .json()
      .catch(() => ({}));
    console.log(
      write ? op : pathname.split("/")[2],
      r.status,
      Math.round(performance.now() - start),
      "ms",
      write ? Object.keys(j) : [],
    );
    if (write && r.ok) {
      console.log(
        "receipt",
        Object.fromEntries(
          Object.entries(j).map(([k, v]) => [
            k,
            typeof v === "boolean" ? v : typeof v,
          ]),
        ),
        j.awb === target,
        j.action === op,
        j.status?.match(/^[A-Z_]+$/)?.[0],
        j.payment_mode?.match(/^[A-Za-z_]+$/)?.[0],
        Object.keys(j.next_attempt ?? {}),
        Object.keys(j.address ?? {}),
        Object.entries(JSON.parse(i.body)).map(([k, v]) => [
          k,
          v === j.address?.[k],
        ]),
      );
      if (op === "reattempt" && !state.discarded) {
        state.discarded = true;
        save();
        console.log("Discarded successful response");
        throw Error("loss");
      }
    }
    return r;
  };
  const client = new Tms(key, new SharedBudget(pool));
  let expectedPath = "/api/eval/conversations";
  const server = createServer(async (req, res) => {
    try {
      check(req.url === expectedPath && req.method === "POST");
      const parts = [];
      for await (const chunk of req) parts.push(chunk);
      const body = Buffer.concat(parts);
      check(body.equals(expectedBody));
      const response = await evaluate(
        new Request("http://127.0.0.1" + req.url, { method: "POST", body }),
        req.url.split("/")[4],
      );
      res.writeHead(response.status, { "Content-Type": "application/json" });
      res.end(await response.text());
    } catch {
      res.writeHead(400);
      res.end();
    }
  });
  let expectedBody;
  try {
    if (!state.item) {
      const item = await client.createSynthetic(
        { reason_code, language, customer_name: "RescueFlow Lab " + op },
        state.id,
      );
      state.item = { awb: item.awb, ndr_id: item.ndr_id };
      save();
    }
    const { awb, ndr_id } = state.item;
    const rows = await client.lookup(awb, undefined, true);
    check(
      rows.length === 1 &&
        rows[0].ndr_id === ndr_id &&
        rows[0].reason_code === reason_code &&
        pilotBrands.includes(rows[0].brand),
    );
    before = (await client.shipment(awb)).timeline?.length ?? 0;
    if (op === "address") {
      const pin =
        process.env.LAB_SERVICEABLE_PIN ??
        readFileSync(base + "9d-pin", "utf8").trim();
      check((await client.serviceability(pin)).serviceable);
      check(!(await client.serviceability("999999")).serviceable);
      turns.push(pin, "Yes");
    }
    target = awb;
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    state.started = true;
    save();
    for (const text of [null, ...turns]) {
      expectedBody = Buffer.from(
        JSON.stringify(text ? { text } : { awb, tms_api_key: key }),
      );
      const r = await original(
        "http://127.0.0.1:" + server.address().port + expectedPath,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: expectedBody,
        },
      );
      const json = await r.json();
      console.log("eval", r.status, json.messages?.length);
      if (!r.ok) break;
      check(json.messages.every((m) => typeof m.text === "string"));
      if (!text) {
        check(/^[\w-]{43}$/.test(json.conversation_id));
        expectedPath += "/" + json.conversation_id + "/messages";
      }
      const result = await pool.query(
        "SELECT c.state,c.language FROM rescue.conversations c JOIN rescue.shipments s ON s.id=c.shipment_id JOIN rescue.tenants t ON t.id=c.tenant_id WHERE t.credential_hash=$1 AND s.awb=$2",
        [client.hash, awb],
      );
      console.log(result.rows.map((x) => [x.state, x.language]));
    }
    const after = await client.shipment(awb);
    const ledger = await pool.query(
      "SELECT state,attempts FROM rescue.action_ledger WHERE idem=$1",
      [idem ?? null],
    );
    console.log(
      "attempts",
      attempts,
      "ledger",
      ledger.rows,
      "additional events",
      after.timeline.length - before,
      after.status?.match(/^[A-Za-z_]+$/)?.[0],
      after.timeline
        .slice(before)
        .map((e) => e.event?.match(/^[A-Za-z_]+$/)?.[0]),
    );
    check(ledger.rowCount === 1 && ledger.rows[0].state === "SUCCEEDED");
  } finally {
    server.close();
    globalThis.fetch = original;
    await pool.end();
  }
}
run().catch((e) => {
  console.error("Lab stopped", e.code, e.status);
  process.exitCode = 1;
});
