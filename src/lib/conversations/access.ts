import "server-only";
import { lock, suppressed } from "./records";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { Store, transaction } from "../db/store";
import { checked, Fault } from "../tms/schemas";

const token = () => randomBytes(32).toString("base64url");
export const fingerprint = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function digest(value: string) {
  return fingerprint(checked(z.string().regex(/^[\w-]{43}$/), value));
}
function derive(password: string, salt: Buffer) {
  checked(z.string().min(12).max(256), password);
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (err, key) => (err ? reject(new Fault("storage")) : resolve(key)),
    ),
  );
}
const roles = z.enum(["operator", "supervisor", "administrator"]);
export type Actor = { id: string; role: z.infer<typeof roles> };
export type Access = { customer: string } | { session: string };
const login = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,64}$/);

export async function insertOperator(
  store: Store,
  name: string,
  password: string,
  role: Actor["role"],
) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return transaction(
    store.pool,
    async (db) =>
      (
        await db.query(
          "INSERT INTO rescue.operators(tenant_id,login,salt,password_hash,role) VALUES($1,$2,$3,$4,$5) RETURNING id",
          [
            store.tenant,
            checked(login, name),
            salt,
            hash,
            checked(roles, role),
          ],
        )
      ).rows[0].id as string,
  );
}

