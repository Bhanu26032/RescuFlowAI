const {Client}=require('pg');
const {createHash,createHmac}=require('node:crypto');
const assert=require('node:assert/strict');
const {host,ca,credentials}=JSON.parse(process.env.RELEASE_SETTINGS);
const admin=JSON.parse(process.env.RDS_ADMIN_SECRET);
const settings={host,port:5432,database:'rf_judge',ssl:{ca,rejectUnauthorized:true},connectionTimeoutMillis:6000};
const db=new Client({...settings,user:admin.username,password:admin.password});
const writerPassword=createHmac('sha256',credentials.encryption).update('interactive:postgres-password:v1').digest('hex');
const tenantTables=['shipments','ndrs','shipment_events','action_ledger','opt_outs','sync_checkpoints','brands','operators',
  'operator_sessions','conversations','messages','conversation_events','confirmations','customer_tokens','evaluator_credentials',
  'scheduled_jobs','ai_usage','desk_audit','worker_heartbeats','judge_shipment_sessions'];
const uuid=/^[a-f0-9-]{36}$/i;
(async()=>{
  await db.connect();
  await db.query('BEGIN');
  try {
    const hash=createHash('sha256').update('rescueflow-judge-session-fixtures-v1').digest('hex');
    const {rows:[sandbox]}=await db.query(`INSERT INTO rescue.tenants(credential_hash) VALUES($1)
      ON CONFLICT(credential_hash) DO UPDATE SET credential_hash=excluded.credential_hash RETURNING id`,[hash]);
    assert.match(sandbox.id,uuid);assert.match(credentials.tenant,uuid);assert.notEqual(sandbox.id,credentials.tenant);
    await db.query(`CREATE TABLE IF NOT EXISTS rescue.judge_shipment_sessions(
      tenant_id uuid NOT NULL, conversation_id uuid NOT NULL, source_ndr uuid NOT NULL REFERENCES rescue.ndrs(id),
      source_awb text NOT NULL CHECK(source_awb ~ '^DLV[A-Z0-9]{6,24}$'),
      PRIMARY KEY (tenant_id,conversation_id),
      FOREIGN KEY (tenant_id,conversation_id) REFERENCES rescue.conversations(tenant_id,id));`);
    await db.query(`GRANT CONNECT ON DATABASE rf_judge TO rf_judge_chat;
      GRANT USAGE ON SCHEMA rescue TO rf_judge_chat;
      GRANT USAGE ON ALL SEQUENCES IN SCHEMA rescue TO rf_judge_chat;
      GRANT SELECT,INSERT,UPDATE ON rescue.evaluator_limits TO rf_judge_chat;`);
    for(const table of ['tenants',...tenantTables]){
      const column=table==='tenants'?'id':'tenant_id';
      await db.query(`ALTER TABLE rescue.${table} ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS judge_archive_read ON rescue.${table};
        DROP POLICY IF EXISTS judge_archive_worker ON rescue.${table};
        DROP POLICY IF EXISTS judge_session_scope ON rescue.${table};
        CREATE POLICY judge_archive_read ON rescue.${table} FOR SELECT TO rf_judge_reader USING (${column}='${credentials.tenant}');
        CREATE POLICY judge_archive_worker ON rescue.${table} TO rf_judge_worker USING (${column}='${credentials.tenant}') WITH CHECK (${column}='${credentials.tenant}');
        CREATE POLICY judge_session_scope ON rescue.${table} TO rf_judge_chat USING (${column}='${sandbox.id}') WITH CHECK (${column}='${sandbox.id}');
        GRANT SELECT,INSERT,UPDATE ON rescue.${table} TO rf_judge_chat;`);
    }
    await db.query('COMMIT');
  } catch(error){await db.query('ROLLBACK');throw error;}
  const publicWriter=new Client({...settings,user:'rf_judge_chat',password:writerPassword});
  try {
    await publicWriter.connect();
    assert.equal((await publicWriter.query('SELECT FROM rescue.ndrs WHERE tenant_id=$1',[credentials.tenant])).rowCount,0);
    assert.equal((await publicWriter.query("UPDATE rescue.ndrs SET status='closed' WHERE tenant_id=$1",[credentials.tenant])).rowCount,0);
    assert.equal((await publicWriter.query('SELECT FROM rescue.tenants')).rowCount,1);
  } finally {await publicWriter.end();}
  console.log('Shipment-linked sessions and tenant-level RDS write isolation verified.');
})().catch(e=>{console.error('Shipment scope preparation failed ('+(e.code??e.name)+')');process.exitCode=1}).finally(()=>db.end());
