import { afterAll, expect, it, vi } from "vitest";
import { Accounts } from "../../src/lib/conversations/access";
import { Executor } from "../../src/lib/tms/actions";
import { Store, SharedBudget } from "../../src/lib/db/store";
import { Tms } from "../../src/lib/tms/client";
import { Handlers } from "../../src/lib/jobs/handlers";
import { pool, restartFixture } from "./support";
vi.mock("server-only", () => ({}));
afterAll(() => pool.end());
it("reclaims a leased outreach and restores encrypted evaluator access across restart", async () => {
  const seed = process.env.RESCUE_FIXTURE_SEED!;
  const s = await Store.bind(
    pool,
    new Tms("restart-job-fixture", new SharedBudget(pool)),
    seed,
  );
  const record = (
    await pool.query(
      "SELECT protected FROM public.fixture_handles WHERE tenant=$1",
      [s.tenant],
    )
  ).rows[0];
  const ref = s.recover(record.protected, "test-handle") as string;
  const restored = await Store.evaluator(pool, ref, seed);
  expect(restored.store.tenant).toBe(s.tenant);
  const h = new Handlers(
    s,
    () => new Date(Date.now() + 240000),
    async () => "restart fixture",
  );
  expect(await h.step()).toBe(true);
  expect(
    (
      await pool.query(
        "SELECT attempts,status FROM rescue.scheduled_jobs WHERE conversation_id=$1 AND kind='outreach'",
        [restored.conversationId],
      )
    ).rows[0],
  ).toEqual({ attempts: 2, status: "done" });
});

it("replays one durable booking after Node and PostgreSQL restart", async () => {
  const store = await restartFixture(false);
  const executor = new Executor(store);
  const pending = await executor.pending();
  expect(pending).toHaveLength(1);
  expect(pending[0].state).toBe("UNCERTAIN");
  expect(await executor.resume(pending[0].confirmation)).toBe("SUCCEEDED");
  expect(
    (await pool.query("SELECT calls FROM public.fixture_bookings")).rows,
  ).toEqual([{ calls: 5 }]);
  expect(await executor.pending()).toHaveLength(0);
  const events = (await store.timeline("restart")).map((row) => row.kind);
  expect(events).toContain("action_uncertain");
  expect(events.at(-1)).toBe("action_succeeded");
});

it("retains evaluation history across database restart", async () => {
  expect(
    (
      await pool.query(
        "SELECT status FROM rescue.evaluation_runs WHERE id='aaaaaaaa-bbbb-cccc-dddd-000000000001'",
      )
    ).rows,
  ).toEqual([{ status: "failed" }]);
});

it("exchanges the persisted customer invitation once after a database restart", async () => {
  const s = await Store.bind(
    pool,
    new Tms("audit-restart", new SharedBudget(pool)),
    process.env.RESCUE_FIXTURE_SEED!,
  );
  const { ref, id } = s.recover(
    (
      await pool.query(
        "SELECT secured FROM public.restart_access WHERE tenant=$1",
        [s.tenant],
      )
    ).rows[0].secured,
    "restart-invite",
  ) as { ref: string; id: string };
  const a = new Accounts(s);
  const session = await a.exchange(ref);
  expect(await a.scoped(a.sessionToken(session))).toBe(id);
  await expect(a.exchange(ref)).rejects.toThrow();
});
