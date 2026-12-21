import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/health/route";
vi.mock("server-only", () => ({}));
afterEach(() => { vi.unstubAllEnvs(); });
it.each([["false",200,"ok"],["invalid",503,"unavailable"]] as const)("health with flag %s", async (flag,status,application) => {
  vi.stubEnv("ENABLE_EVAL_API",flag);
  const response = GET();
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ application });
});
