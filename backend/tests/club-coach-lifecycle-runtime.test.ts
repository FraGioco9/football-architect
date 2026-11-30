import {beforeAll,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {digestOpaqueToken} from '../src/session-tokens.ts';
import {inviteCoach,resolveCoachInvitation,revokeCoach} from '../src/club-coach-lifecycle.ts';
import {readAccountClubRoles} from '../src/club-role-authority.ts';
const bindings=env as any,db=bindings.DB as Database,now=1000,csrf='a'.repeat(64);
async function seed(id:string,token:string){
 const digest=await digestOpaqueToken(token),csrfDigest=await digestOpaqueToken(csrf);
 await db.batch([
  db.prepare("INSERT INTO player_accounts(id,email_normalized,password_verifier,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,1,'active',1,1)").bind(id,id+'@example.invalid','fixture'),
  db.prepare("INSERT INTO player_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES(?,?,1,?,1,1,10000)").bind(digest,id,csrfDigest)
 ]);
 return {actor:{id},digest,csrfDigest};
}
let p:Awaited<ReturnType<typeof seed>>,c:typeof p,x:typeof p;
beforeAll(async()=>{
 await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
 p=await seed('coach-life-p','b'.repeat(64));c=await seed('coach-life-c','c'.repeat(64));x=await seed('coach-life-x','d'.repeat(64));
 await db.prepare("INSERT INTO club_license_state VALUES('IT-1',?,1,1,'fixture')").bind(p.actor.id).run();
});
const request=(id:string)=>({invitationId:id,clubKey:'IT-1',candidateAccountId:c.actor.id,expectedLicenseVersion:1});
it('requires consent and current session, handles replay, cancel, decline and revocation',async()=>{
 const id=crypto.randomUUID();
 await expect(inviteCoach(db,x,csrf,request(id),now)).rejects.toMatchObject({status:403});
 await expect(inviteCoach(db,p,'wrong',request(id),now)).rejects.toThrow();
 await expect(db.prepare("INSERT INTO club_coach_terms(id,club_key,account_id,appointed_by,license_version,accepted_at) VALUES(?,?,?,?,1,?)").bind(id,'IT-1',c.actor.id,p.actor.id,now).run()).rejects.toThrow();
 expect((await inviteCoach(db,p,csrf,request(id),now)).state).toBe('pending');
 expect((await inviteCoach(db,p,csrf,request(id),now)).state).toBe('pending');
 expect((await readAccountClubRoles(db,c.actor.id)).clubKey).toBeNull();
 await expect(db.prepare("INSERT OR REPLACE INTO club_coach_invitations(id,club_key,president_id,candidate_id,license_version,created_at,state) VALUES(?,'IT-1',?,?,1,?,'pending')").bind(crypto.randomUUID(),p.actor.id,x.actor.id,now).run()).rejects.toThrow();
 await db.prepare("INSERT INTO club_license_state VALUES('IT-2',?,1,1,'fixture')").bind(c.actor.id).run();
 await expect(resolveCoachInvitation(db,c,csrf,{invitationId:id,decision:'accepted'},now+1)).rejects.toMatchObject({status:409});
 expect((await db.prepare('SELECT state FROM club_coach_invitations WHERE id=?').bind(id).first<{state:string}>())?.state).toBe('pending');
 await db.prepare("UPDATE club_license_state SET account_id=NULL,version=2,updated_at=? WHERE club_key='IT-2'").bind(now).run();
 await expect(resolveCoachInvitation(db,x,csrf,{invitationId:id,decision:'accepted'},now+1)).rejects.toMatchObject({status:403});
 await expect(resolveCoachInvitation(db,p,csrf,{invitationId:id,decision:'accepted'},now+1)).rejects.toMatchObject({status:403});
 expect((await resolveCoachInvitation(db,c,csrf,{invitationId:id,decision:'accepted'},now+1)).state).toBe('accepted');
 expect((await resolveCoachInvitation(db,c,csrf,{invitationId:id,decision:'accepted'},now+2)).resolvedAt).toBe(now+1);
 expect((await readAccountClubRoles(db,c.actor.id)).clubKey).toBe('IT-1');
 expect((await readAccountClubRoles(db,p.actor.id)).capabilities).not.toContain('club.tactics');
 const end={termId:id,clubKey:'IT-1',expectedLicenseVersion:1};
 await expect(revokeCoach(db,x,csrf,end,now+3)).rejects.toMatchObject({status:403});
 expect((await revokeCoach(db,p,csrf,end,now+3)).endedAt).toBe(now+3);
 expect((await revokeCoach(db,p,csrf,end,now+4)).endedAt).toBe(now+3);
 expect((await readAccountClubRoles(db,p.actor.id)).capabilities).toContain('club.tactics');
 const id2=crypto.randomUUID();await inviteCoach(db,p,csrf,request(id2),now+4);
 expect((await resolveCoachInvitation(db,c,csrf,{invitationId:id2,decision:'declined'},now+5)).state).toBe('declined');
 const id3=crypto.randomUUID();await inviteCoach(db,p,csrf,request(id3),now+6);
 expect((await resolveCoachInvitation(db,p,csrf,{invitationId:id3,decision:'cancelled'},now+7)).state).toBe('cancelled');
 const id4=crypto.randomUUID();await inviteCoach(db,p,csrf,request(id4),now+8);
 await db.prepare("UPDATE club_license_state SET account_id=NULL,version=2,updated_at=? WHERE club_key='IT-1'").bind(now+9).run();
 await expect(resolveCoachInvitation(db,c,csrf,{invitationId:id4,decision:'accepted'},now+10)).rejects.toMatchObject({status:409});
 expect((await db.prepare('SELECT state FROM club_coach_invitations WHERE id=?').bind(id4).first<{state:string}>())?.state).toBe('invalidated');
 await db.prepare('DELETE FROM player_sessions WHERE account_id=?').bind(c.actor.id).run();
 await expect(resolveCoachInvitation(db,c,csrf,{invitationId:id,decision:'accepted'},now+11)).rejects.toMatchObject({status:401});
});
