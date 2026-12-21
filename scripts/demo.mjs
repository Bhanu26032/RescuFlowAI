// Standalone loopback test harness. Never imported by Next or the worker.
import { readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createServer, request } from "node:http";
import { Readable } from "node:stream";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";
import { Store, transaction } from "../dist/db/store.js";
import { initialize } from "../dist/conversations/records.js";
import { Tms } from "../dist/tms/client.js";
import { Agent } from "../dist/ai/agent.js";
import { customer } from "../dist/customer/http.js";
const origin = "http://127.0.0.1:3211",
  base = "private/local-rescue-v1/";
const env = parseEnv(readFileSync(base + "demo.env", "utf8"));
const dburl = new URL(env.DATABASE_URL);
if (
  dburl.hostname !== "127.0.0.1" ||
  dburl.pathname !== "/rf_demo" ||
  dburl.port !== "55472"
)
  throw Error("Expected separate local demo database");
const db = new Pool({ connectionString: env.DATABASE_URL });
const tms = new Tms(
  env.SESSION_SECRET,
  { reserve: async () => 0, pause: async () => {} },
  async (url, init) => {
    await delay(100);
    const path = String(url);
    if (path.includes("/pincodes/")) {
      if (path.endsWith("222222")) throw Error("offline");
      return Response.json({ serviceable: !path.endsWith("111111") });
    }
    if (init.method === "POST") {
      if (path.includes("/uncertain-")) throw Error("lost");
      return Response.json({ success: true });
    }
    return Response.json({ awb: path.split("/").pop() });
  },
  { now: Date.now, sleep: async () => {}, random: () => 0 },
);
const store = await Store.bind(db, tms, env.APP_ENCRYPTION_KEY);
const provider = {
  name: "isolated",
  model: "simulation",
  limit: 48,
  async call(input) {
    await delay(250);
    const { kind, language, words = [], references = [] } = JSON.parse(input);
    const has = (...options) => words.some((w) => options.includes(w));
    const intent =
      kind === "outreach"
        ? "opening"
        : kind === "reminder"
          ? "reminder"
          : references.length
            ? "address"
            : has("idiot")
              ? "abuse"
              : has("prepaid", "online")
                ? "prepaid"
                : has("return", "refuse")
                  ? "refuse"
                  : has("human", "agent")
                    ? "human"
                    : "reschedule";
    return {
      data: {
        language,
        intent,
        relevant: true,
        missing: [],
        references: [],
        resolution: "none",
        date: "none",
        slot: "none",
        confirmation: "none",
        refusal: intent === "refuse" ? "refused" : "none",
        abuse: intent === "abuse",
        optOut: false,
        escalate: false,
        response: "ask",
      },
    };
  },
};
const agent = new Agent(store, provider);
const scenarios = {
  welcome: ["CUSTOMER_NOT_REACHABLE", "en"],
  address: ["ADDRESS_ISSUE", "hi"],
  prepaid: ["COD_NOT_READY", "hinglish"],
  tamil: ["FUTURE_DELIVERY_REQUESTED", "ta"],
  return: ["CUSTOMER_REFUSED", "en"],
  uncertain: [],
  help: [],
  stop: [],
  closed: [],
  offline: [],
  stale: [],
  session: [],
  expiry: [],
  layout: [],
  operator: [],
  security: [],
  failure: ["ADDRESS_ISSUE", "en"],
};
async function act() {
  const { ids } = JSON.parse(readFileSync(base + "invites.json", "utf8"));
  const a = agent.service.accounts;
  process.env.NODE_ENV = "test";
  const name = randomUUID();
  await a.provision(name, env.SESSION_SECRET);
  const session = await a.signIn(name, env.SESSION_SECRET);
  const id = ids.operator;
  const [row] = await agent.service.desk(session, id);
  await agent.service.takeover(id, session, row.version, "Local test");
  await agent.service.human(
    id,
    session,
    randomUUID(),
    "I can help with this delivery.",
  );
  await a.revoke({ session });
}
async function main() {
  if (process.argv.includes("--expire")) {
    const { ids } = JSON.parse(readFileSync(base + "invites.json", "utf8"));
    await db.query(
      "UPDATE rescue.customer_tokens SET expires=now() WHERE conversation_id=$1",
      [ids.session],
    );
    await db.end();
    return;
  }
  if (process.argv.includes("--operator")) {
    await act();
    await db.end();
    return;
  }
  const links = {},
    ids = {};
  for (const [
    label,
    [reason_code = "CUSTOMER_NOT_REACHABLE", preferred_language = "en"],
  ] of Object.entries(scenarios)) {
    const awb = label + "-" + randomUUID();
    const phone =
      "9" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
    await transaction(db, (client) =>
      store.save(
        client,
        {
          awb,
          ndr_id: awb,
          brand: "Parcel Studio",
          reason_code,
          customer: { phone, preferred_language },
        },
        "open",
      ),
    );
    const ndr = (
      await db.query(
        "SELECT id FROM rescue.ndrs WHERE tenant_id=$1 AND external_id=$2",
        [store.tenant, awb],
      )
    ).rows[0];
    const id = await initialize(store, ndr.id, new Date());
    ids[label] = id;
    await agent.complete(id, "outreach");
    const token = await agent.service.accounts.issueCustomer(id);
    links[label] = origin + "/chat#" + token;
    if (label === "expiry")
      await agent.service.accounts.revoke({ customer: token });
  }
  writeFileSync(base + "invites.json", JSON.stringify({ ids, links }), {
    mode: 0o600,
  });
  writeFileSync(
    base + "open.html",
    '<meta name="referrer" content="no-referrer"><title>RescueFlow local simulation</title><h1>Local simulation</h1><p>Private, single-use links. Synthetic AI and TMS.</p>' +
      Object.entries(links)
        .filter(([key]) => key !== "expiry")
        .map(([key, url]) => '<p><a href="' + url + '">' + key + "</a></p>")
        .join(""),
    { mode: 0o600 },
  );
  const next = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3212",
    ],
    {
      stdio: "ignore",
      windowsHide: true,
      env: {
        ...process.env,
        NODE_ENV: "production",
        ENABLE_EVAL_API: "false",
        OPENAI_API_KEY: "",
        DATABASE_URL: "",
        TMS_API_KEY: "",
      },
    },
  );
  process.on("exit", () => next.kill());
  for (let i = 0; i < 60; i++) {
    if (next.exitCode !== null) throw Error("Next startup failed");
    try {
      if ((await fetch("http://127.0.0.1:3212/api/health")).ok) break;
    } catch {}
    await delay(250);
  }
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.host !== "127.0.0.1:3211") {
        res.writeHead(403).end();
        return;
      }
      const url = new URL(req.url, origin);
      if (
        url.pathname === "/api/customer" &&
        ["GET", "POST"].includes(req.method)
      ) {
        const response = await customer(
          new Request(url, {
            headers: req.headers,
            method: req.method,
            ...(req.method === "POST"
              ? { body: Readable.toWeb(req), duplex: "half" }
              : {}),
          }),
          agent,
          origin,
          true,
        );
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
        return;
      }
      if (url.pathname.startsWith("/api/") && url.pathname !== "/api/health") {
        res.writeHead(404).end();
        return;
      }
      const forward = request(
        {
          hostname: "127.0.0.1",
          port: 3212,
          path: url.pathname + url.search,
          method: req.method,
          headers: { ...req.headers, cookie: "" },
        },
        (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        },
      );
      forward.on("error", () => res.writeHead(503).end());
      req.pipe(forward);
    } catch {
      res.writeHead(503).end();
    }
  });
  server.listen(3211, "127.0.0.1", () =>
    console.log("Simulation ready. Open private/local-rescue-v1/open.html"),
  );
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await agent.jobs.step(false);
    } catch {
    } finally {
      busy = false;
    }
  }, 1200);
  function stop() {
    clearInterval(timer);
    next.kill();
    server.close();
    void db.end();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
main().catch(() => {
  console.error("Demo unavailable. Check the local database, build and ports.");
  process.exit(1);
});
