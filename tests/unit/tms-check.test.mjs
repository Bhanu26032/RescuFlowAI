import { expect, it, vi, afterEach } from "vitest";
import { check, classify } from "../../scripts/tms-check.mjs";
import { page, tenant } from "../../src/lib/tms/schemas";
import {
  mkdtempSync,
  readFileSync,
  unlinkSync,
  rmdirSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
vi.mock("server-only", () => ({}));
const docs = readFileSync("docs/reference/tms-api-official.md", "utf8");
const schemas = { page, tenant };
const dirs = [];
function options() {
  const dir = mkdtempSync(join(tmpdir(), "rf-diag-"));
  dirs.push(dir);
  return {
    dir,
    schemas,
    key: "",
    send: vi.fn(async () => new Response(docs)),
    log: vi.fn(),
  };
}
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    for (const name of ["sandbox.env", "tenant-attempt.json"]) {
      const f = join(dir, name);
      if (existsSync(f)) unlinkSync(f);
    }
    rmdirSync(dir);
  }
});
it("reads the official root without transmitting configured credentials or following redirects", async () => {
  const o = options();
  o.key = "test-only-key";
  await check([], o);
  expect(o.send.mock.calls).toEqual([
    [
      "https://d1koyi9gmfyw6w.cloudfront.net/",
      expect.objectContaining({ redirect: "manual" }),
    ],
  ]);
  expect(o.send.mock.calls[0][1].headers).toBeUndefined();
});
it("distinguishes DNS, connect, deadline, certificate and network failures without exposing raw errors", () => {
  for (const [code, category] of [
    ["ENOTFOUND", "DNS_FAILURE"],
    ["EAI_AGAIN", "DNS_FAILURE"],
    ["UND_ERR_CONNECT_TIMEOUT", "CONNECTION_TIMEOUT"],
    ["CERT_HAS_EXPIRED", "TLS_FAILURE"],
    ["ECONNRESET", "NETWORK_ERROR"],
  ]) {
    const result = classify(new Error("private", { cause: { code } }));
    expect(result).toContain(category);
    expect(result).not.toContain("private");
  }
  expect(classify(new DOMException("private", "TimeoutError"))).toContain(
    "REQUEST_TIMEOUT",
  );
});
it("preflights credentials and denies writes if the documentation is unexpected", async () => {
  const o = options();
  await expect(check(["--authenticated"], o)).rejects.toThrow(
    "MISSING_CREDENTIALS",
  );
  expect(o.send).not.toHaveBeenCalled();
  o.send.mockResolvedValueOnce(new Response("unrelated"));
  await expect(check(["--create-isolated-tenant"], o)).rejects.toThrow(
    "DOCUMENTATION_MISMATCH",
  );
  expect(o.send).toHaveBeenCalledTimes(1);
});
it("separates HTTP failures, malformed JSON and provisional schema mismatches", async () => {
  for (const [status, body, expected] of [
    [401, "private", "HTTP_ERROR 401"],
    [429, "private", "HTTP_ERROR 429"],
    [503, "private", "HTTP_ERROR 503"],
    [302, "private", "HTTP_ERROR 302"],
    [200, "private", "INVALID_JSON"],
    [200, "{}", "INVALID_SCHEMA"],
  ]) {
    const o = options();
    o.key = "test-only-key";
    o.send
      .mockResolvedValueOnce(new Response(docs))
      .mockResolvedValueOnce(new Response(body, { status }));
    await expect(check(["--authenticated"], o)).rejects.toThrow(expected);
    expect(o.send).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(o.log.mock.calls)).not.toContain(o.key);
  }
});
it("uses one read-only authenticated request with the existing page validator", async () => {
  const o = options();
  o.key = "test-only-key";
  o.send
    .mockResolvedValueOnce(new Response(docs))
    .mockResolvedValueOnce(Response.json({ items: [], next_page: null }));
  await check(["--authenticated"], o);
  const [url, init] = o.send.mock.calls[1];
  expect(url).toMatch(/per_page=1$/);
  expect(init.method ?? "GET").toBe("GET");
  expect(init.headers.Authorization).toBe("Bearer " + o.key);
  expect(JSON.stringify(o.log.mock.calls)).not.toContain(o.key);
});
it("keeps an exclusive guard across a lost tenant response and later launches", async () => {
  const o = options();
  o.send
    .mockResolvedValueOnce(new Response(docs))
    .mockRejectedValueOnce(new DOMException("private", "TimeoutError"));
  await expect(check(["--create-isolated-tenant"], o)).rejects.toThrow(
    /REQUEST_TIMEOUT.*Do not repeat/,
  );
  await expect(check(["--create-isolated-tenant"], o)).rejects.toThrow(
    "CREATION_BLOCKED",
  );
  expect(o.send).toHaveBeenCalledTimes(2);
  expect(o.send.mock.calls[1][1].method).toBe("POST");
  expect(existsSync(join(o.dir, "sandbox.env"))).toBe(false);
});
