import { randomInt, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { dataset, digest } from "./score.mjs";

const pilotHash = "3840b37a3be173c8dad6357abd8bf5779dc3c582cdc2d758ef17c8c43bb7f450";
const samplesHash = "1680220df6d1a07415b27e99210f1864b486cbdde5d7f74f1b73819d89527a5e";
const sourceRow = z.object({
  ndr_id: z.string().regex(/^[\w-]{1,128}$/),
  awb: z.string().regex(/^[\w-]{1,128}$/),
  brand: z.string().min(1).max(100),
  reason_code: z.enum([
    "ADDRESS_ISSUE", "CUSTOMER_NOT_REACHABLE", "FUTURE_DELIVERY_REQUESTED",
    "CUSTOMER_REFUSED", "COD_NOT_READY",
  ]),
  customer: z.object({
    preferred_language: z.enum(["en", "hi", "hinglish", "ta"]).nullish(),
  }),
});

function source(file, sha256) {
  const bytes = readFileSync(new URL(`../pilot/${file}`, import.meta.url));
  if (digest(bytes) !== sha256) throw Error("official dataset digest mismatch");
  return bytes.toString("utf8");
}

function prepare() {
  const samples = dataset(source("sample_conversations.jsonl", samplesHash));
  const pilot = source("ndr_events.jsonl", pilotHash).trim().split(/\r?\n/)
    .map((line) => sourceRow.parse(JSON.parse(line)));
  if (pilot.length !== 2000 || new Set(pilot.map((row) => row.ndr_id)).size !== pilot.length ||
    new Set(pilot.map((row) => row.awb)).size !== pilot.length)
    throw Error("pilot identity counts differ");

  // Shuffle before assigning labels so they cannot be joined to source line numbers.
  for (let index = pilot.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [pilot[index], pilot[other]] = [pilot[other], pilot[index]];
  }
  const records = pilot.map((row, index) => ({
    event: randomUUID(),
    shipment: `pilot-${String(index + 1).padStart(4, "0")}`,
    brand: row.brand,
    reason: row.reason_code,
    language: row.customer.preferred_language ?? null,
  }));
  return { records, sampleCount: samples.length };
}

try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--write"))
    throw Error("expected --write or no arguments");
  const { records, sampleCount } = prepare();
  if (args[0] === "--write") {
    const directory = new URL("../private/production-snapshot/", import.meta.url);
    mkdirSync(directory, { recursive: true });
    writeFileSync(new URL("judge-pilot.json", directory), JSON.stringify(records) + "\n", {
      flag: "wx", mode: 0o600,
    });
    console.info(`Prepared ${fileURLToPath(new URL("judge-pilot.json", directory))}`);
  }
  console.info(`Verified ${records.length} pilot NDRs, ${records.length} distinct shipments, and ${sampleCount} evaluation samples.`);
} catch {
  console.error("Judge pilot preparation failed. Check the pinned source files, arguments, and whether the private export already exists.");
  process.exitCode = 1;
}
