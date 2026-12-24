export async function api(payload: object) {
  const r = await fetch("/api/ops", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-rescue-ops": "1" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (r.status === 503) {
    const detail = await r.json().catch(() => null);
    const messages: Record<string, string> = {
      service_configuration: "Check the service environment and restart the web app.",
      desk_proxy_configuration: "The hosted Ops access gateway is not configured.",
      database_url_missing: "DATABASE_URL is missing. Configure the local app and restart.",
      database_configuration: "DATABASE_URL must be a valid PostgreSQL URL. Correct it and restart.",
      tms_configuration: "Set the sandbox TMS origin and key, then restart.",
      security_configuration: "Set the server encryption and session secrets, then restart.",
      database_schema_incomplete: "Apply the database setup before loading shipments.",
      database_permissions: "The database role is missing required permissions.",
      database_credentials_rejected: "PostgreSQL rejected the database credentials.",
      database_unavailable: "PostgreSQL is unavailable. Check the server and refresh.",
    };
    const code = typeof detail?.error === "string" ? detail.error : "";
    throw new Error(
      Object.hasOwn(messages, code) ? messages[code] : "The operations service is unavailable.",
    );
  }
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
  status: "open" | "closed";
  origin: string;
  activity: string;
  outreach_at: string | null;
  language: string;
  assigned: string;
  owner: string;
  issue: string;
  priority: string;
  state: string;
  resolution: string;
  simulated_resolution?: boolean;
  official_resolution?: boolean;
  conversation: string;
  version: number;
  action: string;
  execution: string;
  payment_status: string | null;
  terminal?: string;
  last_check?: string;
  proposal: string;
  confirmation: string;
  sender: string;
  mine: boolean;
  total: number;
};
export type Detail = Row & {
  transcriptVisible: boolean;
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
  simulated_resolved?: number;
  official_resolved?: number;
  verified_resolved?: number;
  reports: number;
  outreach: number;
  outreach_attempted: number;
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
  silence_review: number;
  requested_help: number;
  other_review: number;
  uncertain: number;
  queue: number;
  average: number | null;
  outreach_average: number | null;
  outreach_resolution_samples: number;
  resolution_samples: number;
  median: number | null;
  cost: string | null;
  series: Series[];
};
export type Data = {
  health?: {
    worker: string;
    heartbeat: string | null;
    running: number;
    last_job: string | null;
    pending: number;
    waiting: number;
    failed: number;
    sync: string | null;
    ai: string;
    uncertain: number;
  };
  sandbox?: boolean;
  proxy?: boolean;
  publicDemo?: boolean;
  shipmentSession?: {
    source: string;
    official: boolean;
    reference: string;
    state: string;
    status: "open" | "closed";
    resolution: string;
    action: string | null;
    execution: string | null;
    owner: string;
    language: string;
    proposal: string | null;
    confirmation: string | null;
    issue: string | null;
    terminal: string | null;
    lastCheck: string | null;
    paymentStatus: string | null;
    outreach: number;
    contacted: number;
    resolved: number;
    events: { at: string; kind: string }[];
    messages: Detail["messages"];
  };
  hasRecordedChecks?: boolean;
  hasPilotCohort?: boolean;
  runs?: import("./evaluation").Run[];
  evaluationConfigured?: boolean;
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
