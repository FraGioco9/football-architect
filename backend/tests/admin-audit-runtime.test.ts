import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {createOpaqueToken,digestOpaqueToken} from '../src/session-tokens.ts';
import {seedUnifiedAdminHttp} from './fixtures/unified-admin-http.ts';
import {readAdminAudit,parseAuditQuery} from '../src/admin-audit.ts';
const binding=env as any,db=binding.DB as Database;
beforeAll(async()=>{await applyD1Migrations(db,binding.TEST_MIGRATIONS)});
const query=(params:Record<string,string>={})=>parseAuditQuery(new URLSearchParams(params));
it('reads durable rows with deterministic pagination, live grants and redaction',async()=>{
 const now=1770000000,legacyId='audit-test-legacy',email='audit-test@example.invalid',token=createOpaqueToken();
 await db.prepare('INSERT INTO admin_accounts(id,email_normalized,password_verifier,created_at) VALUES(?,?,?,?)').bind(legacyId,email,'fixture',now-100).run();
 const fixture=await seedUnifiedAdminHttp(db,legacyId,email,now,token);
 const reader={actorId:fixture.playerId,legacyId,sessionDigest:await digestOpaqueToken(token),csrfDigest:await digestOpaqueToken(fixture.csrf),now};
 await db.prepare("DELETE FROM account_permissions WHERE account_id=? AND permission='admin.world.write'").bind(reader.actorId).run();
 const world=await db.prepare('SELECT generation FROM world_state WHERE id=1').first<{generation:string}>();
 expect(world).not.toBeNull();
 const insert=(i:number,command='advance-admin-calendar-v1',outcome:unknown={secret:'fixture-private-value',actor:fixture.playerId})=>db.prepare('INSERT INTO admin_operations(id,generation,idempotency_key,request_hash,account_id,command,expected_revision,resulting_revision,outcome_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
  .bind('audit-row-'+String(i).padStart(3,'0'),world!.generation,'private-key-'+i,'a'.repeat(64),legacyId,command,i,i+1,JSON.stringify(outcome),now);
 await db.batch([...Array.from({length:53},(_,i)=>insert(i)),insert(60,'complete-reward-calendar-v1'),insert(61,'unknown-private-command')]);
 const first=await readAdminAudit(db,reader,query({category:'calendar'}));
 expect(first.finance).toBe(false);expect(first.rows).toHaveLength(10);expect(first.total).toBe(53);
 expect(first.rows[0]).toMatchObject({id:'audit-row-052',occurredAt:now,category:'calendar',outcome:'completed'});
 expect(first.nextCursor).not.toBeNull();
 const second=await readAdminAudit(db,reader,query({category:'calendar',cursor:first.nextCursor!}));
 expect(second.rows.map(r=>r.id)).toEqual(Array.from({length:10},(_,i)=>'audit-row-'+String(42-i).padStart(3,'0')));expect(second.total).toBe(53);
 const ids=[...first.rows,...second.rows].map(r=>r.id);let cursor=second.nextCursor;
 while(cursor){const page=await readAdminAudit(db,reader,query({category:'calendar',cursor}));expect(page.rows.length).toBeLessThanOrEqual(10);expect(page.total).toBe(53);ids.push(...page.rows.map(r=>r.id));cursor=page.nextCursor;}
 expect(ids).toEqual(Array.from({length:53},(_,i)=>'audit-row-'+String(52-i).padStart(3,'0')));
 // Both signing commands use contract.playerId in the immutable operation receipt.
 const draftId='00000000-0000-4000-8000-000000000059';
 await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).bind(draftId,world!.generation,0,fixture.playerId,'{}','[]',1,'audit-signing-test','committed',now-100,now+100,now-50).run();
 await db.prepare('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,?,?,?)')
 .bind(59001,draftId,world!.generation,0,JSON.stringify({id:59001,first_name:'Luca',last_name:'Rossi',display_name:'Luca Rossi',career_status:'active',initial_age:18,development_aptitude:70}),now-10).run();
 const privateReceipt={contract:{playerId:59001,annualSalaryArc:123456,quoteHash:'fixture-private-quote'},actor:fixture.playerId};
 await db.batch([insert(70,'sign-initial-ai-contract-v1',privateReceipt),insert(71,'sign-opening-slot-v1',privateReceipt),insert(72,'sign-initial-ai-contract-v1',{contract:{playerId:999999}}),insert(73,'advance-admin-calendar-v1',privateReceipt)]);
 for(const id of ['audit-row-070','audit-row-071']){
  const signed=await readAdminAudit(db,reader,query({id}));expect(signed.rows[0].player).toEqual({id:59001,name:'Luca Rossi'});expect(JSON.stringify(signed)).not.toMatch(/123456|fixture-private-quote|annualSalaryArc|quoteHash/);
 }
 expect((await readAdminAudit(db,reader,query({id:'audit-row-072'}))).rows[0].player).toBeNull();
 expect((await readAdminAudit(db,reader,query({id:'audit-row-073'}))).rows[0].player).toBeNull();
 expect(JSON.stringify(first)).not.toMatch(/fixture-private-value|private-key|audit-test-legacy|request_hash|outcome_json/);
 expect((await readAdminAudit(db,reader,query({category:'economy'}))).rows).toEqual([]);
 expect((await readAdminAudit(db,reader,query({operation:'unknown-private-command'}))).rows).toEqual([]);
 expect((await readAdminAudit(db,reader,query({id:'audit-row-001',from:String(now),to:String(now)}))).rows).toHaveLength(1);
 expect((await readAdminAudit(db,reader,query({from:String(now+1)}))).rows).toEqual([]);
 await insert(62).run();
 await expect(readAdminAudit(db,reader,query({category:'calendar',cursor:first.nextCursor!}))).rejects.toMatchObject({status:409});
 await db.prepare("INSERT INTO economic_finance_permissions(account_id,capability,granted_by,granted_at) VALUES(?,'read','fixture',?)").bind(reader.actorId,now).run();
 const financial=await readAdminAudit(db,reader,query({id:'audit-row-060'}));expect(financial.finance).toBe(true);
 expect(financial.rows).toMatchObject([{id:'audit-row-060',category:'economy'}]);
 await db.prepare("DELETE FROM economic_finance_permissions WHERE account_id=? AND capability='read'").bind(reader.actorId).run();
 expect((await readAdminAudit(db,reader,query({id:'audit-row-060'}))).rows).toEqual([]);
 await db.prepare("DELETE FROM account_permissions WHERE account_id=? AND permission='admin.world.read'").bind(reader.actorId).run();
 await expect(readAdminAudit(db,reader,query())).rejects.toMatchObject({status:403});
});
