/** Local Worker/D1 capability probe for #855.
 * Synthetic independent tables only; never use shared or remote D1.
 * This is not a migration or a Coach money writer.
 */
import {expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import type {Database} from '../src/database.ts';
import {applyD1Migrations} from 'cloudflare:test';
import {economicAssert,postEconomicOperation,reserveEconomicFunds,reconcileEconomy,type LedgerIntent} from '../src/economic-ledger.ts';

it('requires the exact deferred journal receipt pair at D1 batch commit',async()=>{
 const db=(env as any).DB as Database;
 // Independent names intentionally do not overlap production schema.
 const q=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args);
 await db.batch([
  q('CREATE TABLE coach_probe_journal(id TEXT PRIMARY KEY NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),source_id TEXT NOT NULL UNIQUE)'),
  q('CREATE TABLE coach_probe_receipts(id TEXT PRIMARY KEY NOT NULL,transaction_id TEXT NOT NULL UNIQUE REFERENCES coach_probe_journal(id),UNIQUE(id,transaction_id))'),
  q('CREATE TABLE coach_probe_obligations(transaction_id TEXT PRIMARY KEY NOT NULL REFERENCES coach_probe_journal(id),receipt_id TEXT NOT NULL UNIQUE,FOREIGN KEY(receipt_id,transaction_id) REFERENCES coach_probe_receipts(id,transaction_id) DEFERRABLE INITIALLY DEFERRED)'),
  q('CREATE TABLE coach_probe_effects(id TEXT PRIMARY KEY NOT NULL)'),
  q(`CREATE TRIGGER coach_probe_obligation AFTER INSERT ON coach_probe_journal
     BEGIN INSERT INTO coach_probe_obligations VALUES(NEW.id,NEW.source_id); END`),
  q(`CREATE TRIGGER coach_probe_obligation_no_delete BEFORE DELETE ON coach_probe_obligations
     BEGIN SELECT RAISE(ABORT,'immutable obligation'); END`),
  q(`CREATE TRIGGER coach_probe_obligation_no_update BEFORE UPDATE ON coach_probe_obligations
     BEGIN SELECT RAISE(ABORT,'immutable obligation'); END`)
 ]);
 const post=(id:string,receipt:string)=>q('INSERT INTO coach_probe_journal VALUES(?,1,?)',id,receipt);
 const receive=(receipt:string,id:string)=>q('INSERT INTO coach_probe_receipts VALUES(?,?)',receipt,id);
 const effect=(id:string)=>q('INSERT INTO coach_probe_effects VALUES(?)',id);
 const snapshot=async()=>Promise.all(['journal','receipts','obligations','effects'].map(async name=>
  (await q('SELECT * FROM coach_probe_'+name+' ORDER BY 1').all()).results));
 const empty=await snapshot();
 // Trigger-generated obligations must be enforced at the batch boundary,
 // including on standalone statements, with no partially committed effects.
 await expect(db.batch([effect('missing'),post('t1','r1')])).rejects.toThrow();
 expect(await snapshot()).toEqual(empty);
 await expect(post('t1','r1').run()).rejects.toThrow();
 expect(await snapshot()).toEqual(empty);
 await expect(db.batch([effect('wrong'),post('t1','r1'),receive('r2','t1')])).rejects.toThrow();
 expect(await snapshot()).toEqual(empty);
 await db.batch([effect('complete'),post('t1','r1'),receive('r1','t1')]);
 const committed=await snapshot();
 expect(committed).toEqual([
  [{id:'t1',amount:1,source_id:'r1'}],
  [{id:'r1',transaction_id:'t1'}],
  [{transaction_id:'t1',receipt_id:'r1'}],
  [{id:'complete'}]
 ]);
 // A receipt for an already committed journal cannot satisfy a new pair.
 await expect(db.batch([effect('reuse'),post('t2','r2')])).rejects.toThrow();
 expect(await snapshot()).toEqual(committed);
 await expect(db.batch([effect('late-failure'),post('t2','r2'),receive('r2','t2'),
  q('INSERT INTO coach_probe_effects VALUES(?)','complete')])).rejects.toThrow();
 expect(await snapshot()).toEqual(committed);
 await expect(q('DELETE FROM coach_probe_obligations').run()).rejects.toThrow();
 await expect(q("UPDATE coach_probe_obligations SET receipt_id='fake'").run()).rejects.toThrow();
 expect(await snapshot()).toEqual(committed);
});

