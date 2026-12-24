"use client";
import { Evaluation } from "./evaluation";
import { useEffect, useRef, useState } from "react";
import {
  LayoutGrid,
  Package,
  Inbox,
  ClipboardCheck,
  Store,
  Menu,
  LogOut,
  RefreshCw,
  ListFilter,
  Activity,
  ChartColumn,
} from "lucide-react";
import { Brand } from "../brand";
import { api, type Data, reasons, langs, pretty } from "./shared";
import { Summary, System } from "./summary";
import { Brands, List, RecordView, type Options } from "./records";
import { OperatorAccess } from "./operator-access";
import "./ops.css";
const links = [
  ["overview", "Overview", LayoutGrid],
  ["shipments", "Shipments", Package],
  ["inbox", "Inbox", Inbox],
  ["brands", "Brands", Store],
  ["analytics", "Analytics", ChartColumn],
  ["system", "System health", Activity],
  ["evaluation", "Evaluation", ClipboardCheck],
] as const;
const blank = { older: 0, events: 0 };
const href = (s: string) => (s === "overview" ? "/ops" : "/ops/" + s);
export function Console({
  screen,
  initial,
}: {
  screen: string;
  initial?: string;
}) {
  const [data, set] = useState<Data>(),
    [menu, toggle] = useState(false),
    [locked, setLocked] = useState(false),
    [error, warn] = useState(""),
    [notice, say] = useState(""),
    [busy, work] = useState(false),
    [rev, reload] = useState(0),
    [recordedChecks, selectCohort] = useState(false),
    [filter, apply] = useState<Record<string, string>>({}),
    [page, go] = useState(1),
    [q, update] = useState<Options>({ ...blank, record: initial });
  const pending = useRef(false);
  const inFlight = useRef<Promise<unknown> | undefined>(undefined);
  const refresh = () => reload((x) => x + 1);
  const inbox = screen === "inbox",
    table = ["shipments", "inbox"].includes(screen),
    detail = data?.detail?.id === q.record && q.record;
  function select(record?: string) {
    history.replaceState(null, "", href(screen) + (record ? "/" + record : ""));
    update({ ...blank, record });
    say("");
    warn("");
  }
  useEffect(() => {
    if (locked) return;
    let active = true,
      n = 0,
      fail = 0,
      timer: number,
      running = false,
      visibilityRevision = 0,
      stopped = false,
      publicView = false;
    async function fetchView() {
      clearTimeout(timer);
      if (!active || running || stopped || document.hidden) return;
      if (n++ >= 360 || fail >= 5) {
        warn("Updates paused. Refresh to resume.");
        return;
      }
      running = true;
      const startedVisibleAt = visibilityRevision;
      let request: Promise<unknown> | undefined;
      try {
        // Let the previous read finish before sending a replacement to the server.
        await inFlight.current?.catch(() => {});
        if (!active || document.hidden || startedVisibleAt !== visibilityRevision) return;
        const viewRequest = api({
          command: "view",
          screen,
          recordedChecks,
          filters: { ...filter, page },
          ...q,
        });
        request = viewRequest;
        inFlight.current = viewRequest;
        const result = await viewRequest;
        if (active && startedVisibleAt === visibilityRevision) {
          publicView = !!result.publicDemo;
          set(result);
          warn("");
          fail = 0;
        }
      } catch (e) {
        if (!active || startedVisibleAt !== visibilityRevision) return;
        if (e === 401) {
          stopped = true;
          set(undefined);
          warn("");
          setLocked(true);
          return;
        }
        if (e === 400 || e === 403) {
          stopped = true;
          set(undefined);
          warn(e === 403 ? "Workspace access denied." : "Record or filters unavailable. Return to the list.");
          return;
        }
        fail++;
        warn(e instanceof Error ? e.message : "Updates interrupted. Retrying…");
      } finally {
        running = false;
        if (request && inFlight.current === request) inFlight.current = undefined;
        if (active && !stopped && !document.hidden) {
          const idleInterval = publicView ? (q.record ? 8000 : 20000) : 4000;
          const interval = startedVisibleAt === visibilityRevision ? Math.min(30000, idleInterval * 2 ** fail) : 0;
          timer = window.setTimeout(fetchView, interval);
        }
      }
    }
    const start = () => {
      if (document.hidden) {
        visibilityRevision++;
        clearTimeout(timer);
        if (q.record) set(undefined);
        return;
      }
      void fetchView();
    };
    timer = window.setTimeout(start, 0);
    document.addEventListener("visibilitychange", start);
    window.addEventListener("focus", start);
    window.addEventListener("online", start);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("focus", start);
      window.removeEventListener("online", start);
    };
  }, [rev, q, page, screen, filter, locked, recordedChecks]);
  async function send(body: Record<string, unknown>) {
    if (pending.current) return false;
    pending.current = true;
    work(true);
    say("");
    try {
      await api(body);
      if (body.command === "logout") {
        set(undefined);
        warn("");
        update({ ...q, reveal: false });
        setLocked(true);
        return true;
      }
      if (["release", "close"].includes(String(body.command)))
        update({ ...q, reveal: false });
      say(body.command === "brand" ? "Policy saved" : "Request recorded");
      refresh();
      return true;
    } catch (e) {
      if (e === 401) {
        set(undefined);
        warn("");
        update({ ...q, reveal: false });
        setLocked(true);
        return false;
      }
      say(
        e === 409
          ? "Conversation changed. Review the current state."
          : e === 400
            ? "Action unavailable. Check policy, ownership and message."
            : e instanceof Error
              ? e.message
              : "Could not verify this request. Check the record.",
      );
      refresh();
      return false;
    } finally {
      pending.current = false;
      work(false);
    }
  }
  const title = links.find((l) => l[0] === screen)?.[1];
  const fields: Record<string, string[]> = {
    brand: data?.brands.map((b) => b.name) ?? [],
    reason: reasons,
    status: ["open", "closed"],
    language: langs,
    resolution: [
      "Verified",
      ...(data?.publicDemo ? ["Simulated"] : []),
      "Pending",
      "Uncertain",
      "Failed",
      "Closed",
      "Stopped",
    ],
    state: [
      "UNASSIGNED",
      "NEW",
      "AWAITING_REPLY",
      "AWAITING_CONFIRMATION",
      "COLLECTING_DETAILS",
      "EXECUTING_ACTION",
      "ACTION_UNCERTAIN",
      "ESCALATED",
      "RESOLVED",
      "CLOSED",
      "OPTED_OUT",
    ],
    owner: ["mine", "human", "automation"],
    priority: ["all", "Critical", "High", "Review"],
  };
  return (
    <div className="ops">
      <aside className={menu ? "opened" : ""}>
        <Brand />
        {data && <small>WORKSPACE · {data.workspace}</small>}
        <nav>
          {links
            .filter(
              ([key]) => key === "evaluation" ? data?.publicDemo || data?.sandbox || data?.role === "administrator"
                : key === "system" ? data?.publicDemo || data?.sandbox : key === "analytics" ? !!data : true,
            )
            .map(([key, label, Icon]) => (
              <a
                key={key}
                href={href(key)}
                aria-current={key === screen ? "page" : undefined}
              >
                <Icon size={19} />
                {label}
              </a>
            ))}
        </nav>
        {data && !locked && !data.sandbox && !data.publicDemo && (
          <div className="identity">
            {data.login}
            <small>{data.role}</small>
            {!data.proxy && (
              <button disabled={busy} onClick={() => send({ command: "logout" })}>
                <LogOut size={18} />
                Sign out
              </button>
            )}
          </div>
        )}
      </aside>
      <main>
        <header>
          <button
            aria-expanded={menu}
            aria-label="Navigation"
            className="hamburger"
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
          <h1>{screen === "overview" ? "Ops Console" : title}</h1>
          {data && !locked && (
            <strong>
              {data.publicDemo
                ? data.shipmentSession?.official ? "Pilot history · Official TMS sandbox session" : "Pilot history"
                : data.simulation ? "Simulation" : "Official TMS sandbox"}
            </strong>
          )}
          <button aria-label="Refresh" onClick={refresh}>
            <RefreshCw size={18} />
          </button>
        </header>
        <div className="work">
          {error && (
            <p role="alert">
              {error} <a href={href(screen)}>Reset view</a>
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {locked && (
            <OperatorAccess
              onSuccess={() => {
                set(undefined);
                update({ ...q, reveal: false });
                setLocked(false);
              }}
            />
          )}
          {!data && !error && !locked && <p role="status">Opening workspace…</p>}
          {data && !locked && (
            <>
              {!["brands", "evaluation", "system"].includes(screen) &&
                !q.record && (
                  <details
                    className="filters"
                    open={table}
                  >
                    <summary>
                      <ListFilter size={17} />{" "}
                      {Object.keys(filter).length
                        ? Object.keys(filter).length + " filters"
                        : "All records"}{" "}
                      · Filter by date or shipment
                    </summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        apply(
                          Object.fromEntries(
                            Array.from(new FormData(e.currentTarget))
                              .filter(([, v]) => v)
                              .map(([k, v]) => [k, String(v)]),
                          ),
                        );
                        go(1);
                      }}
                    >
                      {table && (
                        <label>
                          Shipment reference
                          <input
                            name="awb"
                            placeholder="Exact AWB"
                            defaultValue={filter.awb}
                            maxLength={128}
                          />
                        </label>
                      )}
                      {data.hasRecordedChecks && (
                        <label>
                          Cohort
                          <select
                            value={recordedChecks ? "checks" : "operations"}
                            onChange={(e) => {
                              selectCohort(e.currentTarget.value === "checks");
                              go(1);
                            }}
                          >
                            <option value="operations">{data.hasPilotCohort && !table ? "Original pilot cohort" : "Operational records"}</option>
                            <option value="checks">Recorded sandbox checks</option>
                          </select>
                        </label>
                      )}
                      {["from", "to"].map((k) => (
                        <label key={k}>
                          {pretty(k)} · IST
                          <input
                            type="date"
                            name={k}
                            defaultValue={filter[k]}
                          />
                        </label>
                      ))}
                      {Object.entries(fields).map(([key, list]) => (
                        <label key={key}>
                          {pretty(key)}
                          <select
                            name={key}
                            aria-label={pretty(key)}
                            defaultValue={filter[key]}
                          >
                            <option value="">Any</option>
                            {list.map((x) => (
                              <option key={x} value={x}>
                                {key === "brand" ? x : pretty(x)}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                      {table && (
                        <label>
                          Sort
                          <select name="order" defaultValue={filter.order}>
                            <option value="">Latest</option>
                            <option>Oldest</option>
                            <option>Priority</option>
                            <option>Reference</option>
                          </select>
                        </label>
                      )}
                      <button className="primary">Apply filters</button>
                      <a href={href(screen)}>Clear filters</a>
                    </form>
                  </details>
                )}
              {data.stats && <Summary data={data} extended={screen === "analytics"} recordedChecks={recordedChecks} />}
              {data.stats && data.shipmentSession && (
                <section className="panel">
                  <h2>Your sandbox activity</h2>
                  <p>{data.shipmentSession.reference}</p>
                  <p>Outreach {data.shipmentSession.outreach} · Contacted {data.shipmentSession.contacted} · Resolved {data.shipmentSession.resolved}</p>
                </section>
              )}
              {data.health && <System health={data.health} />}
              {data.runs && <Evaluation runs={data.runs} configured={!!data.evaluationConfigured} />}
              {screen === "brands" && <Brands data={data} send={send} />}
              {table && (
                <>
                  {q.record && (
                    <button className="back" onClick={() => select()}>
                      ← Back to {title}
                    </button>
                  )}
                  <div className={inbox && q.record ? "split" : ""}>
                    {(!q.record || inbox) && (
                      <List
                        data={data}
                        page={page}
                        setPage={go}
                        select={select}
                        inbox={inbox}
                      />
                    )}
                    {detail && (
                      <RecordView
                        key={detail}
                        data={data}
                        options={q}
                        update={update}
                        send={send}
                        busy={busy}
                      />
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
