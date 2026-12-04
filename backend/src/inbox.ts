/** Private account delivery projection. Domain authority never lives here. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';

type Identity={actor:{id:string};digest:string;csrfDigest:string};
type Row={id:string;sender_kind:string;sender_ref:string|null;kind:string;category:string;template_key:string;payload_json:string;created_at:number;read_at:number|null};
const columns='id,sender_kind,sender_ref,kind,category,template_key,payload_json,created_at,read_at';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// Templates are explicitly registered; unknown future content fails closed.
const licenseTemplates=new Set(['license.assigned','license.revoked']);
const coachEventTemplates={"inactive":"coach.inactive","reactivated":"coach.reactivated","renewal_disabled":"coach.renewal_disabled","renewed":"coach.renewed","contract_expired":"coach.contract_expired","resigned":"coach.resigned","dismissed":"coach.dismissed","accepted":"coach.appointment_accepted","replaced":"coach.replaced"} as const;
const coachTerminalTemplates=new Set(['coach.invitation_cancelled','coach.invitation_expired','coach.invitation_declined',...Object.values(coachEventTemplates)]);
function project(row:Row){
 const payload=JSON.parse(row.payload_json) as {clubKey?:unknown;invitationId?:unknown};
 const offer=row.category==='club_coach'&&row.template_key==='coach.invited'&&row.kind==='request';
 const info=row.kind==='information'&&((row.category==='club_license'&&licenseTemplates.has(row.template_key))||(row.category==='club_coach'&&coachTerminalTemplates.has(row.template_key)));
 if(row.sender_kind!=='system'||row.sender_ref!==null||(!offer&&!info)||Object.keys(payload).length!==(offer?2:1)||typeof payload.clubKey!=='string'||
 !/^[A-Z]{2,3}-[1-9][0-9]?$/.test(payload.clubKey)||offer&&(typeof payload.invitationId!=='string'||!uuid.test(payload.invitationId)))throw new ApiError(503,'inbox_unavailable');
 return {id:row.id,sender:{kind:'system'},kind:row.kind,category:row.category,templateKey:row.template_key,
  payload:offer?{clubKey:payload.clubKey,invitationId:payload.invitationId}:{clubKey:payload.clubKey},createdAt:row.created_at,readAt:row.read_at};
}
export function inboxRoute(path:string){
 if(path==='/api/account/inbox')return {method:'GET',id:null,write:false};
 const match=/^\/api\/account\/inbox\/([0-9a-f-]{36})(\/read)?$/.exec(path);
 if(!match||!uuid.test(match[1]))return null;
 return {method:match[2]?'POST':'GET',id:match[1],write:!!match[2]};
}
function bad(){return new ApiError(422,'invalid_inbox_request')}
function query(url:URL,allowed:string[]){
 for(const key of url.searchParams.keys())if(!allowed.includes(key)||url.searchParams.getAll(key).length!==1)throw bad();
}
export async function unreadCount(db:Database,accountId:string){
 const row=await db.prepare('SELECT COUNT(*) AS count FROM inbox_messages WHERE recipient_account_id=? AND read_at IS NULL').bind(accountId).first<{count:number}>();
 return row?.count??0;
}
export function inboxSchemaMissing(error:unknown):boolean{
 return /\bno such table:\s*(?:main\.)?inbox_messages\b/i.test(String(error instanceof Error?error.message:error));
}
// A not-yet-applied schema must never break unrelated account authentication.
// Null is unavailable, not zero; Inbox itself still fails closed.
export async function sessionInboxCount(db:Database,accountId:string):Promise<number|null>{
 try{return await unreadCount(db,accountId)}catch{return null}
}
export async function listInbox(db:Database,accountId:string,url:URL){
 query(url,['filter','limit','cursor']);
 const filter=url.searchParams.get('filter')??'all',limitRaw=url.searchParams.get('limit')??'25';
 if(!['all','unread'].includes(filter)||!/^([1-9]|[1-4][0-9]|50)$/.test(limitRaw))throw bad();
 const limit=Number(limitRaw),cursor=url.searchParams.get('cursor');
 let where='recipient_account_id=?'+(filter==='unread'?' AND read_at IS NULL':'');
 const args:unknown[]=[accountId];
 if(cursor!==null){
  const [stamp,id,...extra]=cursor.split('.');
  const time=Number(stamp);
  if(extra.length||!/^\d{1,15}$/.test(stamp)||!Number.isSafeInteger(time)||time<=0||!uuid.test(id??''))throw bad();
  where+=' AND (created_at<? OR (created_at=? AND id<?))';args.push(time,time,id);
 }
 const results=await db.batch([
  db.prepare('SELECT '+columns+' FROM inbox_messages WHERE '+where+' ORDER BY created_at DESC,id DESC LIMIT ?').bind(...args,limit+1),
  db.prepare('SELECT COUNT(*) AS count FROM inbox_messages WHERE recipient_account_id=? AND read_at IS NULL').bind(accountId)
 ]);
 const rows=results[0].results as unknown as Row[],page=rows.slice(0,limit),last=page.at(-1);
 return {messages:page.map(project),unreadCount:Number(results[1].results[0]?.count??0),
  nextCursor:rows.length>limit&&last?last.created_at+'.'+last.id:null};
}
export async function getInboxMessage(db:Database,accountId:string,id:string,url:URL){
 query(url,[]);
 const row=await db.prepare('SELECT '+columns+' FROM inbox_messages WHERE recipient_account_id=? AND id=?').bind(accountId,id).first<Row>();
 if(!row)throw new ApiError(404,'not_found');
 return {message:project(row)};
}
export async function setInboxRead(db:Database,session:Identity,id:string,url:URL,body:unknown,now:number){
 query(url,[]);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).join(',')!=='read'||typeof (body as {read?:unknown}).read!=='boolean')throw bad();
 const read=(body as {read:boolean}).read;
 // Atomic authorization and idempotent update. No read mark through GET.
 const valid="SELECT 1 FROM player_sessions s JOIN player_accounts a ON a.id=s.account_id WHERE s.token_digest=? AND s.account_id=? AND s.csrf_digest=? AND a.status='active' AND a.email_verified_at IS NOT NULL AND s.credential_version=a.credential_version AND s.created_at>0 AND s.created_at<=? AND s.last_seen_at>=s.created_at AND s.last_seen_at<=? AND s.last_seen_at>? AND s.expires_at>? AND s.expires_at<=s.created_at+2592000";
 const args=[session.digest,session.actor.id,session.csrfDigest,now,now,now-604800,now];
 const accountId=session.actor.id;
 const results=await db.batch([
  db.prepare('UPDATE inbox_messages SET read_at='+ (read?'COALESCE(read_at,MAX(created_at,?))':'NULL')+' WHERE recipient_account_id=? AND id=? AND EXISTS('+valid+')')
   .bind(...(read?[now]:[]),accountId,id,...args),
  db.prepare(valid).bind(...args),
  db.prepare('SELECT '+columns+' FROM inbox_messages WHERE recipient_account_id=? AND id=? AND EXISTS('+valid+')').bind(accountId,id,...args),
  db.prepare('SELECT COUNT(*) AS count FROM inbox_messages WHERE recipient_account_id=? AND read_at IS NULL AND EXISTS('+valid+')').bind(accountId,...args)
 ]);
 if(!results[1].results.length)throw new ApiError(401,'unauthorized');
 const row=results[2].results[0] as unknown as Row|undefined;
 if(!row)throw new ApiError(404,'not_found');
 return {message:project(row),unreadCount:Number(results[3].results[0]?.count??0)};
}
// V1 producer: append to the existing license state + immutable receipt batch.
// Recipient eligibility is tested within that same batch, not inferred from roles.
export function licenseInboxStatements(db:Database,event:{id:string;clubKey:string;oldAccountId:string|null;newAccountId:string|null;now:number}):Statement[]{
 if(!uuid.test(event.id)||!/^[A-Z]{2,3}-[1-9][0-9]?$/.test(event.clubKey)||!Number.isSafeInteger(event.now)||event.now<=0)throw Error('invalid license inbox event');
 const recipients=[{id:event.oldAccountId,template:'license.revoked'},{id:event.newAccountId,template:'license.assigned'}];
 return recipients.filter(x=>x.id!==null).map(x=>db.prepare(
  "INSERT INTO inbox_messages(id,recipient_account_id,sender_kind,sender_ref,kind,category,template_key,payload_json,source_type,source_id,dedupe_key,created_at) "+
  "SELECT ?,a.id,'system',NULL,'information','club_license',?,?,'club_license_event',?,?,? FROM player_accounts a "+
  "WHERE a.id=? AND a.status='active' AND a.email_verified_at IS NOT NULL AND EXISTS(SELECT 1 FROM club_license_events e WHERE e.id=? AND e.club_key=? AND "+
  (x.template==='license.assigned'?"e.account_id=a.id":"e.previous_account_id=a.id")+
  ") ON CONFLICT(recipient_account_id,dedupe_key) DO NOTHING")
  .bind(crypto.randomUUID(),x.template,JSON.stringify({clubKey:event.clubKey}),event.id,event.id+':'+x.template,event.now,x.id,event.id,event.clubKey));
}

/** #855 license-driven cancellation/expiry messages. Source is the immutable
 * invitation event; callers must append these in the same mutation batch. */
