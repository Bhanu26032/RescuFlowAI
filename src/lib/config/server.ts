import "server-only";
import { features, foundation } from "./schema";

export function getFoundation() {
  return foundation.safeParse(process.env);
}

export function getFeature<K extends keyof typeof features>(key: K) {
  const result = features[key].safeParse(process.env);
  if (!result.success) throw new Error("Invalid configuration for " + key);
  return result.data as (typeof features)[K]["_output"];
}
