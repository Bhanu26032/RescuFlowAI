"use client";
import { Evaluation } from "./evaluation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  LayoutGrid,
  Package,
  Inbox,
  ChartColumn,
  ClipboardCheck,
  Store,
  Activity,
  Menu,
  LogOut,
  Bell,
  RefreshCw,
  ListFilter,
  TriangleAlert,
} from "lucide-react";
import { Brand } from "../brand";
import { api, type Data, reasons, langs, pretty } from "./shared";
import { Summary, System } from "./summary";
import { Brands, List, RecordView, type Options } from "./records";
import "./ops.css";
const links = [
  ["overview", "Overview", LayoutGrid],
  ["shipments", "Shipments", Package],
  ["inbox", "Inbox", Inbox],
  ["priority", "Priority queue", TriangleAlert],
  ["analytics", "Analytics", ChartColumn],
  ["brands", "Brands", Store],
  ["system", "System health", Activity],
  ["evaluation", "Evaluation", ClipboardCheck],
] as const;
const blank = { older: 0, events: 0, reveal: false };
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
    [error, warn] = useState(""),
    [notice, say] = useState(""),
    [busy, work] = useState(false),
    [rev, reload] = useState(0),
    [filter, apply] = useState<Record<string, string>>({}),
    [page, go] = useState(1),
    [q, update] = useState<Options>({ ...blank, record: initial });
  const pending = useRef(false);
  const refresh = () => reload((x) => x + 1);
  const inbox = screen === "inbox",
    table = ["priority", "shipments", "inbox"].includes(screen),
    detail = data?.detail?.id === q.record && q.record;
  function select(record?: string) {
    history.replaceState(null, "", href(screen) + (record ? "/" + record : ""));
    update({ ...blank, record });
    say("");
    warn("");
  }
  useEffect(() => {
    let active = true,
      n = 0,
      fail = 0,
      timer: number,
      running = false;
    async function fetchView() {
      if (!active || running || document.hidden) return;
      clearTimeout(timer);
      if (n++ >= 360 || fail >= 5) {
        warn("Updates paused. Refresh to resume.");
        return;
      }
      running = true;
      try {
        const result = await api({
          command: "view",
          screen,
          filters: { ...filter, page },
          ...q,
        });
        if (active) {
          set(result);
          warn("");
          fail = 0;
        }
      } catch (e) {
        if (!active) return;
        if (e === 401) {
          set(undefined);
          location.replace("/login");
          return;
        }
        if (e === 400 || e === 403) {
          set(undefined);
          warn("Record or filters unavailable. Return to the list.");
          return;
        }
        fail++;
        warn("Updates interrupted. Retrying…");
      } finally {
        running = false;
      }
      if (active)
        timer = window.setTimeout(fetchView, Math.min(30000, 4000 * 2 ** fail));
    }
    const start = () => {
      if (document.hidden && q.reveal) {
        set(undefined);
        update({ ...q, reveal: false });
        return;
      }
      void fetchView();
    };
    const first = window.setTimeout(start, 0);
    document.addEventListener("visibilitychange", start);
    window.addEventListener("online", start);
    return () => {
      active = false;
      clearTimeout(first);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", start);
      window.removeEventListener("online", start);
    };
  }, [rev, q, page, screen, filter]);
  async function send(body: Record<string, unknown>) {
    if (pending.current) return false;
    pending.current = true;
    work(true);
    say("");
    try {
      await api(body);
      if (body.command === "logout") {
        set(undefined);
        location.replace("/login");
        return true;
      }
      if (["release", "close"].includes(String(body.command)))
        update({ ...q, reveal: false });
      say(body.command === "brand" ? "Policy saved" : "Request recorded");
      refresh();
      return true;
    } catch (e) {
      if (e === 401) location.replace("/login");
      say(
        e === 409
          ? "Conversation changed. Review the current state."
          : e === 400
            ? "Action unavailable. Check policy, ownership and message."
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
    language: langs,
    resolution: [
      "Verified",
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
        <small>WORKSPACE · {data?.workspace}</small>
        <nav>
          {links
            .filter(
              ([key]) => key !== "evaluation" || data?.role === "administrator",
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
        <div className="identity">
          {data?.login}
          <small>{data?.role}</small>
          <button onClick={() => send({ command: "logout" })}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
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
          <h1>{title}</h1>
          {data && (
            <strong>
              {data.simulation ? "Simulation" : "External status unverified"}
            </strong>
          )}
          <Link
            href="/ops/priority"
            aria-label="Escalated and uncertain conversations"
          >
            <Bell size={18} />
            {data?.priority}
          </Link>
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
          {!data && !error && <p role="status">Opening workspace…</p>}
          {data && (
            <>
              {!["brands", "system", "evaluation"].includes(screen) &&
                !q.record && (
                  <details
                    className="filters"
                    open={table && screen !== "priority"}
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
                      {table && screen !== "priority" && (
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
              {data.stats && (
                <Summary data={data} extended={screen === "analytics"} />
              )}
              {data.runs && <Evaluation runs={data.runs} />}
              {data.health && <System data={data} />}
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
