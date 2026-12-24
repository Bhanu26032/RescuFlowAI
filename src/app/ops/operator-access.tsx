"use client";
import { useState } from "react";
import { api } from "./shared";

export function OperatorAccess({ onSuccess }: { onSuccess: () => void }) {
  const [busy, set] = useState(false),
    [error, warn] = useState("");
  return (
    <section className="panel operatorAccess" aria-labelledby="operator-access">
      <h2 id="operator-access">Operator access</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const f = new FormData(e.currentTarget);
          set(true);
          warn("");
          try {
            await api({
              command: "login",
              login: f.get("login"),
              password: f.get("password"),
            });
            onSuccess();
          } catch (err) {
            warn(
              err === 429
                ? "Too many attempts. Wait a minute."
                : err === 401 || err === 400
                  ? "Check your login and password."
                  : "Workspace unavailable. Try again later.",
            );
            set(false);
          }
        }}
      >
        <label>
          Operator login
          <input
            name="login"
            autoComplete="username"
            required
            maxLength={64}
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={256}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
