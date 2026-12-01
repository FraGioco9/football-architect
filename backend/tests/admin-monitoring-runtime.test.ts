import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readAdminMonitoring,parseMonitoringQuery} from '../src/admin-monitoring.ts';
import {handleAdmin} from '../src/http-admin.ts';
import {seedUnifiedAdminHttp} from './fixtures/unified-admin-http.ts';

const binding=env as any,db=binding.DB as Database;
beforeAll(async()=>{await applyD1Migrations(db,binding.TEST_MIGRATIONS)});
it('returns only authoritative S0 evidence and rejects unknown environment/query',async()=>{
 const snapshot=await readAdminMonitoring(db,'local');
 expect(snapshot.world).toEqual({seasonNumber:0,day:0,phase:'unstarted',revision:0,calendarPublished:false,sportingDaysProcessed:null,lastSportingRecordedAt:null});
 expect(snapshot.processing).toEqual({mode:'season-zero',completed:0,remaining:2,nextEvent:null,blocked:false,lastCompleted:null});
 expect(snapshot.services.databaseAccess).toBe('read_verified');
 expect(snapshot.services.databasePool).toBe('unmarked');
 expect(snapshot.checkedAt).toBeGreaterThan(0);
 expect(parseMonitoringQuery(new URLSearchParams())).toBeUndefined();
 expect(()=>parseMonitoringQuery(new URLSearchParams('season=2'))).toThrow();
 await expect(readAdminMonitoring(db,undefined)).rejects.toThrow();
 await expect(readAdminMonitoring(db,'preview')).rejects.toThrow();
});
it('requires a linked verified reader but never a write or finance grant',async()=>{
 const now=Math.floor(Date.now()/1000),legacy='monitor-reader',email='monitor-reader@example.test',token='a'.repeat(64);
 const config={DB:db,PLAYER_MODE:'local',PLAYER_ORIGIN:'http://app.localhost:2000'};
 const req=(cookie?:string,query='',method='GET')=>new Request(config.PLAYER_ORIGIN+'/api/admin/monitoring'+query,{method,headers:cookie?{cookie}:{}});
 expect((await handleAdmin(req(),config)).status).toBe(401);
 expect((await handleAdmin(req(undefined,'','POST'),config)).status).toBe(405);
 await db.prepare('INSERT INTO admin_accounts(id,email_normalized,password_verifier,credential_version,enabled,created_at) VALUES(?,?,?,?,?,?)').bind(legacy,email,'fixture-no-login',1,1,now-100).run();
 const actor=await seedUnifiedAdminHttp(db,legacy,email,now,token);
 await db.prepare("DELETE FROM account_permissions WHERE account_id=? AND permission='admin.world.write'").bind(actor.playerId).run();
 const response=await handleAdmin(req(actor.cookie),config);
 expect(response.status).toBe(200);
 expect(response.headers.get('Cache-Control')).toContain('no-store');
 expect((await response.json() as any).world.seasonNumber).toBe(0);
 expect((await handleAdmin(req(actor.cookie,'?season=2'),config)).status).toBe(422);
 await db.prepare("DELETE FROM account_permissions WHERE account_id=? AND permission='admin.world.read'").bind(actor.playerId).run();
 expect((await handleAdmin(req(actor.cookie),config)).status).toBe(403);
});

it('does not combine an older calendar with a new world revision',async()=>{
 const changed:Database={prepare:sql=>db.prepare(sql),batch:async statements=>{
  const rows=await db.batch(statements);
  const world=rows[0]?.results[0];if(world&&typeof world.revision==='number')world.revision++;
  return rows;
 }};
 await expect(readAdminMonitoring(changed,'local')).rejects.toMatchObject({code:'stale_world'});
});
