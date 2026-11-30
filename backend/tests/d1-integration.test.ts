import { beforeAll, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { applyD1Migrations } from 'cloudflare:test';
import worker from '../src/index.ts';
import { readWorld } from '../src/world-repository.ts';
import { requireStoredSession } from '../src/session-repository.ts';
import {createOpaqueToken,digestOpaqueToken} from '../src/session-tokens.ts';

const bindings = env as unknown as {
  DB: {
    prepare(sql: string): { first<T>(): Promise<T | null>; run(): Promise<unknown> };
  };
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};

beforeAll(async () => {
  await applyD1Migrations(bindings.DB as Parameters<typeof applyD1Migrations>[0], bindings.TEST_MIGRATIONS);
});

describe('official local D1 binding, no remote services', () => {
  it('seeds a valid singleton Season 0 and publishes no secrets', async () => {
    const world = await readWorld(bindings.DB);
    expect(world.schemaVersion).toBe(1);
    expect(world.generation).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(world).toMatchObject({revision:0,seasonNumber:0,day:0,phase:'unstarted'});
    const response = await worker.fetch(new Request('https://local.invalid/api/world'), bindings);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({world});
  });
  it('reapplying migrations retains the same singleton generation', async () => {
    const before = await readWorld(bindings.DB);
    await applyD1Migrations(bindings.DB as Parameters<typeof applyD1Migrations>[0], bindings.TEST_MIGRATIONS);
    expect(await readWorld(bindings.DB)).toEqual(before);
  });
  it('rejects singleton deletion and invalid transitions at D1 boundary', async () => {
    await expect(bindings.DB.prepare('DELETE FROM world_state WHERE id=1').run()).rejects.toThrow();
    await expect(bindings.DB.prepare("UPDATE world_state SET phase='active' WHERE id=1").run()).rejects.toThrow();
    expect((await readWorld(bindings.DB)).phase).toBe('unstarted');
  });
  it('rolls back an entire D1 batch after a failed integrity guard', async () => {
    const generation=(await readWorld(bindings.DB)).generation;
    const before=await readWorld(bindings.DB);
    const db=bindings.DB as unknown as {
      prepare(sql:string): {bind(...values:unknown[]):unknown};
      batch(statements:unknown[]):Promise<unknown>;
    };
    const first=db.prepare(
      "UPDATE world_state SET revision=revision+1, season_number=1, phase='preparing' WHERE id=1 AND generation=? AND revision=0"
    ).bind(generation);
    const reject=db.prepare("INSERT INTO world_state (id,generation) VALUES (2,'impossible')");
    await expect(db.batch([first,reject])).rejects.toThrow();
    expect(await readWorld(bindings.DB)).toEqual(before);
  });
  it('validates an actual D1 session digest and revokes after credential rotation',async()=>{
    const now=1_800_000_000;
    const token=createOpaqueToken(),digest=await digestOpaqueToken(token);
    const db=bindings.DB as unknown as {prepare(sql:string): {bind(...v:unknown[]): {run():Promise<unknown>}}};
    await db.prepare(
      "INSERT INTO admin_accounts(id,email_normalized,password_verifier,credential_version,enabled,created_at) VALUES (?,?,?,?,?,?)"
    ).bind('synthetic-operator','operator@example.invalid','nonproduction-fixture',1,1,now-100).run();
    await db.prepare(
      "INSERT INTO admin_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES (?,?,?,?,?,?,?)"
    ).bind(digest,'synthetic-operator',1,'a'.repeat(64),now-100,now-10,now+1000).run();
    expect(await requireStoredSession(bindings.DB as never,token,now)).toBe('synthetic-operator');
    await db.prepare("UPDATE admin_accounts SET credential_version=credential_version+1 WHERE id=?")
      .bind('synthetic-operator').run();
    await expect(requireStoredSession(bindings.DB as never,token,now)).rejects.toMatchObject({status:401});
    await expect(requireStoredSession(bindings.DB as never,'malformed',now)).rejects.toMatchObject({status:401});
  });
  it('does not enable unauthenticated season preparation', async () => {
    const response = await worker.fetch(new Request('https://local.invalid/api/admin/prepare', {method:'POST'}), bindings);
    expect(response.status).toBe(404);
  });
});

// #858 real disposable D1 projection; no shared DEV data.
it('public username lookup excludes inactive, unverified and null profiles',async()=>{
 const db=bindings.DB as unknown as import('../src/database.ts').Database;
 for(const [id,username,status,verified] of [['pub-active','Agent858','active',1],['pub-disabled','Disabled858','disabled',1],['pub-pending','Pending858','pending',null],['pub-null',null,'active',1]]){
  await db.prepare('INSERT INTO player_accounts(id,email_normalized,password_verifier,username,status,email_verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,1,1)').bind(id,id+'@example.invalid','fixture',username,status,verified).run();
 }
 const {readPublicUserProfile}=await import('../src/public-user-profile.ts');
 expect(await readPublicUserProfile(db,'agent858')).toEqual({username:'Agent858'});
 for(const username of ['Disabled858','Pending858','Unknown858'])await expect(readPublicUserProfile(db,username)).rejects.toMatchObject({status:404});
 await db.prepare("UPDATE player_accounts SET username='Renamed858' WHERE id='pub-active'").run();
 await expect(readPublicUserProfile(db,'Agent858')).rejects.toMatchObject({status:404});
 expect(await readPublicUserProfile(db,'Renamed858')).toEqual({username:'Renamed858'});
 expect(await db.prepare("SELECT username FROM retired_usernames WHERE username='AGENT858'").first()).toEqual({username:'agent858'});
 await expect(db.prepare("UPDATE player_accounts SET username='Agent858' WHERE id='pub-active'").run()).rejects.toThrow();
 await expect(db.prepare("UPDATE player_accounts SET username='AGENT858' WHERE id='pub-disabled'").run()).rejects.toThrow();
 await expect(db.prepare("INSERT INTO player_accounts(id,email_normalized,password_verifier,username,created_at,updated_at) VALUES('reuse','reuse@example.invalid','fixture','Agent858',1,1)").run()).rejects.toThrow();
 await expect(db.batch([db.prepare("UPDATE player_accounts SET username='Rollback858' WHERE id='pub-active'"),db.prepare("UPDATE player_accounts SET username='Agent858' WHERE id='pub-active'")])).rejects.toThrow();
 expect(await readPublicUserProfile(db,'Renamed858')).toEqual({username:'Renamed858'});
 expect(await db.prepare("SELECT username FROM retired_usernames WHERE username='Renamed858'").first()).toBeNull();
 await db.prepare("DELETE FROM player_accounts WHERE id='pub-active'").run();
 await expect(readPublicUserProfile(db,'Renamed858')).rejects.toMatchObject({status:404});
 expect(await db.prepare("SELECT username FROM retired_usernames WHERE username='Renamed858'").first()).toEqual({username:'renamed858'});
});
