import "server-only";
import type { Store } from "../db/store";

export async function beat(s: Store) {
  await s.pool.query(
    "INSERT INTO rescue.worker_heartbeats(tenant_id,seen_at) VALUES($1,clock_timestamp()) ON CONFLICT(tenant_id) DO UPDATE SET seen_at=excluded.seen_at",
    [s.tenant],
  );
}
export function heartbeatStatus(last: Date | null, now = Date.now()) {
  if (!last) return "Unavailable";
  const age = now - last.getTime();
  return age >= 0 && age < 45000 ? "Available" : "Stale";
}
