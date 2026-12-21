import { afterAll, expect, it, vi } from "vitest";
import { Executor } from "../../src/lib/tms/actions";
import { pool, restartFixture } from "./support";
vi.mock("server-only", () => ({}));
afterAll(() => pool.end());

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
