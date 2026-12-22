import "server-only";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import {
  type Action,
  checked,
  Fault,
  id,
  ndr,
  page,
  pin,
  receipt,
  shipmentReceipt,
  sandbox,
  service,
  shipment,
  tenant,
  validate,
} from "./schemas";

import { tmsOrigin } from "../config/schema";
const base = tmsOrigin + "/v1";
export interface Budget {
  reserve(hash: string, feed?: boolean): Promise<number>;
  pause(hash: string, ms: number): Promise<void>;
}
export const clock = {
  now: () => Date.now(),
  random: () => Math.random(),
  sleep: (ms: number, signal: AbortSignal): Promise<void> =>
    delay(ms, undefined, { signal }),
};
export function retryAfter(value: string | null, now: number) {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Math.min(Number(value) * 1000, 8640000000000);
  if (!/GMT$/i.test(value)) return 0;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : 0;
}
type Hooks = (event: "attempt" | "transient" | "retry") => Promise<void>;
type Write = { body: unknown; key: string; hooks?: Hooks; check?: () => void };
export class Tms {
  readonly hash: string;
  #token: string;
  constructor(
    key: string,
    private budget: Budget,
    private transport: typeof fetch = fetch,
    readonly time = clock,
    private timeout = 8000,
  ) {
    this.#token = checked(z.string().regex(/^\S+$/), key);
    this.hash = createHash("sha256").update(key).digest("hex");
  }
  async #request<T>(
    path: string,
    schema: z.ZodType<T>,
    signal?: AbortSignal,
    write?: Write,
    bootstrap = false,
  ): Promise<T> {
    if (process.env.RF_RUNTIME === "validation") throw new Fault("invalid");
    const { now, sleep, random } = this.time;
    const deadline = now() + 30000;
    const limit = AbortSignal.timeout(30000);
    const stop = signal ? AbortSignal.any([signal, limit]) : limit;
    const guard = () => {
      if (signal?.aborted) throw new Fault("cancelled");
      if (stop.aborted || now() >= deadline) throw new Fault("deadline");
    };
    const wait = async (ms: number) => {
      if (now() + ms >= deadline) throw new Fault("deadline");
      try {
        await sleep(ms, stop);
      } catch {
        guard();
        throw new Fault("cancelled");
      }
    };
    const headers: Record<string, string> = { Accept: "application/json" };
    if (!bootstrap) headers.Authorization = "Bearer " + this.#token;
    if (write) {
      headers["Content-Type"] = "application/json";
      headers["Idempotency-Key"] = checked(z.uuid(), write.key);
    }
    const init = {
      method: write ? "POST" : "GET",
      headers,
      body: write ? JSON.stringify(write.body) : undefined,
    };
    const reserve = () =>
      path.startsWith("/ndr?status=")
        ? this.budget.reserve(this.hash, true)
        : this.budget.reserve(this.hash);
    for (let attempt = 0; ; attempt++) {
      guard();
      let ms = await reserve();
      while (ms > 0) {
        await wait(ms);
        guard();
        ms = await reserve();
      }
      guard();
      write?.check?.();
      await write?.hooks?.("attempt");
      guard();
      write?.check?.();
      const timer = AbortSignal.timeout(
        Math.max(1, Math.min(this.timeout, deadline - now())),
      );
      const combined = AbortSignal.any([timer, stop]);
      let failure: Fault;
      let pause = 0;
      try {
        const res = await this.transport(base + path, {
          ...init,
          signal: combined,
          redirect: "error",
          cache: "no-store",
        });
        if (res.status === 202) throw new Fault("response");
        if (res.ok) {
          const raw: unknown = await res.json();
          guard();
          const result = schema.safeParse(raw);
          if (!result.success) throw new Fault("response");
          return result.data;
        }
        const code = res.status;
        void res.body?.cancel().catch(() => {});
        if (code === 429) {
          pause = retryAfter(res.headers.get("Retry-After"), now()) || 1000;
          await this.budget.pause(this.hash, pause);
          failure = new Fault("throttled", code);
        } else if (code === 408 || (code >= 500 && code <= 599))
          failure = new Fault("transient", code);
        else
          throw new Fault(
            code === 401 || code === 403 ? "auth" : "rejected",
            code,
          );
      } catch (e) {
        guard();
        if (e instanceof Fault) throw e;
        if (e instanceof SyntaxError) throw new Fault("response");
        failure = new Fault(timer.aborted ? "timeout" : "network");
      }
      await write?.hooks?.("transient");
      if (attempt >= 3 || bootstrap) throw failure;
      await write?.hooks?.("retry");
      await wait(
        Math.max(pause, Math.floor(250 * 2 ** attempt * (1 + random()))),
      );
    }
  }
  static createTenant(
    budget: Budget,
    key: string,
    signal?: AbortSignal,
    transport = fetch,
  ) {
    return new Tms("bootstrap", budget, transport).#request(
      "/sandbox/tenants",
      tenant,
      signal,
      { key, body: { name: "rescueflow-ai" } },
      true,
    );
  }
  async *pages(
    status: "open" | "closed",
    size = 50,
    start = 1,
    signal?: AbortSignal,
  ) {
    checked(z.enum(["open", "closed"]), status);
    checked(z.number().int().min(1).max(50), size);
    let current = checked(z.number().int().min(1).max(10000), start);
    const seen = new Set<string>();
    for (;;) {
      const data = await this.#request(
        "/ndr?status=" + status + "&page=" + current + "&per_page=" + size,
        page,
        signal,
      );
      if (
        (data.page !== undefined && data.page !== current) ||
        (data.per_page !== undefined && data.per_page !== size) ||
        data.data.length > size ||
        (data.next_page !== null && data.next_page <= current)
      )
        throw new Fault("response");
      const items = data.data.filter((item) => {
        if (seen.has(item.ndr_id)) return false;
        seen.add(item.ndr_id);
        return true;
      });
      yield { items, next: data.next_page };
      if (data.next_page === null) return;
      current = data.next_page;
    }
  }
  async lookup(awb: string, signal?: AbortSignal, openOnly = false) {
    const data = await this.#request(
      "/ndr?awb=" +
        encodeURIComponent(checked(id, awb)) +
        (openOnly ? "&status=open" : ""),
      page,
      signal,
    );
    if (data.data.some((x) => x.awb !== awb) || data.next_page !== null)
      throw new Fault("response");
    return data.data;
  }
  async shipment(awb: string, signal?: AbortSignal) {
    const result = await this.#request(
      "/shipments/" + encodeURIComponent(checked(id, awb)),
      shipment,
      signal,
    );
    if (result.awb !== awb) throw new Fault("response");
    return result;
  }
  async serviceability(value: string, signal?: AbortSignal) {
    const result = await this.#request(
      "/pincodes/" + checked(pin, value),
      service,
      signal,
    );
    if (result.pincode !== value) throw new Fault("response");
    return { ...result, serviceable: result.valid && result.serviceable };
  }
  registerWebhook(key: string, signal?: AbortSignal) {
    const origin = checked(
      z.url({ protocol: /^https?$/ }),
      process.env.APP_BASE_URL,
    );
    const url = new URL("/api/tms/webhook", origin);
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Fault("invalid");
    return this.#request("/webhooks", receipt, signal, {
      key,
      body: { url: url.href },
    });
  }
  createSynthetic(
    input: z.infer<typeof sandbox>,
    key: string,
    signal?: AbortSignal,
  ) {
    return this.#request("/sandbox/ndr", ndr, signal, {
      key,
      body: checked(sandbox, input),
    });
  }
  // Internal transport boundary. Only the ledger executor supplies shipment writes.
  async dispatch(
    awb: string,
    action: Action,
    key: string,
    hooks: Hooks,
    signal?: AbortSignal,
  ) {
    const parsed = validate(action, this.time.now());
    const path =
      "/shipments/" + encodeURIComponent(checked(id, awb)) + "/" + parsed.kind;
    if (
      parsed.kind === "address" &&
      !(await this.serviceability(parsed.body.pincode, signal)).serviceable
    )
      throw new Fault("unserviceable");
    return this.#request(path, shipmentReceipt(awb, parsed), signal, {
      key,
      body: parsed.body,
      hooks,
      check: () => validate(parsed, this.time.now()),
    });
  }
}
