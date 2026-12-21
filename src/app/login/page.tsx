"use client";
import { useState } from "react";
import { Brand } from "../brand";
import { ShieldCheck } from "lucide-react";
import { api } from "../ops/shared";
import "../ops/ops.css";
export default function Login() {
  const [busy, set] = useState(false),
    [error, warn] = useState("");
  return (
    <main className="deskLogin">
      <div>
        <Brand />
        <h1>Operations sign in</h1>
        <p>Access your delivery workspace.</p>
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
              location.replace("/ops");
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
        <small>
          <ShieldCheck size={18} /> Authorized staff only
        </small>
      </div>
    </main>
  );
}
