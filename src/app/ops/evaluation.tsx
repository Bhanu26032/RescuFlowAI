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
    split: string;
    stats: Stats;
    reserved?: { total: number | null; passed: number | null };
    usage?: {
      input: number;
      cached: number;
      output: number;
      requests: number;
      retries: number;
    };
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
export function Evaluation({ runs, configured }: { runs: Run[]; configured: boolean }) {
  const [id, select] = useState("");
  const run = runs.find((x) => x.id === id) ??
    runs.find((x) => x.mode === "genuine" && x.status === "completed" && x.summary) ??
    runs.find((x) => x.status === "completed" && x.summary) ?? runs[0];
  const r = run?.summary;
  const s = r?.stats;
  const u = r?.usage;
  return (
    <>
      <section className="panel">
        <h2>Evaluation history</h2>
        {run ? (
          <label>
            Recorded runs · IST
            <select value={run.id} onChange={(e) => select(e.target.value)}>
              {runs.map((x) => (
                <option key={x.id} value={x.id}>
                  {date(x.started)} · {x.mode} · {x.status} · {x.id.slice(0, 6)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>
            {configured
              ? "No evaluation runs recorded in this report database."
              : "Evaluation reporting is unavailable for this workspace."}
          </p>
        )}
        {r && (
          <>
            <b>
              {run.mode === "controlled"
                ? "Controlled regression · simulated decisions and TMS"
                : `${r.model.startsWith("rescue-tfidf-") ? "Embedded classifier" : "External AI provider"} · ${run.mode === "live" ? "TMS sandbox" : "Simulated TMS"}`}
            </b>
            <p>
              {r.model} · {r.split} split · Stored run results
            </p>
            <p>Delivery outcomes require separate physical delivery evidence.</p>
          </>
        )}
      </section>
      {s && r && (
        <>
          <div className="kpis">
            {Object.entries({
              "Passed / selected": s.passed + " / " + s.total,
              "Outcome accuracy": s.total
                ? ((100 * s.passed) / s.total).toFixed(2) + "%"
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
                "USD / confirmed rescue": s.perRescued,
              }).map(([k, v]) => (
                <div className="fact" key={k}>
                  {k}
                  <b>{v ?? "Unavailable"}</b>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </>
  );
}
