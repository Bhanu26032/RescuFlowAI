import { Pool } from "pg";
import {
  runtimeConfig,
  schemaReady,
  workerReady,
  workstation,
} from "../dist/config/runtime.js";
const service = process.argv[2];
try {
  if (service === "web") {
    const r = await fetch(
      "http://127.0.0.1:" +
        (Number(process.env.PORT) || 3000) +
        "/api/health/ready",
      { redirect: "error", signal: AbortSignal.timeout(10000) },
    );
    if (!r.ok || !(await r.json()).ready) throw Error();
  } else if (service === "worker") {
    const { database } = runtimeConfig(process.env);
    const pool = new Pool({ ...database, max: 1 });
    try {
      await schemaReady(pool, workstation(process.env));
      if (!(await workerReady(pool, process.env.TMS_API_KEY))) throw Error();
    } finally {
      await pool.end();
    }
  } else throw Error();
  console.log("Service ready");
} catch {
  console.error("Service not ready");
  process.exitCode = 1;
}
