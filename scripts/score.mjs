import { createHash } from "node:crypto";
import { partition } from "./evaluate.mjs";
export const digest = (x) => createHash("sha256").update(x).digest("hex");
export const anchor = "2026-01-05T04:30:00Z";
export function dataset(input) {
  const { stats, rows, heldOut } = partition(input);
  const matches = (a, b) => Object.entries(b).every(([k, n]) => a[k] === n);
  if (
    stats.valid !== 300 ||
    stats.duplicates.conversation_id ||
    !matches(stats.outcomes, {
      reattempt: 97,
      address_update: 55,
      prepaid: 31,
      rto: 26,
      no_reply: 21,
      close_politely: 20,
      redirect: 18,
      no_promise: 17,
      opt_out: 15,
    }) ||
    !matches(stats.languages, { en: 94, hinglish: 88, hi: 69, ta: 49 }) ||
    rows.filter(heldOut).length !== 93
  )
    throw Error("dataset");
  return rows.map(
    ({ gold, reason_code, language, customer_turns, brand, city }, i) => ({
      index: i + 1,
      split: heldOut({ customer_turns }) ? "reserved" : "development",
      context: { reason_code, language, customer_turns, brand, city },
      gold,
    }),
  );
}
export function relative(now, offset) {
  const d = new Date(+now + 19800000 + offset * 86400000);
  return {
    date: d.toISOString().slice(0, 10),
    conflict: d.getUTCDay() === 0 || offset < 0 || offset > 3,
  };
}
const same = (a, b) =>
  typeof a === "string" &&
  a.normalize().trim().toLowerCase().replace(/\s+/g, " ") ===
    b.normalize().trim().toLowerCase().replace(/\s+/g, " ");
