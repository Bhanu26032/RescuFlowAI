import { syntheticReceipt } from "../../scripts/synthetic-receipt.mjs";
import { createHash } from "node:crypto";
import { Pool } from "pg";
import { Store } from "../../src/lib/db/store";
import { Tms } from "../../src/lib/tms/client";

const { RESCUE_TEST_PORT, RESCUE_TEST_PASSWORD, RESCUE_FIXTURE_SEED } =
  process.env;
if (!RESCUE_TEST_PORT || !RESCUE_TEST_PASSWORD || !RESCUE_FIXTURE_SEED)
  throw Error("Run via npm run test:db");
export const testPool = () =>
  new Pool({
    host: "127.0.0.1",
    port: Number(RESCUE_TEST_PORT),
    user: "rescue_test",
    password: RESCUE_TEST_PASSWORD,
    database: "postgres",
  });
export const pool = testPool();

// A separate fixture table remembers simulated bookings across processes.
// An altered key creates a second row and an altered body fails the replay.
export async function restartFixture(lose: boolean) {
  const client = new Tms(
    "restart-fixture",
    {
      reserve: async () => 0,
      pause: async () => {},
    },
    async (url, init) => {
      if (String(url).includes("/ndr"))
        return Response.json({
          data: [
            {
              awb: "restart",
              ndr_id: "restart-1",
              reason_code: "COD_NOT_READY",
            },
          ],
          next_page: null,
        });
      if (init?.method !== "POST") return Response.json({ awb: "restart" });
      const key = new Headers(init.headers).get("Idempotency-Key");
      const digest = createHash("sha256")
        .update(String(init.body))
        .digest("hex");
      const result = await pool.query(
        `INSERT INTO public.fixture_bookings VALUES($1,$2,1)
      ON CONFLICT (idem) DO UPDATE SET calls=fixture_bookings.calls+1
      WHERE fixture_bookings.digest=excluded.digest RETURNING calls`,
        [key, digest],
      );
      if (!result.rowCount) return new Response(null, { status: 400 });
      if (lose) throw Error("simulated loss");
      return syntheticReceipt(url,init);
    },
    {
      now: () => Date.parse("2026-01-05T05:00Z"),
      random: () => 0,
      sleep: async () => {},
    },
  );
  return Store.bind(pool, client, RESCUE_FIXTURE_SEED!);
}
