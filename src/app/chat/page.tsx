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
import { useChat, type Command, type View } from "./session";
import { Details, Panel, Review } from "./details";
import { SandboxCase } from "./sandbox-case";
import { names, translate, type T } from "./labels";
import "./chat.css";

const outcomes: Record<string, string> = {
  reattempt: "outcomeReattempt",
  address: "outcomeAddress",
  "payment-mode": "outcomePrepaid",
  rto: "outcomeReturn",
};
const icons = {
  reattempt: CalendarDays,
  address: MapPin,
  rto: Undo2,
  deny: Undo2,
  "payment-mode": Wallet,
};
function History({ view: v, locale, t }: { view: View; locale: string; t: T }) {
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
      aria-label={t("conversation")}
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
                  ? t("you")
                  : sender === "operator"
                    ? t("supportTeam")
                    : t("deliveryUpdate")}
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
  const { view: v, busy, warning, locked, paused, resume, submit: sendTurn } = useChat();
  const [draft, write] = useState(""),
    [panel, open] = useState(""),
    [choice, choose] = useState<keyof typeof names>();
  if (!v)
    return (
      <main className="gate">
        <Brand />
        <h1>
          {locked ? "Private delivery chat" : warning ? translate("en")(warning) : "Opening your chat…"}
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
  const lang = choice && v.languages.includes(choice) ? choice : v.language,
    t = translate(lang),
    locale = lang === "hinglish" ? "en-IN" : lang + "-IN";
  const submit = (command: Command, text?: string, status?: string) =>
    sendTurn(command, text, status, choice === lang ? choice : undefined);
  const terminal = ["OPTED_OUT", "CLOSED", "RESOLVED"].includes(v.state);
  const pending = ["ACTION_UNCERTAIN", "EXECUTING_ACTION"].includes(v.state);
  const status = v.outcome
    ? v.outcome === "payment-mode" && v.awaitingPayment
      ? "outcomeAwaitingPayment"
      : outcomes[v.outcome] ?? v.state
    : terminal || pending
      ? v.state
      : v.operator
        ? "supportConnected"
        : v.review ?? v.state;
  const summary = (
    <>
      <h2>
        <Package size={20} /> {v.brand} {v.reference}
      </h2>
      <p>{t("unsuccessful")}</p>
      <strong>{t(v.reason)}</strong>
      {v.outcome === "payment-mode" && <p>{t("prepaidLabel")}</p>}
      <p>{t(status)}</p>
    </>
  );
  const help = v.canAskForHelp;
  const quick: (keyof typeof icons)[] = [...v.actions];
  if (v.actions.includes("rto")) quick.push("deny");
  const close = () => open("");
  async function send() {
    if (draft.trim() && (await submit("text", draft.trim()))) write("");
  }
  return (
    <main className="chat" lang={locale}>
      <div className="bar">
        <Brand />
        {v.simulation ? <strong>Simulation</strong> : v.officialTms && <strong>Official TMS sandbox</strong>}
        <select
          aria-label={t("interfaceLanguage")}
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
                onClick={() => submit("help", t("help"))}
              >
                <Headset />
              </button>
            )}
            <button
              aria-label={t("options")}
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
            {t(busy || status)}
          </div>
          <History view={v} locale={locale} t={t} />
          {v.sandboxCase && <SandboxCase view={v} refresh={resume} />}
          <div className="tray">
            {warning && <p role="alert">{t(warning)}</p>}
            {paused && (
              <button onClick={resume}>{t("resume")}</button>
            )}
            {v.proposal ? (
              <div className="review">
                <Review proposal={v.proposal} t={t} />
                <button
                  disabled={!!busy}
                  className="primary"
                  onClick={() => submit("confirm", t("confirmMessage"))}
                >
                  {t("confirm")}
                </button>{" "}
                <button
                  className="outline"
                  disabled={!!busy}
                  onClick={async () => {
                    const k = v.proposal!.action.kind;
                    if (
                      (await submit("change", t("change"))) &&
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
        <ShieldCheck size={15} /> {t("privacy")}
      </footer>
      {panel === "options" ? (
        <Panel title={t("options")} closeLabel={t("close")} close={close}>
          {help && (
            <button
              onClick={() => {
                close();
                void submit("help", t("help"));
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
                void submit("stop", t("stopMessage"));
              }}
            >
              <Ban />
              {t("stop")}
            </button>
          )}
          <p>{t("trustedDevice")}</p>
        </Panel>
      ) : panel === "shipment" ? (
        <Panel title={t("delivery")} closeLabel={t("close")} close={close}>
          {summary}
        </Panel>
      ) : panel && quick.some((k) => k === panel) && !v.proposal ? (
        <Panel title={t(panel)} closeLabel={t("close")} close={close}>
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
                panel === "address" ? "check" : undefined,
              );
            }}
          />
        </Panel>
      ) : null}
    </main>
  );
}
