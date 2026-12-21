"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Headset,
  EllipsisVertical,
  SendHorizontal,
  Package,
  CalendarDays,
  MapPin,
  Undo2,
  Wallet,
  ShieldCheck,
  ChevronDown,
  Ban,
} from "lucide-react";
import { Brand, Mark } from "../brand";
import { Delivery } from "../delivery";
import { useChat, type View } from "./session";
import { Details, Panel, Review } from "./details";
import { names, translate } from "./labels";
import "./chat.css";

const states: Record<string, string> = {
  NEW: "Preparing assistance",
  AWAITING_REPLY: "Awaiting your reply",
  COLLECTING_DETAILS: "More details needed",
  AWAITING_CONFIRMATION: "Review before confirming",
  EXECUTING_ACTION: "Processing shipment change…",
  ACTION_UNCERTAIN:
    "Outcome unknown. Awaiting review. Please don’t repeat this request.",
  ESCALATED: "Human assistance requested",
  RESOLVED: "Change verified",
  CLOSED: "Conversation closed",
  OPTED_OUT: "Messages stopped",
};
const outcomes: Record<string, string> = {
  reattempt: "Delivery reattempt booked",
  address: "Address updated",
  "payment-mode": "Payment mode changed to prepaid. Payment is separate.",
  rto: "Return request accepted. Return delivery is still pending.",
};
const icons = {
  reattempt: CalendarDays,
  address: MapPin,
  rto: Undo2,
  "payment-mode": Wallet,
};
function History({ view: v, locale }: { view: View; locale: string }) {
  const log = useRef<HTMLDivElement>(null);
  const last = v.messages.at(-1)?.seq;
  useEffect(() => {
    const el = log.current!;
    el.scrollTop = el.scrollHeight;
  }, [last, v.state]);
  const day = (at: string) =>
    new Date(at).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  return (
    <div
      className="history"
      role="log"
      aria-label="Conversation"
      tabIndex={0}
      ref={log}
    >
      {v.messages.map(({ sender, text, at, seq }, i) => (
        <div key={seq}>
          {(!i || day(at) !== day(v.messages[i - 1].at)) && (
            <div className="stamp">{day(at)} · IST</div>
          )}
          <article className={sender}>
            <b>
              {sender === "agent"
                ? "RescueFlow AI"
                : sender === "customer"
                  ? "You"
                  : sender === "operator"
                    ? "Support team"
                    : "Delivery update"}
            </b>
            <p dir="auto">{text}</p>
            <time dateTime={at}>
              {new Date(at).toLocaleTimeString(locale, {
                hour: "numeric",
                minute: "2-digit",
                timeZone: "Asia/Kolkata",
              })}
            </time>
          </article>
        </div>
      ))}
    </div>
  );
}
export default function Chat() {
  const { view: v, busy, warning, locked, paused, resume, submit } = useChat();
  const [draft, write] = useState(""),
    [panel, open] = useState(""),
    [choice, choose] = useState<keyof typeof names>();
  if (!v)
    return (
      <main className="gate">
        <Brand />
        <h1>
          {locked ? "Private delivery chat" : warning || "Opening your chat…"}
        </h1>
        {locked && (
          <p>
            This link is missing, expired or already used. Open your latest
            private delivery link or request a new one from the sender.
          </p>
        )}
        {paused && <button onClick={resume}>Retry</button>}
        <Link className="outline" href="/">
          Back to home
        </Link>
      </main>
    );
  const lang = choice ?? v.language,
    t = translate(lang),
    locale = lang === "hinglish" ? "en-IN" : lang + "-IN";
  const terminal = ["OPTED_OUT", "CLOSED", "RESOLVED"].includes(v.state);
  const pending = ["ACTION_UNCERTAIN", "EXECUTING_ACTION"].includes(v.state);
  const status = v.outcome
    ? outcomes[v.outcome]
    : terminal || pending
      ? states[v.state]
      : v.operator
        ? "Support team connected"
        : states[v.state];
  const summary = (
    <>
      <h2>
        <Package size={20} /> {v.brand} {v.reference}
      </h2>
      <p>Unsuccessful delivery</p>
      <strong>{t(v.reason)}</strong>
      {v.outcome === "payment-mode" && <p>Prepaid</p>}
      <p>{status}</p>
    </>
  );
  const help = !terminal && !pending && !v.operator && v.state !== "ESCALATED";
  const quick = v.actions.filter(
    (k) =>
      v.actions.length === 1 ||
      k === "reattempt" ||
      (k === "address" && v.reason === "ADDRESS_ISSUE") ||
      (k === "rto" && v.reason === "CUSTOMER_REFUSED") ||
      k === "payment-mode",
  );
  const close = () => open("");
  async function send() {
    if (draft.trim() && (await submit("text", draft.trim()))) write("");
  }
  return (
    <main className="chat" lang={locale}>
      <div className="bar">
        <Brand />
        {v.simulation && <strong>Simulation</strong>}
        <select
          aria-label="Interface language"
          value={lang}
          onChange={(e) => choose(e.target.value as keyof typeof names)}
        >
          {v.languages.map((l) => (
            <option key={l} value={l}>
              {names[l]}
            </option>
          ))}
        </select>
      </div>
      <div className="shell">
        <aside>
          <Delivery />
          {summary}
        </aside>
        <section>
          <header>
            <Mark />
            <div>
              <h1>RescueFlow AI</h1>
              <small>{t("delivery")}</small>
            </div>
            {help && (
              <button
                disabled={!!busy}
                aria-label={t("help")}
                title={t("help")}
                onClick={() => submit("help")}
              >
                <Headset />
              </button>
            )}
            <button
              aria-label="Conversation options"
              onClick={() => open("options")}
            >
              <EllipsisVertical />
            </button>
          </header>
          <button className="compact" onClick={() => open("shipment")}>
            <Package size={16} />
            {v.reference} · {t(v.reason)}
            <ChevronDown size={16} />
          </button>
          <div
            className={"notice " + (pending ? "attention" : "")}
            role="status"
          >
            {busy || status}
          </div>
          <History view={v} locale={locale} />
          <div className="tray">
            {warning && <p role="alert">{warning}</p>}
            {paused && (
              <button onClick={resume}>Updates paused · Resume</button>
            )}
            {v.proposal ? (
              <div className="review">
                <Review proposal={v.proposal} t={t} />
                <button
                  disabled={!!busy}
                  className="primary"
                  onClick={() => submit("confirm")}
                >
                  {t("confirm")}
                </button>{" "}
                <button
                  className="outline"
                  disabled={!!busy}
                  onClick={async () => {
                    const k = v.proposal!.action.kind;
                    if (
                      (await submit("change")) &&
                      ["address", "reattempt"].includes(k)
                    )
                      open(k);
                  }}
                >
                  {t("change")}
                </button>
              </div>
            ) : (
              !!quick.length && (
                <div className="quick">
                  {quick.map((k) => {
                    const Icon = icons[k];
                    return (
                      <button
                        className="outline"
                        disabled={!!busy}
                        key={k}
                        onClick={() => open(k)}
                      >
                        <Icon size={17} />
                        {t(k)}
                      </button>
                    );
                  })}
                </div>
              )
            )}
            {!terminal && !pending && (
              <div className="composer">
                <textarea
                  rows={1}
                  placeholder={t("message")}
                  aria-label={t("message")}
                  maxLength={4000}
                  readOnly={!!busy}
                  value={draft}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                />
                <button
                  className="primary"
                  disabled={!!busy || !draft.trim()}
                  onClick={send}
                  aria-label={t("send")}
                >
                  <SendHorizontal />
                </button>
              </div>
            )}
            {draft.length > 3800 && <small>{draft.length}/4000</small>}
          </div>
        </section>
      </div>
      <footer>
        <ShieldCheck size={15} /> Private AI chat · Never share OTPs, PINs or
        card details
      </footer>
      {panel === "options" ? (
        <Panel title="Conversation options" close={close}>
          {help && (
            <button
              onClick={() => {
                close();
                void submit("help");
              }}
            >
              <Headset />
              {t("help")}
            </button>
          )}
          {v.state !== "OPTED_OUT" && (
            <button
              className="danger"
              onClick={() => {
                close();
                void submit("stop");
              }}
            >
              <Ban />
              {t("stop")}
            </button>
          )}
          <p>
            Only use this link on a trusted device. Close this tab when done.
          </p>
        </Panel>
      ) : panel === "shipment" ? (
        <Panel title={t("delivery")} close={close}>
          {summary}
        </Panel>
      ) : panel && quick.some((k) => k === panel) && !v.proposal ? (
        <Panel title={t(panel)} close={close}>
          <Details
            kind={panel}
            t={t}
            locale={locale}
            days={v.days}
            onSend={(text) => {
              close();
              void submit(
                "text",
                text,
                panel === "address" ? t("check") : undefined,
              );
            }}
          />
        </Panel>
      ) : null}
    </main>
  );
}
