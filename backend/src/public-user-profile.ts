/** #858: only the current public handle; no account ID, contact or career fields. */
import type {Database} from './database.ts';
import {ApiError} from './errors.ts';
const usernamePattern=/^[A-Za-z0-9_]{3,24}$/;
export async function readPublicUserProfile(db:Database,username:string){
 if(!usernamePattern.test(username))throw new ApiError(404,'profile_not_found');
 const row=await db.prepare("SELECT username FROM player_accounts WHERE username=? COLLATE NOCASE AND status='active' AND email_verified_at IS NOT NULL")
  .bind(username).first<{username:string}>();
 if(!row||typeof row.username!=='string'||!usernamePattern.test(row.username)||row.username.toLowerCase()!==username.toLowerCase())
  throw new ApiError(404,'profile_not_found');
 return {username:row.username};
}
