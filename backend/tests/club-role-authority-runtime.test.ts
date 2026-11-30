import {beforeAll,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readAccountClubRoles,requireClubCapability,clubCapabilityGuard} from '../src/club-role-authority.ts';
const bindings=env as any,db=bindings.DB as Database;
const account=async(id:string)=>db.prepare("INSERT INTO player_accounts(id,email_normalized,password_verifier,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,1,'active',1,1)").bind(id,id+'@example.invalid','fixture').run();
const license=(club:string,id:string|null)=>db.prepare('INSERT INTO club_license_state(club_key,account_id,version,updated_at,updated_by) VALUES(?,?,1,1,?)').bind(club,id,'fixture');
const coach=(id:string,club:string,actor:string,president:string,version=1,accepted=10)=>({run:()=>db.batch([
 db.prepare("INSERT INTO club_coach_invitations(id,club_key,president_id,candidate_id,license_version,created_at,state) VALUES(?,?,?,?,?,?,'pending')").bind(id,club,president,actor,version,accepted),
 db.prepare("UPDATE club_coach_invitations SET state='accepted',resolved_at=? WHERE id=?").bind(accepted,id)
])});
beforeAll(async()=>{
 await applyD1Migrations(bindings.DB,bindings.TEST_MIGRATIONS);
 for(const id of ['role-p','role-c','role-other','role-free'])await account(id);
});
it('derives fallback, distinct Coach permissions, and restores President when term ends',async()=>{
 await license('IT-1','role-p').run();
 expect(await readAccountClubRoles(db,'role-free')).toEqual({clubKey:null,roles:[],capabilities:[]});
 expect((await readAccountClubRoles(db,'role-p')).roles).toEqual([{role:'coach',source:'president_fallback'},{role:'president',source:'license'}]);
 await requireClubCapability(db,'role-p','IT-1','club.tactics');
 await coach('term-a','IT-1','role-c','role-p').run();
 expect((await readAccountClubRoles(db,'role-c')).roles).toEqual([{role:'coach',source:'appointment'}]);
 await requireClubCapability(db,'role-c','IT-1','club.roster.read');
 await requireClubCapability(db,'role-c','IT-1','club.training');
 await expect(requireClubCapability(db,'role-c','IT-1','club.finances')).rejects.toMatchObject({status:403});
 await expect(requireClubCapability(db,'role-p','IT-1','club.tactics')).rejects.toMatchObject({status:403});
 await expect(requireClubCapability(db,'role-p','IT-2','club.finances')).rejects.toMatchObject({status:403});
 await expect(db.batch([clubCapabilityGuard(db,'role-p','IT-1','club.tactics')])).rejects.toThrow();
 await db.batch([clubCapabilityGuard(db,'role-c','IT-1','club.tactics')]);
 await expect(license('IT-2','role-p').run()).rejects.toThrow();
 await expect(license('IT-2','role-c').run()).rejects.toThrow();
 await expect(coach('term-b','IT-1','role-other','role-p').run()).rejects.toThrow();
 await expect(db.prepare("UPDATE club_license_state SET account_id=NULL,version=2 WHERE club_key='IT-1'").run()).rejects.toThrow();
 await db.prepare("UPDATE player_accounts SET status='disabled' WHERE id='role-c'").run();
 expect((await readAccountClubRoles(db,'role-c')).roles).toEqual([]);
 await requireClubCapability(db,'role-p','IT-1','club.tactics');
 await db.prepare("UPDATE player_accounts SET status='active' WHERE id='role-c'").run();
 await db.prepare("UPDATE club_coach_terms SET ended_at=20 WHERE id='term-a'").run();
 await expect(db.prepare("UPDATE club_coach_terms SET ended_at=21 WHERE id='term-a'").run()).rejects.toThrow();
 await expect(db.prepare("DELETE FROM club_coach_terms WHERE id='term-a'").run()).rejects.toThrow();
 await requireClubCapability(db,'role-p','IT-1','club.tactics');
 await expect(db.batch([clubCapabilityGuard(db,'role-c','IT-1','club.training')])).rejects.toThrow();
 await license('IT-2','role-c').run();
 await expect(coach('term-c','IT-1','role-c','role-p',1,21).run()).rejects.toThrow();
 await expect(coach('term-d','IT-1','role-other','role-p',2,21).run()).rejects.toThrow();
 expect((await readAccountClubRoles(db,'role-c')).clubKey).toBe('IT-2');
});