export function coachInvitationCancelledInboxStatements(db:Database,event:{id:string;invitationId:string;clubKey:string;now:number;status:'cancelled'|'expired';recipients:string[]}):Statement[]{
 const template=event.status==='cancelled'?'coach.invitation_cancelled':'coach.invitation_expired';
 return [...new Set(event.recipients)].map(recipient=>db.prepare(
  "INSERT INTO inbox_messages(id,recipient_account_id,sender_kind,sender_ref,kind,category,template_key,payload_json,source_type,source_id,dedupe_key,created_at) "+
  "SELECT ?,a.id,'system',NULL,'information','club_coach',?,?,'club_coach_event',?,?,? FROM player_accounts a "+
  "JOIN club_coach_invitations i ON i.id=? AND (i.inviter_id=a.id OR i.candidate_id=a.id) "+
  "JOIN club_coach_events e ON e.invitation_id=i.id AND e.id=? AND e.kind=? AND e.club_key=? "+
  "WHERE a.id=? AND a.status='active' AND a.email_verified_at IS NOT NULL AND i.status=e.kind "+
  "ON CONFLICT(recipient_account_id,dedupe_key) DO NOTHING")
  .bind(crypto.randomUUID(),template,JSON.stringify({clubKey:event.clubKey}),event.id,event.id+':'+template,event.now,event.invitationId,event.id,event.status,event.clubKey,recipient));
}

