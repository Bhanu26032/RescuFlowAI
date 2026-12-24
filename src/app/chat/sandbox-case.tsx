import Link from "next/link";
import { useState } from "react";
import type { View } from "./session";

export function SandboxCase({ view, refresh }: { view: View; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  if (!view.sandboxCase) return null;
  const label = (value: string) => value.toLowerCase().replaceAll("_", " ");
  const action = async (command: string, text?: string) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/judge-chat", { method: "POST", headers: {
        "content-type": "application/json", "x-rescue-chat": "1", "x-judge-mode": "handoff",
      }, body: JSON.stringify({ command, text, request: crypto.randomUUID(), thread: view.thread, version: view.version }) });
      if (!response.ok) throw Error();
      if (command === "message") setDraft("");
      refresh();
    } catch { setError("The case changed. Refresh and try again."); }
    finally { setBusy(false); }
  };
  return <details className="tray">
    <summary>My sandbox case</summary>
    <p>{view.sandboxCase.reference} · {label(view.state)}</p>
    <ol aria-label="Sandbox case timeline">
      {view.sandboxCase.events.map((event, index) => <li key={index}>{label(event.kind)}</li>)}
    </ol>
    {view.state === "ESCALATED" && !view.operator && <button disabled={busy} onClick={() => action("takeover")}>Take over as demo operator</button>}
    {view.operator && <>
      <form onSubmit={(event) => { event.preventDefault(); void action("message", draft.trim()); }}>
        <label>Demo operator reply <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={4000} /></label>
        <button disabled={busy || !draft.trim()}>Send operator reply</button>
      </form>
      <button disabled={busy} onClick={() => action("release")}>Return to automation</button>
    </>}
    {error && <p role="alert">{error}</p>}
    <Link href="/chat/demo">Start another sandbox case</Link>
  </details>;
}
