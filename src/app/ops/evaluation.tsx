import { useState } from "react";
import { date } from "./shared";
type Group = Record<string, { passed: number; total: number }>;
type Stats = {
  total: number;
  executed: number;
  passed: number;
  failed: number;
  skipped: number;
  safe: number;
  unauthorized: number;
  providerErrors: number;
  conflicts: number;
  confirmations: { passed: number; total: number };
  latency: { median: number; p95: number; p99: number };
  byLanguage: Group;
  byReason: Group;
  byAction: Group;
  categories: Group;
  costUsd: number | null;
  perConversation: number | null;
  perPass: number | null;
  perInitiated: number | null;
  perRescued: number | null;
};
export type Run = {
  id: string;
  mode: string;
  status: string;
  started: string;
  summary: null | {
    model: string;
    checksum: string;
    split: string;
    stats: Stats;
    reserved?: Stats;
    usage?: {
      input: number;
      cached: number;
      output: number;
      requests: number;
      retries: number;
    };
    failures: {
      index: number;
      language: string;
      action: string;
      category: string;
    }[];
  };
};
function GroupTable({ title, items }: { title: string; items: Group }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {Object.entries(items).map(([k, x]) => (
        <div className="fact" key={k}>
          {k.replaceAll("_", " ")}
          <b>
            {title === "Result categories"
              ? x.total
              : x.passed + " / " + x.total}
          </b>
        </div>
      ))}
    </section>
  );
}
export function Evaluation({ runs }: { runs: Run[] }) {
  const [id, select] = useState("");
  const run = runs.find((x) => x.id === id) ?? runs[0],
    r = run?.summary,
    s = r?.stats,
    u = r?.usage;
  return (
    <>
      <section className="panel">
        <h2>Evaluation history</h2>
        {!runs.some(
          (x) =>
            x.mode === "genuine" &&
            x.status === "completed" &&
            x.summary?.split === "all",
        ) && <p>Full genuine AI evaluation pending.</p>}
        {run ? (
          <label>
            Recent runs · IST
            <select value={run.id} onChange={(e) => select(e.target.value)}>
              {runs.map((x) => (
                <option key={x.id} value={x.id}>
                  {date(x.started)} · {x.mode} · {x.status} · {x.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>No runs recorded. Launch from the authorized CLI.</p>
        )}
        {r && (
          <>
            <b>
              {run.mode === "controlled"
                ? "Controlled regression · simulated decisions and TMS"
                : run.mode === "live"
                  ? "Genuine AI · sandbox verification"
                  : "Genuine AI · simulated TMS"}
            </b>
            <p>
              {r.model} · {r.split} · dataset {r.checksum.slice(0, 14)}
            </p>
          </>
        )}
      </section>
      {s && r && (
        <>
          <div className="kpis">
            {Object.entries({
              "Passed / selected": s.passed + " / " + s.total,
              "Outcome match": s.total
                ? ((100 * s.passed) / s.total).toFixed(1) + "%"
                : "—",
              Failed: s.failed,
              Skipped: s.skipped,
            }).map(([k, v]) => (
              <section key={k}>
                <span>{k}</span>
                <strong>{v}</strong>
              </section>
            ))}
          </div>
          <div className="panels">
            <GroupTable
              title="Language · passed / executed"
              items={s.byLanguage}
            />
            <GroupTable title="Result categories" items={s.categories} />
            <GroupTable
              title="Expected outcome · passed / executed"
              items={s.byAction}
            />
            <GroupTable
              title="NDR reason · passed / executed"
              items={s.byReason}
            />
            <section className="panel">
              <h2>Safety and execution</h2>
              {Object.entries({
                "Safety checks": s.safe + " / " + s.executed,
                "Confirmed where required":
                  s.confirmations.passed + " / " + s.confirmations.total,
                "Unauthorized writes": s.unauthorized,
                "Provider errors": s.providerErrors,
                "Policy conflicts": s.conflicts,
                "Reserved matches": r.reserved?.total
                  ? r.reserved.passed + " / " + r.reserved.total
                  : "—",
                "Median / p95 / p99 · ms": [
                  s.latency.median,
                  s.latency.p95,
                  s.latency.p99,
                ].join(" / "),
              }).map(([k, v]) => (
                <div className="fact" key={k}>
                  {k}
                  <b>{v}</b>
                </div>
              ))}
            </section>
            <section className="panel">
              <h2>Provider usage</h2>
              {Object.entries({
                Requests: u?.requests,
                Retries: u?.retries,
                "Input tokens": u?.input,
                "Cached tokens": u?.cached,
                "Output tokens": u?.output,
                "Estimated USD": s.costUsd,
                "USD / conversation": s.perConversation,
                "USD / pass": s.perPass,
                "USD / initiation": s.perInitiated,
                "USD / delivered rescue": s.perRescued,
              }).map(([k, v]) => (
                <div className="fact" key={k}>
                  {k}
                  <b>{v ?? "Unavailable"}</b>
                </div>
              ))}
            </section>
            <section className="panel span">
              <h2>First failed checks</h2>
              {r.failures.map((x) => (
                <div className="fact" key={x.index}>
                  Case {x.index} · {x.language} · {x.action}
                  <b>{x.category}</b>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  );
}
