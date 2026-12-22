export async function api(payload: object) {
  const r = await fetch("/api/ops", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-rescue-ops": "1" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw r.status;
  return r.json();
}
export type BrandPolicy = {
  name: string;
  languages: string[];
  actions: string[];
  tone: string;
  opening: string;
  active: boolean;
};
export type Row = {
  age: number;
  id: string;
  awb: string;
  brand: string;
  reason: string;
  origin: string;
  activity: string;
  language: string;
  assigned: string;
  owner: string;
  issue: string;
  priority: string;
  state: string;
  resolution: string;
  conversation: string;
  version: number;
  action: string;
  execution: string;
  terminal?: string;
  last_check?: string;
  proposal: string;
  confirmation: string;
  sender: string;
  mine: boolean;
  total: number;
};
export type Detail = Row & {
  intent: string;
  checks: string[];
  asked: string;
  messages: { at: string; text: string; seq: number; sender: string }[];
  more: boolean;
};
export type Series = {
  dimension: string;
  label: string;
  outreach: number;
  volume: number;
  contacted: number;
  responded: number;
  resolved: number;
  help: number;
  uncertain: number;
};
export type Stats = {
  reports: number;
  outreach: number;
  addresses: number;
  prepaid: number;
  scheduled: number;
  rto_started: number;
  pending: number;
  opted_out: number;
  takeovers: number;
  costs: {
    ai: number | null;
    messaging: number | null;
    hosting: number | null;
    other: number | null;
    total: number | null;
    perAction: number | null;
    perRescue: number | null;
  };
  shipments: number;
  contacted: number;
  responded: number;
  resolved: number;
  initiated: number;
  rescued: number;
  known: number;
  returned: number;
  completed: number;
  successful: number;
  help: number;
  uncertain: number;
  queue: number;
  median: number | null;
  cost: string | null;
  series: Series[];
};
export type Data = {
  runs?: import("./evaluation").Run[];
  role: string;
  login: string;
  workspace: string;
  simulation: boolean;
  priority: number;
  brands: BrandPolicy[];
  stats: Stats;
  rows: Row[];
  detail: Detail;
  events: {
    at: string;
    kind: string;
    source: string;
    action: string;
    new_state: string;
  }[];
  moreEvents: boolean;
  health: {
    worker: string;
    heartbeat: string;
    pending: number;
    failed: number;
    running: number;
    waiting: number;
    last_job: string;
    sync: string;
    uncertain: number;
    ai: string;
  };
};
export const pretty = (x: string) =>
  x
    ? x
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase())
    : "—";
export const date = (s: string) =>
  s
    ? new Date(s).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : "Unavailable";
export const ref = (s: string) =>
  s.length > 15 ? s.slice(0, 8) + "…" + s.slice(-5) : s;
export const langs = ["en", "hi", "hinglish", "ta"];
export const reasons = [
  "CUSTOMER_NOT_REACHABLE",
  "ADDRESS_ISSUE",
  "COD_NOT_READY",
  "FUTURE_DELIVERY_REQUESTED",
  "CUSTOMER_REFUSED",
];
