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
import { type Data, type Series, pretty, date } from "./shared";
function ratio(a: number, b: number) {
  return b ? ((a * 100) / b).toFixed(1) + "%" : "—";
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
}: {
  data: Data;
  extended: boolean;
}) {
  const s = d.stats,
    group = (k: string) => s.series.filter((i) => i.dimension === k),
    days = group("Day").reverse();
  const cards = [
    [Package, "NDR shipments", s.shipments],
    [Send, "Outreach initiated", s.outreach],
    [MessagesSquare, "Contacted", s.contacted],
    [CircleCheck, "Resolved", s.resolved],
    [Forward, "Rescued %", s.known ? ratio(s.rescued, s.shipments) : "—"],
    [Truck, "Confirmed rescued", s.known ? s.rescued : "—"],
    [ShieldQuestion, "Human assistance", s.help],
    [
      Clock3,
      "Time to resolve",
      s.median == null ? "—" : Math.round(s.median / 6) / 10 + " min",
    ],
  ] as const;
  return (
    <>
      <div className="kpis">
        {cards.map(([Icon, label, value]) => (
          <section key={label}>
            <span>
              <Icon size={17} />
              {label}
            </span>
            <strong>{value}</strong>
          </section>
        ))}
      </div>
      <details className="panel">
        <summary>Contact, actions and cost breakdown</summary>
        <p>
          One count per shipment within the selected IST cohort. Contact means a
          customer reply. Outreach counts inbox publication. Rates use all
          selected shipments unless specified.
        </p>
        {Object.entries({
          "Customers responded": s.responded,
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
          "Human takeovers": s.takeovers,
          "Uncertain writes": s.uncertain,
        }).map(([label, value]) => (
          <div key={label} className="fact">
            {label}
            <b>{value}</b>
          </div>
        ))}
        <p>
          Median runs from first failure to verified resolution. Reattempt
          success uses only completed reattempts. Rescue requires later
          confirmed delivery.
        </p>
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
              "Confirmed rescue rate",
              s.known ? ratio(s.rescued, s.shipments) : "—",
            ],
            ["RTO rate · known outcomes", ratio(s.returned, s.known)],
            ["Successful reattempts", ratio(s.successful, s.completed)],
            [
              "Median resolution",
              s.median == null ? "—" : Math.round(s.median / 6) / 10 + " min",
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
                    "Help",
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
        {extended && (
          <>
            <Bars items={group("Outcome")} title="Resolution outcomes" />
            <Bars
              items={group("Resolution time")}
              title="Time from recorded attempt"
            />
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
          </>
        )}
      </div>
      <p className="note">
        Four-week targets only · RTO below 24% · reattempt success above 70% ·
        median resolution under 2 hours. Group charts show up to 30 categories,
        scaled to the largest report count.
      </p>
    </>
  );
}
export function System({ data: d }: { data: Data }) {
  const h = d.health;
  return (
    <>
      <div className="panels">
        {Object.entries({
          Application: "Responding",
          PostgreSQL: "Connected",
          Worker: h.worker,
          "Last heartbeat": date(h.heartbeat),
          "Active leases": h.running,
          "Last completed job": date(h.last_job),
          "Ready jobs": h.pending,
          "Waiting jobs": h.waiting,
          "Failed jobs": h.failed,
          "Last completed feed cycle": date(h.sync),
          "TMS connectivity": d.simulation ? "Simulation" : "Unverified",
          "AI provider": h.ai,
          "Genuine inference": "Unverified",
          "Reconciliation backlog": h.uncertain,
        }).map(([key, val]) => (
          <div className="panel fact" key={key}>
            {key}
            <strong>{val}</strong>
          </div>
        ))}
      </div>
      <p className="note">
        Database observations only. No external probes are sent.
      </p>
    </>
  );
}
