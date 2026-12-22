// Standalone loopback test harness. Never imported by Next or the worker.
import { manageInvitation } from "../dist/conversations/invitations.js";
import { desk } from "../dist/ops/http.js";
import { validDays } from "../dist/security/gateway.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
import { beat } from "../dist/jobs/heartbeat.js";
const testing = process.env.RF_BROWSER_TEST === "1",
  port = testing ? 3221 : 3211,
  origin = "http://127.0.0.1:" + port,
  base = testing ? "private/browser/" : "private/local-rescue-v1/";
mkdirSync(base, { recursive: true });
const env = parseEnv(readFileSync("private/local-rescue-v1/demo.env", "utf8"));
if (testing) {
  if (!process.argv.slice(2).length) writeFileSync(base + "seed", randomUUID());
  env.SESSION_SECRET = readFileSync(base + "seed", "utf8");
}
const dburl = new URL(env.DATABASE_URL);
if (
  dburl.hostname !== "127.0.0.1" ||
  dburl.pathname !== "/rf_demo" ||
  dburl.port !== "55472"
)
  throw Error("Expected separate local demo database");
const reports = new Pool({
  connectionString: parseEnv(
    readFileSync("private/local-rescue-v1/eval.env", "utf8"),
  ).DATABASE_URL,
  max: 2,
});
const db = new Pool({ connectionString: env.DATABASE_URL });
const tms = new Tms(
  env.SESSION_SECRET,
  { reserve: async () => 0, pause: async () => {} },
  async (url, init) => {
    await delay(100);
    const path = String(url);
    if (path.includes("/pincodes/")) {
      if (path.endsWith("222222")) throw Error("offline");
      return Response.json({
        pincode: path.split("/").pop(),
        valid: true,
        serviceable: !path.endsWith("111111"),
      });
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
  sync: [],
  handoff: [],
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
  process.env.NODE_ENV = "test";
  const a = agent.service.accounts;
  await db.query("INSERT INTO rescue.brands(tenant_id,name) SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING",[store.tenant,["River Goods","Parcel Studio","Indigo Sample"]]);
  if (testing || !existsSync(base + "desk.json")) {
    const users = {};
    for (const role of ["administrator", "operator"]) {
      const login = role + "-" + randomUUID().slice(0, 8),
        password = randomUUID();
      await a.provision(login, password, role);
      users[role] = { login, password };
    }
    writeFileSync(base + "desk.json", JSON.stringify(users, null, 2), {
      mode: 0o600,
    });
  }
  const { administrator: user } = JSON.parse(readFileSync(base+"desk.json","utf8"));
  const session=await a.signIn(user.login,user.password);
  if (!process.argv.includes("--resume")) {
    await db.query(
      "UPDATE rescue.customer_tokens SET revoked_at=clock_timestamp() WHERE tenant_id=$1 AND revoked_at IS NULL",
      [store.tenant],
    );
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
            brand: ["tamil", "return", "help"].includes(label)
              ? "River Goods"
              : "Parcel Studio",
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
      const [row]=await agent.service.desk(session,id);
      const token=await manageInvitation(a,session,id,row.version,"issue",randomUUID());
      links[label] = origin + "/chat#" + token;
      if (label === "expiry")
        await agent.service.accounts.revoke({ customer: token });
    }
    writeFileSync(base + "invites.json", JSON.stringify({ ids, links }), {
      mode: 0o600,
    });
    writeFileSync(
      base + "open.html",
      `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>RescueFlow AI · Private simulation</title>
<style>body{font:16px/1.6 system-ui;background:#eff7f2;color:#123831;margin:5vh auto;max-width:850px;padding:20px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}a{color:#006550;background:white;border:1px solid #99caba;display:block;padding:15px;border-radius:14px;text-decoration:none}a:hover,a:focus{background:#d5f7ea}strong{display:block;text-transform:capitalize}small{color:#415e55}</style></head>
<body><b>RescueFlow AI · Local simulation</b><h1>Choose a delivery conversation</h1><p>Private, single-use links. Synthetic AI and TMS. Use one customer at a time per browser profile. To renew all links, run <code>npm run demo:refresh</code> and reload this file.</p><p><a href="${origin}/login" target="_blank" rel="noreferrer">Operations login · See private desk.json</a></p><main>` +
        Object.entries(links)
          .map(
            ([key, url]) =>
              '<a target="_blank" rel="noopener noreferrer" href="' +
              url +
              '"><strong>' +
              key +
              "</strong><small>" +
              {
                sync: "Send a message to the desk",
                handoff: "Request human help and return to AI",
                welcome: "Choose a new delivery slot",
                address: "Hindi · update address",
                prepaid: "Hinglish · payment mode",
                tamil: "Tamil · schedule delivery",
                return: "Review return request",
                uncertain: "Confirm a slot to simulate lost response",
                help: "Request a person",
                stop: "Type STOP",
                closed: "Send idiot to test polite closure",
                offline: "Disconnect and reconnect",
                stale: "Compare a proposal across tabs",
                session: "Check session expiry",
                expiry: "Invalid link · expected denial",
                layout: "Check mobile sizes",
                operator: "Try human takeover",
                security: "Try plain text rendering",
                failure: "Try pincode 111111 or 222222",
              }[key] +
              "</small></a>",
          )
          .join("") +
        "</main></body></html>",
      { mode: 0o600 },
    );
    if (process.argv.includes("--refresh")) {
      await a.revoke({session});
      await db.end();
      console.log("Private invitations rotated.");
      return;
    }
  }
  for (const type of [
    "proposal",
    "verified",
    "uncertain",
    "help",
    "assigned",
    "stopped",
    "closed",
    "failed",
  ]) {
    const awb = type + "-" + randomUUID();
    await transaction(db, (client) =>
      store.save(
        client,
        {
          awb,
          ndr_id: awb,
          brand: "Indigo Sample",
          attempted_at: new Date(Date.now() - 15 * 60000).toISOString(),
          reason_code: "CUSTOMER_NOT_REACHABLE",
          customer: {
            phone:
              "8" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0"),
            preferred_language: "en",
          },
        },
        "open",
      ),
    );
    const ndr = (
      await db.query(
        "select id from rescue.ndrs where tenant_id=$1 and external_id=$2",
        [store.tenant, awb],
      )
    ).rows[0];
    const id = await initialize(store, ndr.id, new Date());
    await agent.complete(id, "outreach");
    const token = await a.issueCustomer(id);
    if (["verified", "proposal", "uncertain"].includes(type)) {
      await agent.respond(id, token, validDays(new Date()).at(-1) + " morning");
      if (type !== "proposal") await agent.respond(id, token, "Yes");
    } else if (type === "failed") {
      await db.query(
        "INSERT INTO rescue.scheduled_jobs(tenant_id,conversation_id,kind,status,dedupe,due,priority,attempts) VALUES($1,$2,'reminder','dead',$3,now(),4,6)",
        [store.tenant, id, "sample:" + id],
      );
    } else if (type === "assigned") {
      const [row] = await agent.service.desk(session, id);
      await agent.service.takeover(
        id,
        session,
        row.version,
        "Synthetic handover",
      );
    } else
      await agent.respond(
        id,
        token,
        type === "closed" ? "idiot" : type === "stopped" ? "STOP" : "human",
      );
    await a.revoke({ customer: token });
  }
  await a.revoke({ session });
  const next = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port + 1),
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
      if ((await fetch("http://127.0.0.1:" + (port + 1) + "/api/health")).ok)
        break;
    } catch {}
    await delay(250);
  }
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.host !== "127.0.0.1:" + port) {
        res.writeHead(403).end();
        return;
      }
      const url = new URL(req.url, origin);
      if (
        ["/api/customer", "/api/ops"].includes(url.pathname) &&
        ["GET", "POST"].includes(req.method)
      ) {
        const webRequest = new Request(url, {
          headers: req.headers,
          method: req.method,
          ...(req.method === "POST"
            ? { body: Readable.toWeb(req), duplex: "half" }
            : {}),
        });
        const response =
          url.pathname === "/api/ops"
            ? await desk(webRequest, store, origin, true, reports)
            : await customer(webRequest, agent, origin, true);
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
          port: port + 1,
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
  server.listen(port, "127.0.0.1", () =>
    console.log("Simulation ready. Open private/local-rescue-v1/open.html"),
  );
  let busy = false,
    nextBeat = 0;
  await beat(store);
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      if (Date.now() >= nextBeat) {
        await beat(store);
        nextBeat = Date.now() + 10000;
      }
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
    void reports.end();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}
main().catch(() => {
  console.error("Demo unavailable. Check the local database, build and ports.");
  process.exit(1);
});