it('replays the exact CHECK-only graph fixture in one isolated D1 batch',async()=>{
 const binding=env as any,db=binding.DB as Database;
 await applyD1Migrations(db,binding.TEST_MIGRATIONS);
 const statements=binding.COACH_GRAPH_PROBE_SQL as string[];
 expect(statements).toHaveLength(167);
 expect(statements[0].trim()).toBe('PRAGMA defer_foreign_keys=ON;');
 const q=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args);
 const now=1000,version='coach-graph-d1-fixture';
 const guards={access:[economicAssert(db,'SELECT 1')]};
 for(const [id,kind,owner] of [['issuance','ISSUANCE_CONTROL','platform'],['reserve','PLATFORM_RESERVE','platform'],
  ['club:IT-1','CLUB_TREASURY','IT-1'],['club:IT-2','CLUB_TREASURY','IT-2']])
  await q('INSERT INTO economic_accounts VALUES(?,?,?,?)',id,kind,owner,now).run();
 await q('INSERT INTO economic_policy_versions VALUES(?,?,?,?,?,?,?)',version,now,'fixture',100,200,JSON.stringify({'IT-1':20}),'{}').run();
 await q('INSERT INTO economic_control VALUES(1,?,1)',version).run();
 const post=(key:string,purpose:LedgerIntent['purpose'],from:string,to:string,amountCc:number,extra:Partial<LedgerIntent>={})=>
  postEconomicOperation(db,{businessKey:key,requestKey:key,purpose,actorKind:'system',actorId:'fixture',
   configVersion:version,sourceId:key,lines:[{accountId:from,amountCc:-amountCc},{accountId:to,amountCc}],...extra},guards,now);
 await post('genesis','GENESIS_RESERVE','issuance','reserve',100);
 await post('opening','CLUB_OPENING','reserve','club:IT-1',20,{sourceId:'IT-1'});
 const old=await post('capital','CAPITAL_PURCHASE','reserve','club:IT-1',1);
 await post('reverse','REVERSAL','club:IT-1','reserve',1,{reversalOf:old.id});
 await reserveEconomicFunds(db,{id:'hold',accountId:'club:IT-1',purpose:'COMMITMENT',sourceId:'fixture',
  configVersion:version,amountCc:5,actorId:'fixture'},guards,now);
 const held=await post('held','SPORTING_TRANSFER','club:IT-1','club:IT-2',1,{holdId:'hold'});
 expect((await q('SELECT transaction_id,amount_cc FROM economic_hold_releases WHERE transaction_id=?',held.id).all()).results)
  .toEqual([{transaction_id:held.id,amount_cc:1}]);
 const snapshot=async()=>Promise.all([
  'SELECT * FROM economic_transactions ORDER BY id',
  'SELECT * FROM economic_entries ORDER BY transaction_id,line_no',
  'SELECT * FROM economic_holds ORDER BY id',
  'SELECT * FROM economic_hold_releases ORDER BY id',
  'SELECT * FROM payroll_payment_receipts ORDER BY transaction_id',
  'SELECT * FROM club_coach_settlements ORDER BY id',
  'SELECT * FROM economic_available_balances ORDER BY id'
 ].map(async sql=>(await q(sql).all()).results));
 const schema=async()=>(await q("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all()).results;
 const before=await snapshot(),schemaBefore=await schema();
 const audit=await reconcileEconomy(db,guards.access);
 expect(audit.ok).toBe(true);
 // Intentional failure at the end proves the entire graph and its guards
 // roll back as a unit. Do not split this operation into separate batches.
 const prepared=()=>statements.map(sql=>db.prepare(sql));
 await expect(db.batch([...prepared(),economicAssert(db,'SELECT 1 WHERE 0')])).rejects.toThrow();
 expect(await snapshot()).toEqual(before);
 expect(await schema()).toEqual(schemaBefore);
 await db.batch(prepared());
 expect(await snapshot()).toEqual(before);
 expect(await reconcileEconomy(db,guards.access)).toEqual(audit);
 expect((await q('PRAGMA foreign_key_check').all()).results).toEqual([]);
 const ddl=(await q("SELECT sql FROM sqlite_schema WHERE type='table' AND name='economic_transactions'").first<{sql:string}>())!.sql;
 for(const purpose of ['COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION'])expect(ddl).toContain(purpose);
 // CHECK widened, routes still closed. Verify the raw SQL boundary, not
 // merely rejection by the TypeScript allowlist.
 for(const purpose of ['COACH_PAYROLL','COACH_DISMISSAL','COACH_RESIGNATION']){
  const payload=JSON.stringify([{accountId:'club:IT-1',amountArc:-1},{accountId:'club:IT-2',amountArc:1}]);
  await expect(q(`INSERT INTO economic_transactions
   (id,business_key,request_key,request_hash,purpose,actor_kind,actor_id,config_version,source_id,occurred_at,lines_json)
   VALUES(?,?,?,?,?,'system','fixture',?,?,?,?)`,'9'.repeat(36),'blocked','blocked','a'.repeat(64),purpose,version,'blocked',now,payload).run()).rejects.toThrow();
 }
 await expect(q('DELETE FROM economic_transactions WHERE id=?',old.id).run()).rejects.toThrow();
 await expect(q('UPDATE economic_entries SET amount_cc=0 WHERE transaction_id=?',old.id).run()).rejects.toThrow();
 expect(await snapshot()).toEqual(before);
 const next=await post('after','CAPITAL_PURCHASE','reserve','club:IT-1',1);
 await post('after-reverse','REVERSAL','club:IT-1','reserve',1,{reversalOf:next.id});
 expect(await reconcileEconomy(db,guards.access)).toEqual(audit);
},60_000);
