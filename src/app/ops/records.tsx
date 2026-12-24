import { useState } from "react";
import {
  api,
  type Data,
  type BrandPolicy,
  date,
  pretty,
  ref,
  langs,
} from "./shared";
type Send = (body: Record<string, unknown>) => Promise<boolean>;
export function Brands({ data, send }: { data: Data; send: Send }) {
  const admin = data.role === "administrator";
  return (
    <div className="panels">
      {data.brands.map((b) => (
        <form
          className="panel"
          key={b.name + JSON.stringify(b)}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const policy = {
              ...b,
              tone: f.get("tone"),
              opening: f.get("opening"),
              active: f.has("active"),
              languages: f.getAll("languages"),
              actions: f.getAll("actions"),
            } as BrandPolicy;
            if (window.confirm("Apply this policy to " + b.name + "?"))
              await send({ command: "brand", policy });
          }}
        >
          <h2>{b.name}</h2>
          {!b.actions.length && (
            <p>
              Review only · no shipment changes. An administrator can enable
              individual actions.
            </p>
          )}
          <fieldset disabled={!admin}>
            <label>
              Tone
              <select name="tone" defaultValue={b.tone}>
                {["neutral", "warm", "formal"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Opening
              <select name="opening" defaultValue={b.opening}>
                <option>standard</option>
                <option>brief</option>
              </select>
            </label>
            {(["languages", "actions"] as const).map((k) => (
              <fieldset key={k}>
                <legend>{pretty(k)}</legend>
                {(k === "languages"
                  ? langs
                  : ["reattempt", "address", "rto", "payment-mode"]
                ).map((x) => (
                  <label className="check" key={x}>
                    <input
                      type="checkbox"
                      name={k}
                      value={x}
                      defaultChecked={b[k].includes(x)}
                    />
                    {x}
                  </label>
                ))}
              </fieldset>
            ))}
            <label className="check">
              <input type="checkbox" name="active" defaultChecked={b.active} />
              Active
            </label>
            {admin && <button className="primary">Save policy</button>}
          </fieldset>
        </form>
      ))}
      {!data.brands.length && <p>No brands yet.</p>}
    </div>
  );
}
export function List({
  data: d,
  page,
  setPage,
  select,
  inbox,
}: {
  data: Data;
  page: number;
  setPage: (p: number) => void;
  select: (id: string) => void;
  inbox: boolean;
}) {
  const total = d.rows[0]?.total;
  return (
    <div className="panel listing">
      {inbox ? (
        d.rows.map((r) => (
          <button className="thread" key={r.id} onClick={() => select(r.id)}>
            <b>
              {ref(r.awb)} · {r.brand}
            </b>
            <span>
              {pretty(r.state)} · {r.language || "—"}
            </span>
            <span>
              {r.assigned || pretty(r.owner)} ·{" "}
              {r.sender
                ? pretty(r.sender) + " message · private"
                : "No messages"}
            </span>
            <small>{date(r.activity)}</small>
          </button>
        ))
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Shipment",
                  "Priority",
                  "Reason",
                  "Language",
                  "Conversation",
                  "Resolution",
                  "Owner",
                  "Last activity · IST",
                  "NDR status",
                  "Payment",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button onClick={() => select(r.id)}>{ref(r.awb)}</button>
                    <small>{r.brand}</small>
                  </td>
                  <td>
                    {r.issue ? (
                      <>
                        <b className={r.priority}>{r.priority}</b>
                        <small>
                          {pretty(r.issue)} · {r.age} min
                        </small>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{pretty(r.reason)}</td>
                  <td>{r.language || "—"}</td>
                  <td>
                    <span className="pill">{pretty(r.state)}</span>
                  </td>
                  <td>{r.simulated_resolution ? "Simulated resolution" : r.official_resolution ? "Official sandbox resolution" : r.resolution}</td>
                  <td>{r.assigned || pretty(r.owner)}</td>
                  <td>{date(r.activity)}</td>
                  <td>{pretty(r.status)}</td>
                  <td>
                    {r.payment_status ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!total && <p>No matching records. Change filters or go back.</p>}
      <div className="pages">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        <span>
          {page} {total ? "· " + total + " records" : ""}
        </span>
        <button
          disabled={!total || page * 20 >= total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
export type Options = {
  record?: string;
  reveal?: boolean;
  older: number;
  events: number;
};
function Invitation({
  record: r,
  manage,
}: {
  record: Data["detail"];
  manage: boolean;
}) {
  const [notice, set] = useState(""),
    [busy, wait] = useState(false),
    [link, show] = useState("");
  async function run(mode: string) {
    if (
      (mode === "rotate" || mode === "revoke") &&
      !confirm(
        "Invalidate all previous links and browser sessions for this conversation?",
      )
    )
      return;
    if (
      mode === "distributed" &&
      !confirm(
        "Confirm that you shared this link privately with the intended customer?",
      )
    )
      return;
    const customer = mode === "open" ? window.open("", "_blank") : null;
    if (customer) customer.opener = null;
    wait(true);
    show("");
    set("");
    try {
      const result = await api({
        command: "invitation",
        conversation: r.conversation,
        version: r.version,
        request: crypto.randomUUID(),
        mode,
      });
      if (mode === "open" && !result.link) throw Error("Missing chat link");
      if (result.link) {
        if (mode === "open") {
          const url = new URL(result.link);
          if (
            url.origin !== location.origin ||
            url.pathname !== "/chat" ||
            !/^#[\w-]{43}$/.test(url.hash)
          )
            throw Error("Invalid chat link");
          if (customer && !customer.closed) customer.location.replace(url.href);
          else show(url.href);
          return;
        }
        try {
          await navigator.clipboard.writeText(result.link);
          set("Private link copied. Share only with the intended recipient.");
        } catch {
          show(result.link);
          set("Select the private link below to copy manually.");
        }
      } else
        set(
          mode === "revoke"
            ? "Access revoked."
            : "Manual distribution recorded.",
        );
    } catch {
      customer?.close();
      set(
        mode === "open"
          ? "Chat unavailable. Check that the first message is published and the conversation is active."
          : "Unavailable or expired. Refresh the case or generate a new link.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className="outline" disabled={busy || !r.outreach_at} onClick={() => void run("open")}>
        Open customer chat
      </button>
      {!r.outreach_at && <p>Waiting for the initial chat message.</p>}
      {r.state === "ESCALATED" && r.owner === "automation" && (
        <p>Take ownership and release the conversation to resume automated replies.</p>
      )}
      {manage && (
        <details>
          <summary>Customer chat invitation</summary>
          <p>
            Links are single use. Replacing a link signs out existing chat sessions.
          </p>
          <div className="actions">
            {[
              ["issue", "Copy link"],
              ["rotate", "Replace and copy"],
              ["distributed", "Record manual sharing"],
              ["revoke", "Revoke access"],
            ].map(([mode, label]) => (
              <button key={mode} disabled={busy} onClick={() => void run(mode)}>
                {label}
              </button>
            ))}
          </div>
        </details>
      )}
      <p role="status">{notice}</p>
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer">
          Continue to customer chat
        </a>
      )}
    </>
  );
}
export function RecordView({
  data: d,
  options: q,
  update,
  send,
  busy,
}: {
  data: Data;
  options: Options;
  update: (x: Options) => void;
  send: Send;
  busy: boolean;
}) {
  const session = d.shipmentSession?.source === d.detail.id ? d.shipmentSession : undefined;
  const r = session ? {
    ...d.detail,
    state: session.state,
    status: session.status,
    resolution: session.resolution,
    action: session.action ?? "",
    execution: session.execution ?? "",
    assigned: "",
    owner: session.owner,
    language: session.language,
    proposal: session.proposal ?? "",
    confirmation: session.confirmation ?? "",
    issue: session.issue ?? "",
    terminal: session.terminal ?? undefined,
    last_check: session.lastCheck ?? undefined,
    payment_status: session.paymentStatus,
    intent: "",
    asked: "",
    checks: [],
    messages: session.messages,
  } : d.detail;
  const [value, write] = useState("");
  const done = ["CLOSED", "RESOLVED", "OPTED_OUT"].includes(r.state),
    blocked = ["ACTION_UNCERTAIN", "EXECUTING_ACTION"].includes(r.state);
  const manageInvitation = r.mine || d.role !== "operator";
  const action = (command: string, text?: string) =>
    send({
      command,
      text,
      request: crypto.randomUUID(),
      conversation: r.conversation,
      version: r.version,
    });
  return (
    <div className="case">
      <section className="panel">
        <span className="pill">{pretty(r.state)}</span>
        <h2>{r.awb}</h2>
        {d.publicDemo && /^DLV[A-Z0-9]{6,24}$/.test(r.awb) && (
          <a className="outline" href={`/chat/open/${r.id}`} target="_blank" rel="noopener noreferrer">
            Open customer chat
          </a>
        )}
        {r.execution === "SUCCEEDED" && r.action !== "opt-out" && (
          <p>
            {r.action === "rto"
              ? "RTO initiated"
              : r.action === "payment-mode"
                ? "Payment mode updated"
                : "Rescue action completed"} ·{" "}
            {r.terminal
              ? pretty(r.terminal)
              : r.last_check === "outcome_read_failed"
                ? "Outcome unavailable · read failed"
                : r.last_check === "outcome_unavailable"
                  ? "Outcome unavailable"
                  : "Awaiting delivery outcome"}
          </p>
        )}
        {!d.publicDemo && r.conversation && !done &&
          (manageInvitation || (d.sandbox && r.owner === "automation")) && (
          <Invitation key={r.conversation} record={r} manage={manageInvitation} />
        )}
        {!r.conversation && <p>The worker has not initialized this conversation.</p>}
        <p>
          {r.brand} · {pretty(r.reason)} · {date(r.origin)} IST
        </p>
        {!d.publicDemo && <div className="actions">
          {r.conversation &&
            !done &&
            (!r.mine ? (
              <button
                disabled={busy || (!!r.assigned && d.role === "operator")}
                className="primary"
                onClick={() => {
                  if (
                    confirm(
                      "Take ownership? Any pending proposal will be withdrawn.",
                    )
                  )
                    void action("takeover");
                }}
              >
                Take ownership
              </button>
            ) : (
              <>
                {blocked ? (
                  r.state === "ACTION_UNCERTAIN" && (
                    <button
                      className="outline"
                      onClick={() => action("evidence")}
                    >
                      Request reconciliation
                    </button>
                  )
                ) : (
                  <>
                    <button
                      className="outline"
                      onClick={() => {
                        if (confirm("Return future replies to automation?"))
                          void action("release");
                      }}
                    >
                      Release
                    </button>
                    <button
                      className="outline"
                      onClick={() => {
                        if (
                          confirm(
                            "Close without marking the shipment resolved?",
                          )
                        )
                          void action("close");
                      }}
                    >
                      Close conversation
                    </button>
                  </>
                )}
              </>
            ))}
        </div>}
        <details open>
          <summary>Shipment & decision record</summary>
          {Object.entries({
            "Shipment status": pretty(r.status),
            Owner: r.assigned || r.owner,
            Language: r.language,
            "Detected intent": r.intent?.replace("interpreted_", ""),
            "Requested field": r.asked,
            Proposal: r.proposal,
            Confirmation: r.confirmation,
            Execution: r.execution,
            Resolution: session?.resolved ? session.official ? "Official sandbox resolution" : "Simulated resolution" : r.resolution,
            Review: r.issue,
            Serviceability: r.checks?.map(pretty).join(", "),
            Payment: r.payment_status,
            "Next step":
              r.execution === "UNCERTAIN"
                ? "Check evidence before another booking"
                : r.asked
                  ? "Waiting for " + pretty(r.asked)
                  : r.execution === "SUCCEEDED"
                    ? "Action accepted · check physical outcome separately"
                    : null,
          }).map(([label, v]) => (
            <div className="fact" key={label}>
              {label}
              <b>{v || "—"}</b>
            </div>
          ))}
        </details>
      </section>
      <section className="panel">
        <h2>Conversation</h2>
        {d.publicDemo ? <p>{session ? "Your sandbox conversation" : "Private messages are excluded from the public demo."}</p> : r.conversation && (r.mine || d.role !== "operator" || (d.sandbox && r.owner === "automation")) ? (
          <button
            className="outline"
            onClick={() => {
              if (
                r.transcriptVisible ||
                confirm(
                  "View private messages for delivery support? Access is logged.",
                )
              )
                update({ ...q, reveal: !r.transcriptVisible });
            }}
          >
            {r.transcriptVisible ? "Hide messages" : "Review messages"}
          </button>
        ) : (
          <p>
            Only the assigned operator or a supervisor can open private
            messages.
          </p>
        )}
        <div className="transcript" role="log">
          {r.messages.map((m) => (
            <article key={m.seq}>
              <b>{m.sender === "agent" ? "RescueFlow AI" : pretty(m.sender)}</b>{" "}
              · {date(m.at)}
              <p dir="auto">{m.text}</p>
            </article>
          ))}
        </div>
        {!session && (q.older > 0 || r.more) && (
          <div className="pages">
            <button
              disabled={!r.more}
              onClick={() => update({ ...q, older: q.older + 1 })}
            >
              Older
            </button>
            <button
              disabled={!q.older}
              onClick={() => update({ ...q, older: q.older - 1 })}
            >
              Newer
            </button>
          </div>
        )}
        {!d.publicDemo && r.mine && !done && !blocked && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await action("message", value)) write("");
            }}
          >
            <label>
              Operator message
              <textarea
                value={value}
                required
                maxLength={4000}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <button className="primary" disabled={busy || !value.trim()}>
              Send reply
            </button>
          </form>
        )}
      </section>
      <section className="panel">
        <h2>Shipment timeline · IST</h2>
        {session && <p>Your sandbox activity</p>}
        {!(session?.events ?? d.events).length && <p>No recorded events.</p>}
        <ol className="timeline">
          {session ? session.events.map((event, i) => (
            <li key={i}><b>{pretty(event.kind)}</b><small>{date(event.at)}</small></li>
          )) : d.events.map((e, i) => (
            <li key={i}>
              <b>{pretty(e.kind)}</b> {e.action}{" "}
              {e.new_state && " · " + pretty(e.new_state)}
              <small>
                {date(e.at)} · {e.source}
              </small>
            </li>
          ))}
        </ol>
        {!session && (d.moreEvents || q.events > 0) && (
          <div className="pages">
            <button
              disabled={!q.events}
              onClick={() => update({ ...q, events: q.events - 1 })}
            >
              Earlier
            </button>
            <button
              disabled={!d.moreEvents}
              onClick={() => update({ ...q, events: q.events + 1 })}
            >
              Later
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
