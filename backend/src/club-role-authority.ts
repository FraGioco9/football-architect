/** #855: current club authority. Call with verified session actor.
 * Compose the atomic guard with session/CSRF and command-specific guards.
 * No public role mutation route is enabled by this module.
 */
import clubs from '../../data/clubs.json' with {type:'json'};
import {ApiError} from './errors.ts';
import type {Database,Statement} from './database.ts';
import {abortUnless} from './atomic-guard.ts';
const canonical=new Set(clubs.map(c=>c.countryId+'-'+c.clubId));
if(canonical.size!==320)throw Error('Invalid club catalogue');
export type ClubRole='president'|'coach';
type Source='license'|'appointment'|'president_fallback';
type RoleRow={club_key:string;role:ClubRole;source:Source};
const matrix=Object.freeze({
 'club.license':'president','club.finances':'president','club.contracts':'president',
 'club.transfers':'president','club.academy':'president','club.coach.appoint':'president',
 'club.tactics':'coach','club.training':'coach','club.roster.read':'either'
} as const);
export type ClubCapability=keyof typeof matrix;
const unavailable=()=>new ApiError(503,'club_roles_unavailable');
const denied=()=>new ApiError(403,'club_permission_denied');
const validActor=(id:unknown):id is string=>typeof id==='string'&&id.length>0&&id.length<=128&&!/\s|[\x00-\x1f]/.test(id);
function roleFor(capability:ClubCapability){
 if(!Object.hasOwn(matrix,capability))throw denied();
 return matrix[capability];
}
export async function readAccountClubRoles(db:Database,accountId:string){
 if(!validActor(accountId))throw denied();
 let rows:RoleRow[];
 try{rows=(await db.prepare('SELECT club_key,role,source FROM club_effective_human_roles WHERE account_id=? ORDER BY role')
  .bind(accountId).all<RoleRow>()).results;}catch{throw unavailable()}
 if(rows.length>2||new Set(rows.map(r=>r.club_key)).size>1||new Set(rows.map(r=>r.role)).size!==rows.length
  ||rows.some(r=>!canonical.has(r.club_key)||!(r.role==='president'&&r.source==='license'||r.role==='coach'&&(r.source==='appointment'||r.source==='president_fallback')))
  ||rows.some(r=>r.source==='president_fallback')&&!rows.some(r=>r.role==='president')
  ||rows.some(r=>r.source==='appointment')&&rows.some(r=>r.role==='president'))throw unavailable();
 const roles=rows.map(r=>({role:r.role,source:r.source}));
 const capabilities=(Object.keys(matrix) as ClubCapability[]).filter(c=>roles.some(r=>matrix[c]==='either'||matrix[c]===r.role));
 return {clubKey:rows[0]?.club_key??null,roles,capabilities};
}
export async function requireClubCapability(db:Database,accountId:string,clubKey:string,capability:ClubCapability){
 roleFor(capability);
 if(!canonical.has(clubKey))throw denied();
 const authority=await readAccountClubRoles(db,accountId);
 if(authority.clubKey!==clubKey||!authority.capabilities.includes(capability))throw denied();
 return authority;
}
export function clubCapabilityGuard(db:Database,accountId:string,clubKey:string,capability:ClubCapability):Statement{
 const role=roleFor(capability);
 if(!validActor(accountId)||!canonical.has(clubKey))throw denied();
 return abortUnless(db,"SELECT 1 FROM club_effective_human_roles WHERE account_id=? AND club_key=? AND (?='either' OR role=?)",
  [accountId,clubKey,role,role]);
}