export class Accounts {
  constructor(readonly store: Store) {}
  // Called only by the loopback Next.js sandbox route. The reserved name
  // fails staff login validation, and this session never reaches the browser.
  async issueSandboxOperator() {
    const s = this.store;
    const raw = token();
    await transaction(s.pool, async (db) => {
      await db.query(
        `INSERT INTO rescue.operators(tenant_id,login,salt,password_hash,role)
         VALUES ($1,'@sandbox-operator',$2,$3,'operator')
         ON CONFLICT (tenant_id,login) DO NOTHING`,
        [s.tenant, randomBytes(16), randomBytes(64)],
      );
      const session = await db.query(
        `INSERT INTO rescue.operator_sessions(tenant_id,operator_id,digest,expires)
         SELECT tenant_id,id,$2,clock_timestamp()+interval '1 hour'
         FROM rescue.operators
         WHERE tenant_id=$1 AND login='@sandbox-operator' AND active AND role='operator'`,
        [s.tenant, digest(raw)],
      );
      if (!session.rowCount) throw new Fault("auth");
    });
    return raw;
  }
  async provision(
    name: string,
    password: string,
    role: Actor["role"] = "operator",
  ) {
    if (!["test", "development"].includes(process.env.NODE_ENV ?? ""))
      throw new Fault("invalid");
    return insertOperator(this.store, name, password, role);
  }
  async signIn(name: string, password: string) {
    const s = this.store;
    const user = await transaction(
      s.pool,
      async (db) =>
        (
          await db.query(
            "SELECT id,salt,password_hash FROM rescue.operators WHERE tenant_id=$1 AND login=$2 AND active",
            [s.tenant, checked(login, name)],
          )
        ).rows[0],
    );
    const hash = await derive(password, user?.salt ?? randomBytes(16));
    if (!user || !timingSafeEqual(hash, user.password_hash))
      throw new Fault("invalid");
    const raw = token();
    await transaction(s.pool, (db) =>
      db.query(
        "INSERT INTO rescue.operator_sessions(tenant_id,operator_id,digest,expires) VALUES($1,$2,$3,now()+interval '8 hours')",
        [s.tenant, user.id, digest(raw)],
      ),
    );
    return raw;
  }
  async operator(db: PoolClient, raw: string) {
    const actor = (
      await db.query<Actor>(
        `SELECT o.id,o.role FROM rescue.operator_sessions a JOIN rescue.operators o
 ON (a.tenant_id,a.operator_id)=(o.tenant_id,o.id) WHERE a.tenant_id=$1 AND a.digest=$2
 AND a.expires>clock_timestamp() AND a.revoked_at IS NULL AND o.active FOR SHARE`,
        [this.store.tenant, digest(raw)],
      )
    ).rows[0];
    if (!actor) throw new Fault("invalid");
    return actor;
  }
  // The hosted ingress must authenticate and bind this name before calling.
  // No account is created here, and the database decides role and active status.
  async issueProxyOperator(name: string) {
    const s = this.store;
    const raw = token();
    const result = await s.pool.query(
      `INSERT INTO rescue.operator_sessions(tenant_id,operator_id,digest,expires)
       SELECT tenant_id,id,$3,clock_timestamp()+interval '15 minutes'
       FROM rescue.operators WHERE tenant_id=$1 AND login=$2 AND active`,
      [s.tenant, checked(login, name), digest(raw)],
    );
    if (!result.rowCount) throw new Fault("auth");
    return raw;
  }
  async issueCustomer(id: string, ttl = 3600) {
    const raw = token();
    await transaction(this.store.pool, (db) =>
      db.query(
        `INSERT INTO rescue.customer_tokens(tenant_id,conversation_id,digest,expires)
 VALUES($1,$2,$3,clock_timestamp()+$4*interval '1 second')`,
        [
          this.store.tenant,
          checked(z.uuid(), id),
          digest(raw),
          checked(z.number().int().min(1).max(86400), ttl),
        ],
      ),
    );
    return raw;
  }
  // Rotate once under the row lock. A session cookie never serves as a new invitation.
  async exchange(raw: string) {
    const next = token(),
      s = this.store;
    return transaction(s.pool, async (db) => {
      const candidate = (
        await db.query(
          "SELECT conversation_id FROM rescue.customer_tokens WHERE tenant_id=$1 AND digest=$2 AND revoked_at IS NULL AND expires>clock_timestamp()",
          [s.tenant, digest(raw)],
        )
      ).rows[0];
      if (!candidate) throw new Fault("auth");
      const c = await lock(db, s, candidate.conversation_id);
      if (
        !c.open ||
        c.state === "OPTED_OUT" ||
        (await suppressed(db, s, c.shipment_id, c.contact))
      )
        throw new Fault("auth");
      const r = await db.query(
        `UPDATE rescue.customer_tokens SET revoked_at=clock_timestamp()
        WHERE tenant_id=$1 AND digest=$2 AND revoked_at IS NULL AND expires>clock_timestamp()
        RETURNING conversation_id,expires`,
        [s.tenant, digest(raw)],
      );
      if (!r.rowCount) throw new Fault("auth");
      const row = r.rows[0];
      await db.query(
        `INSERT INTO rescue.customer_tokens(tenant_id,conversation_id,digest,expires)
       VALUES ($1,$2,$3,least($4::timestamptz,clock_timestamp()+interval '1 hour'))`,
        [
          s.tenant,
          row.conversation_id,
          digest(this.sessionToken(next)),
          row.expires,
        ],
      );
      return next;
    });
  }
  sessionToken(raw: string) {
    return Buffer.from(this.store.digest("browser:" + raw), "hex").toString(
      "base64url",
    );
  }
  async scoped(raw: string) {
    const s = this.store;
    const r = await s.pool.query(
      "SELECT conversation_id FROM rescue.customer_tokens WHERE tenant_id=$1 AND digest=$2 AND revoked_at IS NULL AND expires>clock_timestamp()",
      [s.tenant, digest(raw)],
    );
    if (!r.rowCount) throw new Fault("auth");
    return r.rows[0].conversation_id as string;
  }
  async customer(db: PoolClient, id: string, raw: string) {
    if (
      !(
        await db.query(
          "SELECT 1 FROM rescue.customer_tokens WHERE tenant_id=$1 AND conversation_id=$2 AND digest=$3 AND revoked_at IS NULL AND expires>clock_timestamp() FOR SHARE",
          [this.store.tenant, id, digest(raw)],
        )
      ).rowCount
    )
      throw new Fault("invalid");
  }
  async revoke(access: Access) {
    const customer = "customer" in access;
    const table = customer ? "customer_tokens" : "operator_sessions";
    await transaction(this.store.pool, (db) =>
      db.query(
        "UPDATE rescue." +
          table +
          " SET revoked_at=now() WHERE tenant_id=$1 AND digest=$2",
        [
          this.store.tenant,
          digest(customer ? access.customer : access.session),
        ],
      ),
    );
  }
  async retainEvaluator(id: string, key: string) {
    const s = this.store;
    if (fingerprint(checked(z.string().min(1).max(4096), key)) !== s.tms.hash)
      throw new Fault("invalid");
    const handle = token();
    const ref = digest(handle);
    const context = "eval:" + checked(z.uuid(), id).toLowerCase() + ":" + ref;
    await transaction(s.pool, (db) =>
      db.query(
        `INSERT INTO rescue.evaluator_credentials(tenant_id,conversation_id,digest,ciphertext,expires)
 VALUES($1,$2,$3,$4,now()+interval '24 hours')`,
        [s.tenant, id, ref, s.protect(JSON.stringify(key), context)],
      ),
    );
    return handle;
  }
  async deleteEvaluator(id: string) {
    await transaction(this.store.pool, (db) =>
      db.query(
        "DELETE FROM rescue.evaluator_credentials WHERE tenant_id=$1 AND conversation_id=$2",
        [this.store.tenant, checked(z.uuid(), id)],
      ),
    );
  }
}
