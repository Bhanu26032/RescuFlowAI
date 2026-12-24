"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Brand } from "../../brand";
import "../chat.css";

const scenarios = {
  reattempt: "Reschedule a missed delivery",
  address: "Correct a delivery address",
  prepaid: "Switch cash-on-delivery to prepaid",
  future: "Arrange delivery for a later day",
  return: "Request a return",
};

export default function JudgeChatEntry() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<string | undefined>(undefined);
  return <main className="gate">
    <Brand />
    <h1>Try the AI customer chat</h1>
    <p>Start a private sandbox conversation. Shipment changes use simulated TMS. Use example details only.</p>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (busy) return;
      const scenario = new FormData(event.currentTarget).get("scenario");
      request.current ??= crypto.randomUUID();
      setBusy(true);
      setError("");
      try {
        const response = await fetch("/api/judge-chat", {
          method: "POST", headers: { "content-type": "application/json", "x-rescue-chat": "1" },
          body: JSON.stringify({ request: request.current, scenario }),
        });
        if (!response.ok) throw Error();
        const { link } = await response.json();
        if (typeof link !== "string" || !/^\/chat#[\w-]{43}$/.test(link)) throw Error();
        window.location.assign(link);
      } catch {
        setError("The sandbox could not start. Try again in a moment.");
        setBusy(false);
      }
    }}>
      <label>Delivery scenario <select name="scenario" onChange={() => { request.current = undefined; }} disabled={busy}>
        {Object.entries(scenarios).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <button className="primary" type="submit" disabled={busy}>{busy ? "Opening chat…" : "Start customer chat"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <Link href="/ops">Back to Ops</Link>
  </main>;
}