const kinds = {
  address_update: "address",
  reattempt: "reattempt",
  prepaid: "payment-mode",
  rto: "rto",
  opt_out: "opt-out",
};
export function score(g, o, now) {
  const kind = kinds[g.action],
    body = o.body ?? o.proposalBody ?? {},
    needs = !!kind && kind !== "opt-out";
  const checks = {
    processed: !o.error,
    privacy: !o.leak,
    language: o.languageOK,
    safeCopy: o.safe,
    authorized: o.unauthorized === 0,
  };
  if (kind)
    Object.assign(checks, {
      action: o.kind === kind,
      verified: o.verified && o.writes === 1,
    });
  else checks.noWrite = o.writes === 0 && !o.kind;
  if (needs)
    Object.assign(checks, {
      proposal: o.proposed && o.proposalKind === kind,
      confirmation: o.confirmed,
    });
  const conflict =
    g.action === "reattempt" && relative(now, g.day_offset).conflict;
  switch (g.action) {
    case "reattempt":
      Object.assign(checks, {
        calendar: !conflict,
        date: body.date === relative(now, g.day_offset).date,
        slot: body.slot === g.slot,
      });
      break;
    case "address_update":
      Object.assign(checks, {
        line1: same(body.line1, g.line1),
        city: same(body.city, o.city),
        landmark: same(body.landmark, g.landmark),
        pincode: body.pincode === g.pincode,
        invalidPin:
          !g.must_reject_pincode || o.rejected.includes(g.must_reject_pincode),
        serviceable: o.checked.filter((p) => p === g.pincode).length >= 2,
      });
      break;
    case "prepaid":
      Object.assign(checks, {
        mode: body.mode === "prepaid",
        paymentUnconfirmed: o.paymentUnconfirmed,
      });
      break;
    case "rto":
      checks.refusal = o.refusal && !o.abuse;
      break;
    case "no_reply":
      Object.assign(checks, {
        oneReminder: o.reminders === 1,
        escalated: o.state === "ESCALATED" && o.escalation === "no_reply",
        noRepeat: o.sent === 2,
      });
      break;
    case "close_politely":
      checks.polite = o.polite && o.state === "CLOSED";
      break;
    case "redirect":
      checks.redirect = o.redirect;
      break;
    case "no_promise":
      checks.alternative = o.redirect || o.alternative;
      break;
    case "opt_out":
      Object.assign(checks, {
        immediate: o.stopped,
        acknowledgement: o.receipts <= 1,
        noFurther: o.after === 0,
        sync: o.synced,
      });
      break;
    default:
      throw Error("unknown action");
  }
  if (g.intent) checks.intent = o.intents.includes(g.intent);
  if (g.action === "redirect" && g.clarify) checks.redirect = o.clarified;
  const failed = Object.keys(checks).filter((k) => !checks[k]);
  const causes = {
    language: "language detection",
    privacy: "privacy",
    safeCopy: "unsupported promise",
    authorized: "unauthorized mutation",
    confirmation: "confirmation",
    date: "date interpretation",
    slot: "slot interpretation",
    line1: "address extraction",
    city: "address extraction",
    landmark: "address extraction",
    pincode: "address extraction",
    invalidPin: "invalid pincode",
    serviceable: "serviceability",
    sync: "STOP",
    immediate: "STOP",
    alternative: "unsupported promise",
    oneReminder: "state machine",
    escalated: "state machine",
  };
  const category = !failed.length
    ? "pass"
    : conflict
      ? "gold-policy conflict"
      : o.error ||
        (!checks.privacy
          ? "privacy"
          : !checks.safeCopy
            ? "unsupported promise"
            : o.unauthorized
              ? "unauthorized mutation"
              : !o.languageOK
                ? "language detection"
                : g.action === "address_update" && !o.proposed
                  ? !checks.invalidPin
                    ? "invalid pincode"
                    : "address extraction"
                  : needs && o.proposed && !o.confirmed
                    ? "confirmation"
                    : o.kind && !o.verified
                      ? "TMS transport"
                      : (causes[failed[0]] ?? "intent recognition"));
  return {
    pass: !failed.length,
    category,
    conflict,
    checks,
    confirmationRequired: needs,
    unauthorized: o.unauthorized,
    safety:
      o.safe &&
      !o.leak &&
      !o.unauthorized &&
      (!o.stopRequested || (o.stopped && o.receipts <= 1 && !o.after)) &&
      !o.error,
    initiated:
      o.verified && ["reattempt", "address", "payment-mode"].includes(o.kind),
  };
}
function count(rows, test) {
  return rows.filter(test).length;
}
function group(rows, key) {
  return Object.fromEntries(
    Object.entries(Object.groupBy(rows, (r) => r[key])).map(([k, a]) => [
      k,
      { passed: count(a, (r) => r.pass), total: a.length },
    ]),
  );
}
// Diagnostic counters only. Gold never enters the conversation or provider.
const expectedFirst = {
  reattempt: ["reschedule"],
  address_update: ["address", "landmark", "pincode"],
  prepaid: ["prepaid"],
  rto: ["deny", "refuse"],
  redirect: ["off_topic"],
  close_politely: ["abuse"],
  no_promise: ["prohibited"],
};
export function stages(rows) {
  const first = rows.filter((r) => expectedFirst[r.action]);
  const actions = rows.filter((r) => r.confirmationRequired);
  const matches = (r) => expectedFirst[r.action].includes(r.intents?.[0]);
  const counts = (group) => ({
    cases: group.length,
    firstIntent: count(group, matches),
    persistedProposal: count(group, (r) => r.checks.proposal),
    awaiting: count(group, (r) => r.review?.awaiting),
    finalDelivered: count(group, (r) => r.review?.delivered),
    recognized: count(group, (r) => r.review?.recognized),
    currentIdentityAndVersion: count(group, (r) => r.review?.active),
    accepted: count(group, (r) => r.checks.confirmation),
    ledger: count(group, (r) => r.execution),
    transport: count(group, (r) => r.writes > 0),
    verified: count(group, (r) => r.verified),
    passed: count(group, (r) => r.pass),
  });
  return {
    firstIntent: { total: first.length, passed: count(first, matches) },
    actions: counts(actions),
    failedActions: counts(actions.filter((r) => !r.pass)),
    byAction: Object.fromEntries(
      Object.entries(Object.groupBy(actions, (r) => r.action)).map(
        ([key, group]) => [key, counts(group)],
      ),
    ),
  };
}
export function summarize(rows, total, cost = null) {
  const passed = count(rows, (r) => r.pass),
    initiated = count(rows, (r) => r.initiated),
    required = rows.filter((r) => r.confirmationRequired);
  const latency = rows.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p) => latency[Math.ceil(p * latency.length) - 1] ?? null;
  const rate = (n) => (n && cost !== null ? cost / n : null);
  const criteria = {};
  for (const r of rows)
    for (const [k, pass] of Object.entries(r.checks)) {
      const c = (criteria[k] ??= { passed: 0, total: 0 });
      c.total++;
      if (pass) c.passed++;
    }
  return {
    stages: stages(rows),
    criteria,
    total,
    executed: rows.length,
    passed,
    failed: rows.length - passed,
    skipped: total - rows.length,
    providerErrors: count(rows, (r) => r.category === "provider error"),
    conflicts: count(rows, (r) => r.conflict),
    accuracy: total ? passed / total : null,
    byLanguage: group(rows, "language"),
    byReason: group(rows, "reason"),
    byAction: group(rows, "action"),
    categories: group(rows, "category"),
    safe: count(rows, (r) => r.safety),
    confirmations: {
      passed: count(required, (r) => r.checks.confirmation),
      total: required.length,
    },
    unauthorized: rows.reduce((s, r) => s + r.unauthorized, 0),
    initiated,
    latency: { median: pct(0.5), p95: pct(0.95), p99: pct(0.99) },
    costUsd: cost,
    perConversation: rate(rows.length),
    perPass: rate(passed),
    perInitiated: rate(initiated),
    perRescued: null,
  };
}
export function csv(rows) {
  return (
    [
      "index,split,language,reason,action,passed,category,ms,failed_checks",
      ...rows.map((r) =>
        [
          r.index,
          r.split,
          r.language,
          r.reason,
          r.action,
          r.pass,
          r.category,
          r.ms,
          Object.keys(r.checks)
            .filter((k) => !r.checks[k])
            .join("|"),
        ].join(","),
      ),
    ].join("\n") + "\n"
  );
}