/** Source-bound private notices. Resolve the current President and contractual
 * Coach in the transaction, not from caller-provided recipient IDs. */
export function coachContractInboxStatements(db:Database,contractId:string,clubKey:string,events:readonly {id:string;kind:string;occurredAt:number}[],now:number):Statement[]{
 return events.map(event=>{
  const template=coachEventTemplates[event.kind as keyof typeof coachEventTemplates];
  if(!template||!Number.isSafeInteger(now)||now<event.occurredAt)throw new ApiError(503,'coach_lifecycle_unavailable');
  // SQLite randomblob UUID is only a delivery ID, not an authority secret.
  // Generate recipient UUIDs independently in SQL for the bounded two rows.
  return db.prepare(`INSERT INTO inbox_messages
  (id,recipient_account_id,sender_kind,sender_ref,kind,category,template_key,payload_json,source_type,source_id,dedupe_key,created_at)
  SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
   a.id,'system',NULL,'information','club_coach',?,?,'club_coach_event',?,?,?
  FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
  LEFT JOIN club_license_state l ON l.club_key=c.club_key
  JOIN player_accounts a ON (a.id=c.coach_id OR a.id=l.account_id)
  WHERE e.id=? AND e.kind=? AND e.contract_id=? AND e.club_key=? AND e.occurred_at=?
   AND a.status='active' AND a.email_verified_at IS NOT NULL
   ${['resigned','dismissed','replaced'].includes(event.kind)?"AND c.closed_at=e.occurred_at AND c.close_reason=e.kind AND EXISTS(SELECT 1 FROM club_coach_verified_terminations v WHERE v.event_id=e.id AND v.contract_id=c.id)":''}
   ${event.kind==='accepted'?"AND c.closed_at IS NULL AND c.version=1 AND c.signed_at=e.occurred_at AND EXISTS(SELECT 1 FROM club_coach_invitations i WHERE i.id=e.invitation_id AND i.id=c.invitation_id AND i.kind IN ('appointment','replacement','renewal') AND i.status='accepted' AND i.resolved_at=e.occurred_at AND i.candidate_id=e.actor_id AND i.candidate_id=c.coach_id AND i.inviter_id=l.account_id AND i.license_version=l.version AND i.club_key=c.club_key AND i.generation=c.generation)":''}
  ON CONFLICT(recipient_account_id,dedupe_key) DO NOTHING`)
  .bind(template,JSON.stringify({clubKey}),event.id,event.id+':'+template,now,event.id,event.kind,contractId,clubKey,event.occurredAt);
 });
}

/** Invite/decline messages derive their recipient from the immutable offer and
 * its matching event, never from an HTTP recipient field. */
export function coachInvitationNoticeStatements(db:Database,event:{id:string;invitationId:string;clubKey:string;now:number;kind:'invited'|'declined'}):Statement[]{
 const invited=event.kind==='invited',template=invited?'coach.invited':'coach.invitation_declined';
 const payload=invited?{clubKey:event.clubKey,invitationId:event.invitationId}:{clubKey:event.clubKey};
 return [db.prepare(`INSERT INTO inbox_messages
 (id,recipient_account_id,sender_kind,sender_ref,kind,category,template_key,payload_json,source_type,source_id,dedupe_key,created_at)
 SELECT ?,a.id,'system',NULL,?,'club_coach',?,?,'club_coach_event',?,?,?
 FROM club_coach_invitations i JOIN club_coach_events e ON e.invitation_id=i.id
 JOIN player_accounts a ON a.id=${invited?'i.candidate_id':'i.inviter_id'}
 WHERE i.id=? AND e.id=? AND e.kind=? AND e.club_key=? AND e.occurred_at=?
 AND i.status=? AND a.status='active' AND a.email_verified_at IS NOT NULL
 ON CONFLICT(recipient_account_id,dedupe_key) DO NOTHING`)
 .bind(crypto.randomUUID(),invited?'request':'information',template,JSON.stringify(payload),event.id,event.id+':'+template,event.now,event.invitationId,event.id,event.kind,event.clubKey,event.now,invited?'pending':'declined')];
}
