import { useEffectEvent, useEffect, useRef, useState } from "react";
import type { View } from "../../lib/customer/http";
export type { View };
export type Command = "text" | "stop" | "help" | "confirm" | "change";
export function useChat() {
  const [view, set] = useState<View>(),
    [busy, working] = useState(""),
    [warning, warn] = useState(""),
    [locked, lock] = useState(false),
    [paused, pause] = useState(false);
  const invited = useRef(""),
    latest = useRef<View | undefined>(undefined),
    sending = useRef(false),
    ended = useRef(false),
    reset = useRef(() => {});
  function expire() {
    ended.current = true;
    latest.current = undefined;
    set(undefined);
    lock(true);
  }
  async function sync(payload?: object): Promise<boolean> {
    const scope = latest.current?.thread ?? invited.current;
    const res = await fetch(
      "/api/customer?after=" + (latest.current?.messages.at(-1)?.seq ?? 0),
      {
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
        headers: {
          "x-rescue-chat": "1",
          "Content-Type": "application/json",
          ...(scope ? { "x-chat-scope": scope } : {}),
        },
        ...(payload ? { method: "POST", body: JSON.stringify(payload) } : {}),
      },
    );
    if (ended.current) return false;
    if ([401, 403].includes(res.status)) {
      expire();
      return false;
    }
    if (!res.ok) throw res.status;
    if (payload && "invite" in payload) {
      invited.current = (await res.json()).thread;
      return true;
    }
    const snap: View = await res.json();
    const prev = latest.current;
    if (ended.current || (prev && prev.version > snap.version)) return false;
    if (
      (scope && scope !== snap.thread) ||
      (prev && prev.thread !== snap.thread)
    ) {
      expire();
      return false;
    }
    const messages = [
      ...(prev?.messages ?? []),
      ...snap.messages.filter((m) => m.seq > (prev?.messages.at(-1)?.seq ?? 0)),
    ];
    latest.current = { ...snap, messages };
    set(latest.current);
    if (snap.more) return await sync();
    return true;
  }

  const refresh = useEffectEvent(sync);
  useEffect(() => {
    let timer: number,
      active = true,
      count = 0,
      errors = 0,
      running = false;
    async function poll() {
      if (!active || ended.current || running) return;
      if (document.hidden) {
        return;
      }
      if (++count > 600 || errors >= 5) {
        pause(true);
        warn("Updates paused. Check your connection.");
        return;
      }
      running = true;
      try {
        if (!latest.current && location.hash) {
          const invite = location.hash.slice(1);
          history.replaceState(null, "", "/chat");
          if (!/^[\w-]{43}$/.test(invite)) {
            expire();
            return;
          }
          try {
            if (!(await refresh({ invite }))) return;
          } catch {
            warn(
              "Link unavailable. Please reopen your private link or request a new one.",
            );
            return;
          }
        }
        await refresh();
        errors = 0;
        warn((w) => (w.startsWith("Connection") ? "" : w));
      } catch {
        errors++;
        warn("Connection interrupted. Reconnecting…");
      } finally {
        running = false;
      }
      if (active && !ended.current)
        timer = window.setTimeout(poll, Math.min(30000, 2500 * 2 ** errors));
    }
    reset.current = () => {
      clearTimeout(timer);
      count = errors = 0;
      pause(false);
      warn((w) => (w.startsWith("Updates paused") ? "" : w));
      void poll();
    };
    function visible() {
      if (!document.hidden && !ended.current) {
        clearTimeout(timer);
        void poll();
      }
    }
    function newLink() {
      if (location.hash) location.reload();
    }
    window.addEventListener("hashchange", newLink);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    timer = window.setTimeout(poll, 0);
    const expiry = window.setTimeout(expire, 3600000);
    return () => {
      active = false;
      window.removeEventListener("hashchange", newLink);
      clearTimeout(expiry);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", visible);
    };
  }, []);
  async function submit(command: Command, text?: string, status = "Sending…") {
    if (!view || ended.current || (sending.current && command !== "stop"))
      return false;
    sending.current = true;
    working(status);
    warn("");
    const timer = setTimeout(
      () =>
        working(
          status !== "Sending…"
            ? status
            : command === "confirm"
              ? "Processing shipment change…"
              : command === "text"
                ? "Waiting for assistant…"
                : status,
        ),
      1100,
    );
    try {
      return await sync({
        command,
        text,
        request: crypto.randomUUID(),
        thread: view.thread,
        version: view.version,
        proposal: view.proposal?.proof ?? null,
      });
    } catch (e) {
      warn(
        e === 409
          ? "Conversation updated. Review the latest details."
          : e === 429
            ? "Please wait a minute before trying again."
            : e === 400
              ? "Check the message and try again."
              : "Couldn’t verify your request. Check the chat before sending again.",
      );
      reset.current();
      return false;
    } finally {
      clearTimeout(timer);
      sending.current = false;
      working("");
    }
  }
  return {
    view,
    busy,
    warning,
    locked,
    paused,
    resume: () => reset.current(),
    submit,
  };
}
