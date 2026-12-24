import {
  Package,
  Send,
  MessagesSquare,
  CircleCheck,
  Clock3,
  ShieldQuestion,
  Forward,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { type Data, type Series, date, pretty } from "./shared";
function ratio(a: number, b: number) {
  return b ? ((a * 100) / b).toFixed(1) + "%" : "—";
}
function duration(seconds: number | null) {
  if (seconds === null) return "—";
  const minutes = Math.round(seconds / 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return [days && `${days}d`, (days || hours) && `${hours}h`, `${minutes % 60}m`]
    .filter(Boolean).join(" ");
}
function Bars({
  items,
  field = "volume",
  title,
}: {
  items: Series[];
  field?:
    "volume" | "contacted" | "responded" | "resolved" | "help" | "uncertain";
  title: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.volume));
  return (
    <section className="panel">
      <h2>{title}</h2>
      {!items.length && <p>No records in this range.</p>}
      {items.map((x) => (
        <div className="barRow" key={x.label}>
          <span>{x.dimension === "Reason" ? pretty(x.label) : x.label}</span>
          <b>{x[field]}</b>
          <div>
            <i style={{ width: (x[field] / max) * 100 + "%" }} />
          </div>
        </div>
      ))}
    </section>
  );
}
export function Summary({
  data: d,
  extended,
  recordedChecks,
}: {
  data: Data;
  extended: boolean;
  recordedChecks: boolean;
}) {
  const s = d.stats,
    group = (k: string) => s.series.filter((i) => i.dimension === k),
    days = group("Day").reverse();
  const cards = (extended ? [
    [Forward, "Rescued %", s.known ? ratio(s.rescued, s.shipments) : "—"],
    [Truck, "Confirmed rescued", s.known ? s.rescued : "—"],
    [Clock3, "Average time to resolve", duration(s.average)],
  ] : [
    [Package, "NDR records", s.reports],
    [Package, "Unique shipments", s.shipments],
    [Send, "Outreach initiated", s.outreach],
    [MessagesSquare, "Contacted", s.contacted],
    [CircleCheck, "Resolved", s.resolved],
    [ShieldQuestion, "Human takeovers", s.takeovers],
  ]) as readonly (readonly [typeof Package, string, number | string])[];
  return (
    <>
      {d.hasRecordedChecks && (
        <p className="note">{recordedChecks ? "Recorded sandbox checks" : d.hasPilotCohort ? "Original pilot cohort" : "Operational records"}</p>
      )}
      <div className="kpis">
        {cards.map(([Icon, label, value]) => (
          <section key={label}>
            <span>
              <Icon size={17} />
              {label}
            </span>
            <strong>{value}</strong>
            {Icon === Clock3 && (
              <small>First NDR failure to verified resolution · {s.resolution_samples} resolved shipments</small>
            )}
          </section>
        ))}
      </div>
      {!!s.simulated_resolved && (
        <p className="note">{s.simulated_resolved} resolved in your simulated TMS session. Delivery outcomes use recorded downstream evidence.</p>
      )}
      {!!s.official_resolved && (
        <p className="note">{s.official_resolved} verified by the Official TMS sandbox. Delivery outcomes use recorded downstream evidence.</p>
      )}
      {d.publicDemo && <p className="note">Historical or officially verified resolutions {s.verified_resolved ?? s.resolved} · Your simulated resolutions {s.simulated_resolved ?? 0}</p>}
      {!extended ? <section className="panel">
        <h2>Needs attention</h2>
        {Object.entries({
          "Silence awaiting review": s.silence_review,
          "Customer-requested help awaiting review": s.requested_help,
          "Other support review": s.other_review,
          "Uncertain writes": s.uncertain,
        }).map(([label, value]) => (
          <div className="fact" key={label}>{label}<b>{value}</b></div>
        ))}
        <p><Link href="/ops/inbox">Open inbox</Link></p>
      </section> : <>
      <details className="panel">
        <summary>Contact, actions and cost breakdown</summary>
        <p>
          NDR records count events. Other headline counts use distinct shipments
          in the selected IST cohort. Contact means a customer reply. Outreach
          counts publication of the initial customer chat message.
        </p>
        {Object.entries({
          "Outreach job attempted": s.outreach_attempted,
          "Customer replies": s.responded,
          "Contact rate": ratio(s.contacted, s.shipments),
          "Resolution rate": ratio(s.resolved, s.shipments),
          "Rescue actions completed": s.initiated,
          "Reattempt scheduled": s.scheduled,
          "Address updated": s.addresses,
          "Prepaid conversion": s.prepaid,
          "Pending delivery outcome": s.pending,
          "RTO initiated": s.rto_started,
          "RTO confirmed": s.known ? s.returned : "—",
          "Opt-outs": s.opted_out,
        }).map(([label, value]) => (
          <div key={label} className="fact">
            {label}
            <b>{value}</b>
          </div>
        ))}
        <h3>Estimated operating costs · INR</h3>
        {Object.entries({
          "AI inference": s.costs.ai,
          Messaging: s.costs.messaging,
          Hosting: s.costs.hosting,
          "Other operations": s.costs.other,
          Total: s.costs.total,
          "Per completed rescue action": s.costs.perAction,
          "Per confirmed rescue": s.costs.perRescue,
        }).map(([label, v]) => (
          <div key={label} className="fact">
            {label}
            <b>{v == null ? "—" : "₹" + v.toFixed(2)}</b>
          </div>
        ))}
        <p>
          Estimates use recorded AI usage and configured allocations. Actual
          invoices unavailable. Missing evidence appears as —.
        </p>
        {(s.costs.perRescue ?? 0) > 10 && (
          <p role="status">
            Above ₹10 per rescue. Check the expense breakdown and how many
            initiated actions have confirmed delivery before changing the
            workflow.
          </p>
        )}
      </details>
      <div className="panels">
        <section className="panel">
          <h2>Delivery recovery</h2>
          <p>Distinct shipments · selected cohort</p>
          {[
            ["Rescue initiation · proxy", ratio(s.initiated, s.shipments)],
            [
              "RTO rate · known outcomes", ratio(s.returned, s.known),
            ],
            ["Successful reattempts", ratio(s.successful, s.completed)],
            [
              "Median from first NDR failure",
              duration(s.median),
            ],
            [
              "Average from initial outreach to verified resolution",
              `${duration(s.outreach_average)} · ${s.outreach_resolution_samples} resolved shipments`,
            ],
            [
              "Potential freight avoided (₹150–200 per confirmed rescue)",
              s.known ? "₹" + 150 * s.rescued + "–" + 200 * s.rescued : "—",
            ],
            [
              "Estimated AI cost / rescue",
              !d.simulation && s.cost && s.rescued
                ? "$" + (Number(s.cost) / s.rescued).toFixed(4)
                : "—",
            ],
          ].map(([label, value]) => (
            <div className="fact" key={label}>
              {label}
              <b>{value}</b>
            </div>
          ))}
          <p>
            — Insufficient evidence. {s.known} shipments have downstream
            evidence. A booking alone does not prove delivery.
          </p>
        </section>
        <Bars items={group("Reason")} title="Failure reasons" />
        <section className="panel span">
          <h2>Volume & response</h2>
          <p>NDR cohorts by day in IST · most recent 30 active days</p>
          {!days.length && <p>No activity in this range.</p>}
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Day",
                    "NDRs",
                    "Outreach",
                    "Contacted",
                    "Resolved",
                    "Takeovers",
                    "Uncertain",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days.map((day) => (
                  <tr key={day.label}>
                    <td>{day.label}</td>
                    {(
                      [
                        "volume",
                        "outreach",
                        "contacted",
                        "resolved",
                        "help",
                        "uncertain",
                      ] as const
                    ).map((k) => (
                      <td key={k}>
                        <b>{day[k]}</b>
                        <meter
                          min={0}
                          max={Math.max(...days.map((v) => v.volume))}
                          value={day[k]}
                          aria-label={day.label + " " + k}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
            <Bars items={group("Outcome")} title="Resolution outcomes" />
            <Bars items={group("Language")} title="Languages" />
            <Bars items={group("Brand")} title="Reports by brand" />
            <Bars
              items={group("Brand")}
              field="resolved"
              title="Resolved by brand"
            />
            <Bars
              items={group("Brand")}
              field="responded"
              title="Replies by brand"
            />
      </div>
      <p className="note">
        Four-week targets only · RTO below 24% · reattempt success above 70% ·
        median resolution under 2 hours. Group charts show up to 30 categories,
        scaled to the largest report count.
      </p>
      </>}
    </>
  );
}
export function System({ health }: { health: NonNullable<Data["health"]> }) {
  const timestamp = (value: string | null) => value ? date(value) : "Unavailable";
  return (
    <div className="panels">
      {Object.entries({
        Application: "Responding",
        PostgreSQL: "Connected",
        Worker: health.worker,
        "Last heartbeat": timestamp(health.heartbeat),
        "Active leases": health.running,
        "Last completed job": timestamp(health.last_job),
        "Ready jobs": health.pending,
        "Waiting jobs": health.waiting,
        "Failed jobs": health.failed,
        "Last completed feed cycle": timestamp(health.sync),
        "AI provider": health.ai,
        "Reconciliation backlog": health.uncertain,
      }).map(([label, value]) => (
        <div className="panel fact" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
