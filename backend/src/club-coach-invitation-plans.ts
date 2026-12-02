/** #855: transaction plans only. No HTTP entry point, no execution helper.
 * Every eventual writer must commit guards, domain effects, Inbox delivery and
 * the required economic proof/settlement together. In particular, never
 * execute acceptance effects as a standalone D1 batch. */
import {ApiError} from './errors.ts';
import {hashText} from './auth.ts';
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {abortUnless} from './atomic-guard.ts';
import {coachInvitationCancelledInboxStatements,coachContractInboxStatements} from './inbox.ts';
import {economicAssert,economicReconciliationGuard,postFreshCoachSettlement,walletProvisionStatements} from './economic-ledger.ts';
import {prepareTerminationEvidence,prepareTerminationPosting} from './club-coach-termination-plans.ts';
import {prepareCoachFunding} from './club-coach-funding.ts';
import {assertCoachSalaryImmutable} from './club-coach-amendment-policy.ts';
import {prepareNegotiatedCoachSuccessor} from './club-coach-negotiated-renewal-plans.ts';
import {readClubAuthority,prepareClubCapabilityGuard,clubSessionGuard,type ClubSessionIdentity} from './club-role-authority.ts';
import {COACH_INVITATION_SECONDS,normalizeCoachCandidate,parseCoachTerms,invitationResolution,invitationContractMatches,invalidInvitation,staleInvitation,type InvitationEvidence} from './club-coach-invitation-policy.ts';

const fields='id,club_key,inviter_id,candidate_id,license_version,generation,kind,expected_contract_id,expected_contract_version,initial_seasons,annual_salary_base,auto_renew,created_at,expires_at,status,resolved_at';
const fieldKeys=fields.split(',') as (keyof InvitationEvidence)[];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Incumbent={id:string;club_key:string;coach_id:string;generation:string;version:number;annual_salary_base:number;initial_seasons:number;auto_renew:number;first_payday_tick:number;end_season:number;renewal_disabled_at:number|null};
const incumbentFields='id,club_key,coach_id,generation,version,annual_salary_base,initial_seasons,auto_renew,first_payday_tick,end_season,renewal_disabled_at';
const incumbentKeys=incumbentFields.split(',') as (keyof Incumbent)[];
const unavailable=()=>new ApiError(503,'coach_invitation_unavailable');
const missing=()=>new ApiError(404,'coach_invitation_not_found');
const validTime=(now:number)=>Number.isSafeInteger(now)&&now>0&&Number.isSafeInteger(now+COACH_INVITATION_SECONDS);
function requireKey(key:string){
 if(typeof key!=='string'||!uuid.test(key))throw invalidInvitation();
 return key.toLowerCase();
}
async function requestIdentity(actor:string,key:string,body:unknown){
 const businessKey='coach-invitation:'+await hashText(JSON.stringify([actor,requireKey(key)]));
 return {businessKey,eventId:businessKey,requestHash:await hashText(JSON.stringify(body))};
}
type RequestIdentity=Awaited<ReturnType<typeof requestIdentity>>;
async function replay(db:Database,session:ClubSessionIdentity,identity:RequestIdentity,now:number){
 const rows=await db.batch([clubSessionGuard(db,session,now),db.prepare(
 'SELECT id,actor_id,request_hash,invitation_id,contract_id,kind FROM club_coach_events WHERE business_key=?').bind(identity.businessKey)]);
 const row=rows[1].results[0];
 if(!row)return null;
 if(row.actor_id!==session.actor.id||row.request_hash!==identity.requestHash)throw new ApiError(409,'coach_request_conflict');
 return {invitationId:String(row.invitation_id),contractId:row.contract_id===null?null:String(row.contract_id),kind:String(row.kind)};
}
function event(db:Database,identity:RequestIdentity,row:{clubKey:string;invitationId:string;contractId:string|null;actor:string;kind:string;world:WorldV1;now:number;payload:object}){
 return db.prepare(`INSERT INTO club_coach_events
 (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(identity.eventId,identity.businessKey,identity.requestHash,row.clubKey,row.contractId,
 row.invitationId,row.actor,row.kind,row.world.generation,row.world.seasonNumber,row.world.day,row.now,JSON.stringify(row.payload));
}
function invitationGuard(db:Database,row:InvitationEvidence){
 return abortUnless(db,'SELECT 1 FROM club_coach_invitations WHERE '+fieldKeys.map(k=>k+' IS ?').join(' AND '),fieldKeys.map(k=>row[k]));
}
function licenseGuard(db:Database,row:InvitationEvidence){
 return abortUnless(db,`SELECT 1 FROM club_license_state l JOIN player_accounts a ON a.id=l.account_id
 WHERE l.club_key=? AND l.version=? AND l.account_id=? AND a.status='active' AND a.email_verified_at IS NOT NULL`,
 [row.club_key,row.license_version,row.inviter_id]);
}
function incumbentGuard(db:Database,row:InvitationEvidence){
 return abortUnless(db,`SELECT 1 WHERE
 ((? IS NULL AND NOT EXISTS(SELECT 1 FROM club_coach_contracts WHERE club_key=? AND closed_at IS NULL))
 OR EXISTS(SELECT 1 FROM club_coach_contracts WHERE id=? AND version=? AND club_key=? AND generation=? AND closed_at IS NULL))`,
 [row.expected_contract_id,row.club_key,row.expected_contract_id,row.expected_contract_version,row.club_key,row.generation]);
}
const freeCandidateGuard=(db:Database,id:string)=>abortUnless(db,`SELECT 1 FROM player_accounts a WHERE a.id=?
 AND a.status='active' AND a.email_verified_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM club_license_state l WHERE l.account_id=a.id)
 AND NOT EXISTS(SELECT 1 FROM club_coach_contracts c WHERE c.coach_id=a.id AND c.closed_at IS NULL)`,[id]);

/** Candidate resolution is by current canonical username, then bound to opaque account ID.
 * No check for other pending offers: invitations deliberately reserve no authority. */
export async function prepareCoachInvitation(db:Database,session:ClubSessionIdentity,clubKey:string,username:unknown,termsInput:unknown,key:string,now:number,intent:'appointment'|'renewal'='appointment'){
 if(!validTime(now))throw invalidInvitation();
 const terms=parseCoachTerms(termsInput),candidateName=normalizeCoachCandidate(username);
 assertCoachSalaryImmutable(intent);
 if(!['appointment','renewal'].includes(intent))throw invalidInvitation();
 const identity=await requestIdentity(session.actor.id,key,{command:'invite',clubKey,candidateName,terms,...(intent==='appointment'?{}:{intent})});
 const previous=await replay(db,session,identity,now);
 if(previous)return {replay:previous} as const;
 const proof=await prepareClubCapabilityGuard(db,session,clubKey,'coach-appointment',now);
 const {row,authority}=await readClubAuthority(db,clubKey,now);
 if(authority.formalPresident!==session.actor.id||row.license_version===null)throw staleInvitation();
 const candidate=await db.prepare("SELECT id FROM player_accounts WHERE username=? COLLATE NOCASE AND status='active' AND email_verified_at IS NOT NULL").bind(candidateName).first<{id:string}>();
 if(!candidate||candidate.id===session.actor.id)throw invalidInvitation();
 const renewalGuards:Statement[]=[];
 if(intent==='renewal'){
  const term=await db.prepare('SELECT '+incumbentFields+' FROM club_coach_contracts WHERE club_key=? AND closed_at IS NULL').bind(clubKey).first<Incumbent>();
  if(!term||term.id!==row.contract_id||term.version!==row.contract_version||candidate.id!==term.coach_id||term.generation!==proof.world.generation)throw staleInvitation();
  renewalGuards.push(abortUnless(db,'SELECT 1 FROM club_coach_contracts WHERE closed_at IS NULL AND '+incumbentKeys.map(k=>k+' IS ?').join(' AND '),incumbentKeys.map(k=>term[k])));
 }else if(candidate.id===authority.formalCoach)throw invalidInvitation();
 const pending=await db.prepare('SELECT '+fields+" FROM club_coach_invitations WHERE club_key=? AND status='pending'").bind(clubKey).first<InvitationEvidence>();
 const cleanupGuards:Statement[]=[],cleanupEffects:Statement[]=[];
 if(pending){
  const stale=pending.kind==='amendment'||pending.generation!==proof.world.generation||pending.license_version!==row.license_version||pending.inviter_id!==session.actor.id||
   !invitationContractMatches(pending,row.contract_id,row.contract_version);
  if(!stale&&now<pending.expires_at)throw new ApiError(409,'coach_invitation_pending');
  const kind=now>=pending.expires_at?'expired':'cancelled';
  const cleanupKey='coach-invitation-terminal:'+pending.id;
  const cleanupIdentity={businessKey:cleanupKey,eventId:cleanupKey,requestHash:await hashText(JSON.stringify([pending.id,kind]))};
  cleanupGuards.push(invitationGuard(db,pending));
  cleanupEffects.push(db.prepare('UPDATE club_coach_invitations SET status=?,resolved_at=? WHERE id=?').bind(kind,now,pending.id),
   event(db,cleanupIdentity,{clubKey,invitationId:pending.id,contractId:null,actor:session.actor.id,kind,world:proof.world,now,payload:{reason:kind==='expired'?'timeout':'stale_authority'}}),
   ...coachInvitationCancelledInboxStatements(db,{id:cleanupKey,invitationId:pending.id,clubKey,now,status:kind,recipients:[pending.inviter_id,pending.candidate_id]}));
 }else cleanupGuards.push(abortUnless(db,"SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_invitations WHERE club_key=? AND status='pending')",[clubKey]));
 const invitation:InvitationEvidence={id:crypto.randomUUID(),club_key:clubKey,inviter_id:session.actor.id,candidate_id:candidate.id,
  license_version:row.license_version,generation:proof.world.generation,kind:intent==='renewal'?intent:row.contract_id===null?'appointment':'replacement',
  expected_contract_id:row.contract_id,expected_contract_version:row.contract_version,initial_seasons:terms.initialSeasons,
  annual_salary_base:terms.annualSalaryBase,auto_renew:Number(terms.autoRenew),created_at:now,expires_at:now+COACH_INVITATION_SECONDS,status:'pending',resolved_at:null};
 const guards=[...proof.guards,licenseGuard(db,invitation),incumbentGuard(db,invitation),
  abortUnless(db,"SELECT 1 FROM player_accounts WHERE id=? AND username=? COLLATE NOCASE AND status='active' AND email_verified_at IS NOT NULL",[candidate.id,candidateName]),
  ...renewalGuards,...cleanupGuards];
 const effects=[...cleanupEffects,db.prepare('INSERT INTO club_coach_invitations('+fields+') VALUES('+fieldKeys.map(()=>'?').join(',')+')').bind(...fieldKeys.map(k=>invitation[k])),
  event(db,identity,{clubKey,invitationId:invitation.id,contractId:null,actor:session.actor.id,kind:'invited',world:proof.world,now,payload:{kind:invitation.kind}})];
 return {replay:null,world:proof.world,invitation,guards,effects,eventId:identity.eventId} as const;
}

/** Resolution plans use immutable terms and both parties' exact authority.
 * Acceptance is a composition only; never execute without the returned
 * positive journal posting (if present), guards and source-bound notices. */
export async function prepareCoachInvitationResolution(db:Database,session:ClubSessionIdentity,invitationId:string,action:'accept'|'decline'|'cancel',key:string,now:number){
 if(!validTime(now)||!uuid.test(invitationId)||!['accept','decline','cancel'].includes(action))throw invalidInvitation();
 const identity=await requestIdentity(session.actor.id,key,{command:action,invitationId});
 const previous=await replay(db,session,identity,now);
 if(previous)return {replay:previous} as const;
 const invitation=await db.prepare('SELECT '+fields+' FROM club_coach_invitations WHERE id=?').bind(invitationId).first<InvitationEvidence>();
 if(!invitation)throw missing();
 const status=invitationResolution(invitation,session.actor.id,action,now);
 if(action==='accept')assertCoachSalaryImmutable(invitation.kind);
 const {world,row,membership}=await readClubAuthority(db,invitation.club_key,now);
 if(world.generation!==invitation.generation||row.license_account!==invitation.inviter_id||row.license_version!==invitation.license_version||
  !invitationContractMatches(invitation,row.contract_id,row.contract_version))throw staleInvitation();
 const guards=[clubSessionGuard(db,session,now),...membership,invitationGuard(db,invitation),licenseGuard(db,invitation),incumbentGuard(db,invitation)];
 const effects=[db.prepare('UPDATE club_coach_invitations SET status=?,resolved_at=? WHERE id=?').bind(status,now,invitation.id)];
 let contractId:string|null=null;
 let posting:Awaited<ReturnType<typeof prepareTerminationPosting>>['posting']=null;
 let postingBoundary:number|null=null;
 if(action==='accept'){
  if(invitation.kind==='renewal'){
   const successor=await prepareNegotiatedCoachSuccessor(db,world,invitation,now);
   guards.push(...successor.guards);
   effects.push(...successor.effects,event(db,identity,{clubKey:invitation.club_key,invitationId:invitation.id,contractId:successor.contractId,actor:session.actor.id,kind:'accepted',world,now,payload:{kind:'renewal',previousContractId:invitation.expected_contract_id,startSeason:successor.terms.startSeason}}));
   return {replay:null,world,invitation,contractId:successor.contractId,posting:null,requiresEconomicProof:true,guards,effects,eventId:identity.eventId} as const;
  }
  if(!['appointment','replacement'].includes(invitation.kind))throw unavailable();
  if(world.phase!=='active'&&world.phase!=='unstarted')throw unavailable();
  // Same-day appointments and replacements consume the exact
  // guarded club cutoff. An in-progress settlement rejects any mutation.
  guards.push(freeCandidateGuard(db,invitation.candidate_id));
  const terms=parseCoachTerms({initialSeasons:invitation.initial_seasons,annualSalaryBase:invitation.annual_salary_base,autoRenew:invitation.auto_renew===1});
  if(![0,1].includes(invitation.auto_renew))throw unavailable();
  const season=Math.max(1,world.seasonNumber),day=Math.max(1,world.day);
  let immediateDebitBase=0;
  let incumbent:Incumbent|null=null;
  let incumbentCutoff:null|'before'|'after'=null;
  if(invitation.kind!=='appointment'){
   incumbent=await db.prepare('SELECT '+incumbentFields+' FROM club_coach_contracts WHERE id=? AND closed_at IS NULL').bind(invitation.expected_contract_id).first<Incumbent>();
   if(!incumbent||incumbent.version!==invitation.expected_contract_version||incumbent.club_key!==invitation.club_key||incumbent.generation!==world.generation)throw staleInvitation();
   guards.push(abortUnless(db,'SELECT 1 FROM club_coach_contracts WHERE closed_at IS NULL AND '+incumbentKeys.map(k=>k+' IS ?').join(' AND '),incumbentKeys.map(k=>incumbent![k])));
   const evidence=await prepareTerminationEvidence(db,world,incumbent);
   guards.push(...evidence.guards);
   incumbentCutoff=evidence.cutoff;
   if(invitation.kind==='replacement'){
    if(incumbent.coach_id===invitation.candidate_id)throw staleInvitation();
    immediateDebitBase=evidence.amounts.dismissalBase;
    const replacedId='coach-replaced:'+invitation.id;
    const payload={contractVersion:incumbent.version,amountBase:immediateDebitBase,nextUnsettledTick:evidence.amounts.nextUnsettledTick,paydayCutoff:evidence.cutoff};
    const settlement=await prepareTerminationPosting(db,world,incumbent,replacedId,'dismissal',immediateDebitBase,now);
    posting=settlement.posting;
    guards.push(...settlement.guards);
    effects.push(event(db,{eventId:replacedId,businessKey:replacedId,requestHash:await hashText(JSON.stringify([invitation.id,payload]))},{clubKey:invitation.club_key,invitationId:invitation.id,contractId:incumbent.id,actor:session.actor.id,kind:'replaced',world,now,payload}));
    if(posting)postingBoundary=effects.length;
    effects.push(...settlement.receiptEffects,
     db.prepare("UPDATE club_coach_contracts SET version=version+1,closed_at=?,close_reason='replaced' WHERE id=? AND version=? AND closed_at IS NULL").bind(now,incumbent.id,incumbent.version));
   }
  }
  contractId=crypto.randomUUID();
  const funding=await prepareCoachFunding(db,world,invitation.club_key,{expectedIncumbentId:incumbent?.id??null,immediateDebitBase,
   nextCoach:{id:contractId!,startSeason:season,startDay:day,endSeason:season+terms.initialSeasons-1,annualSalaryBase:terms.annualSalaryBase}});
  if(incumbent&&funding.cutoff!==incumbentCutoff)throw staleInvitation();
  guards.push(...funding.guards);
  const firstPaydayTick=funding.firstPaydayTick;
  effects.push(db.prepare(`INSERT INTO club_coach_contracts
   (id,club_key,coach_id,invitation_id,generation,signed_at,start_season,start_day,first_payday_tick,initial_seasons,end_season,annual_salary_base,auto_renew)
   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(contractId,invitation.club_key,invitation.candidate_id,invitation.id,world.generation,now,season,day,firstPaydayTick,
   terms.initialSeasons,season+terms.initialSeasons-1,terms.annualSalaryBase,Number(terms.autoRenew)),
   db.prepare(`INSERT INTO account_game_activity(account_id,last_access_at) VALUES(?,?)
   ON CONFLICT(account_id) DO UPDATE SET last_access_at=MAX(last_access_at,excluded.last_access_at)`).bind(invitation.candidate_id,now));
 }
 effects.push(event(db,identity,{clubKey:invitation.club_key,invitationId:invitation.id,contractId,actor:session.actor.id,kind:status,world,now,payload:{}}));
 // All economic acceptance effects remain unwired until journal purpose
 // support, final cutoff and notice integration are certified together.
 if(posting){
  if(postingBoundary===null||postingBoundary<1||postingBoundary>=effects.length)throw unavailable();
  return {replay:null,world,invitation,contractId,posting,requiresEconomicProof:true,guards,
   effects:[] as Statement[],beforePosting:effects.slice(0,postingBoundary),afterPosting:effects.slice(postingBoundary),eventId:identity.eventId} as const;
 }
 return {replay:null,world,invitation,contractId,posting:null,requiresEconomicProof:action==='accept',guards,effects,eventId:identity.eventId} as const;
}

/** New-term immutable acceptance proof. Historical replay intentionally
 * does not depend on today's salary, custody or an open contract; later lawful
 * renewals and exits must not erase the original signed receipt. */
const acceptedNewTermSql=`SELECT e.contract_id AS contractId,i.kind AS invitationKind
 FROM club_coach_events e JOIN club_coach_invitations i ON i.id=e.invitation_id
 JOIN club_coach_contracts c ON c.id=e.contract_id AND c.invitation_id=i.id
 WHERE e.id=? AND e.business_key=? AND e.request_hash=? AND e.actor_id=?
 AND e.kind='accepted' AND i.id=? AND i.kind IN ('appointment','replacement','renewal') AND i.status='accepted'
 AND i.candidate_id=e.actor_id AND i.resolved_at=e.occurred_at AND c.signed_at=i.resolved_at
 AND e.club_key=i.club_key AND c.club_key=i.club_key AND c.coach_id=i.candidate_id
 AND e.generation=i.generation AND c.generation=i.generation
 AND c.initial_seasons=i.initial_seasons AND c.auto_renew=i.auto_renew AND c.annual_salary_base=i.annual_salary_base`;
// Keep the common receipt and each kind's proof in independent SQL
// statements in the same batch. D1 caps expression trees at depth 100.
// Do not expand both verified ledger views into an OR in a world-state
// insert guard (which also compiles unrelated world triggers).
function acceptedKindGuards(db:Database,kind:unknown,invitationId:string,contractId:string,eventId:string):Statement[]{
 if(kind==='appointment')return [];
 if(kind==='replacement')return [
  economicAssert(db,`SELECT 1 FROM club_coach_invitations i
   JOIN club_coach_events e ON e.id=? AND e.invitation_id=i.id
   JOIN club_coach_contracts c ON c.id=e.contract_id
   JOIN club_coach_events x ON x.id='coach-replaced:'||i.id AND x.invitation_id=i.id
   JOIN club_coach_contracts prior ON prior.id=i.expected_contract_id AND prior.id=x.contract_id
   WHERE i.id=? AND i.kind='replacement' AND c.id=? AND x.kind='replaced'
   AND x.actor_id=i.candidate_id AND x.club_key=i.club_key AND x.generation=i.generation
   AND x.occurred_at=i.resolved_at AND x.season=e.season AND x.day=e.day
   AND prior.club_key=i.club_key AND prior.generation=i.generation AND prior.coach_id<>c.coach_id
   AND prior.closed_at=i.resolved_at AND prior.close_reason='replaced' AND prior.version=i.expected_contract_version+1
   AND json_extract(x.payload_json,'$.contractVersion')=i.expected_contract_version`,[eventId,invitationId,contractId]),
  economicAssert(db,`SELECT 1 FROM club_coach_invitations i
   JOIN club_coach_verified_terminations v ON v.event_id='coach-replaced:'||i.id AND v.contract_id=i.expected_contract_id
   JOIN club_coach_settlements s ON s.id=v.id AND s.kind='dismissal'
   JOIN club_coach_exit_obligations o ON o.receipt_id=v.id AND o.contract_id=v.contract_id
   JOIN club_coach_contracts prior ON prior.id=o.contract_id AND prior.closed_at=o.closed_at AND prior.close_reason=o.close_reason
   WHERE i.id=? AND s.id='coach-termination:'||prior.id
   AND (s.amount_base=0 OR EXISTS(SELECT 1 FROM club_coach_journal_obligations j
    WHERE j.receipt_id=v.id AND j.transaction_id=v.transaction_id))`,[invitationId])
 ];
 if(kind==='renewal')return [
  economicAssert(db,`SELECT 1 FROM club_coach_invitations i
   JOIN club_coach_events e ON e.id=? AND e.invitation_id=i.id
   JOIN club_coach_contracts c ON c.id=e.contract_id
   JOIN club_coach_contracts prior ON prior.id=i.expected_contract_id
   JOIN club_coach_events x ON x.contract_id=prior.id AND x.kind='contract_expired'
   WHERE i.id=? AND i.kind='renewal' AND c.id=?
   AND prior.club_key=i.club_key AND prior.coach_id=i.candidate_id AND prior.generation=i.generation
   AND prior.close_reason='expired' AND prior.closed_at=i.resolved_at
   AND prior.version IN (i.expected_contract_version+1,i.expected_contract_version+2)
   AND x.actor_id='system:coach-boundary' AND x.generation=i.generation AND x.club_key=i.club_key
   AND x.season=prior.end_season AND x.day=56 AND x.occurred_at=prior.closed_at
   AND json_extract(x.payload_json,'$.previousVersion')=prior.version-1
   AND json_extract(x.payload_json,'$.endSeason')=prior.end_season
   AND e.season=x.season AND e.day=56 AND json_extract(e.payload_json,'$.kind')='renewal'
   AND json_extract(e.payload_json,'$.previousContractId')=prior.id AND json_extract(e.payload_json,'$.startSeason')=c.start_season
   AND c.start_season=prior.end_season+1 AND c.start_day=1 AND c.first_payday_tick=prior.end_season*56+28`,[eventId,invitationId,contractId]),
  economicAssert(db,`SELECT 1 FROM club_coach_invitations i JOIN club_coach_contracts prior ON prior.id=i.expected_contract_id
   WHERE i.id=? AND (prior.first_payday_tick>prior.end_season*56 OR EXISTS(
    SELECT 1 FROM club_coach_verified_paydays v WHERE v.contract_id=prior.id
     AND v.generation=prior.generation AND v.season=prior.end_season AND v.day=56))
   AND NOT EXISTS(SELECT 1 FROM club_coach_settlements s WHERE s.contract_id=prior.id AND s.kind IN ('dismissal','resignation'))`,[invitationId])
 ];
 throw staleInvitation();
}
/** Internal new-term command; the HTTP adapter is deliberately not wired.
 * Appointment and replacement share session-bound admission and immutable
 * acceptance proof. A replacement must also prove the incumbent's exact
 * settlement and closure, including a zero receipt when appropriate.
 * Negotiated renewal requires genuine natural expiry and verified final payday. */
export async function executeCoachNewTermAcceptance(db:Database,session:ClubSessionIdentity,invitationId:string,key:string,now:number){
 if(!validTime(now)||typeof invitationId!=='string'||!uuid.test(invitationId))throw invalidInvitation();
 const identity=await requestIdentity(session.actor.id,key,{command:'accept',invitationId});
 const args=[identity.eventId,identity.businessKey,identity.requestHash,session.actor.id,invitationId];
 const previous=async()=>{
  const existing=await replay(db,session,identity,now);
  if(!existing)return null;
  if(existing.kind!=='accepted'||existing.invitationId!==invitationId||!existing.contractId)throw staleInvitation();
  const proof=await db.batch([clubSessionGuard(db,session,now),db.prepare(acceptedNewTermSql).bind(...args)]);
  if(proof[1].results.length!==1||proof[1].results[0].contractId!==existing.contractId)throw staleInvitation();
  const kind=proof[1].results[0].invitationKind;
  await db.batch([clubSessionGuard(db,session,now),economicAssert(db,acceptedNewTermSql+' AND i.kind=? AND c.id=?',[...args,kind,existing.contractId]),...acceptedKindGuards(db,kind,invitationId,existing.contractId,identity.eventId)]);
  return existing;
 };
 try{
  const prior=await previous();if(prior)return prior;
  const plan=await prepareCoachInvitationResolution(db,session,invitationId,'accept',key,now);
  if(plan.replay){const again=await previous();if(!again)throw staleInvitation();return again;}
  if(!['appointment','replacement','renewal'].includes(plan.invitation.kind)||!plan.requiresEconomicProof||!plan.contractId)throw staleInvitation();
  if(plan.invitation.kind!=='replacement'&&plan.posting)throw staleInvitation();
  const c=plan.contractId,i=plan.invitation;
  const freshProof=economicAssert(db,acceptedNewTermSql+
   " AND i.kind=? AND c.id=? AND c.closed_at IS NULL AND c.version=1 AND c.annual_salary_base=i.annual_salary_base AND c.end_season=c.start_season+i.initial_seasons-1",
   [...args,i.kind,c]);
  // A positive newly signed wage must have its existing or newly provisioned
  // wallet before the same acceptance batch commits. No journal issuance,
  // grant, separate transaction or mutation of the agreed salary.
  const effects:Statement[]=[...(i.annual_salary_base>0?walletProvisionStatements(db,i.candidate_id,now):[]),freshProof,...acceptedKindGuards(db,i.kind,invitationId,c,identity.eventId),
   ...coachContractInboxStatements(db,c,i.club_key,[{id:plan.eventId,kind:'accepted',occurredAt:now}],now)];
  if(i.kind==='replacement'){
   if(!i.expected_contract_id)throw staleInvitation();
   effects.push(...coachContractInboxStatements(db,i.expected_contract_id,i.club_key,
    [{id:'coach-replaced:'+i.id,kind:'replaced',occurredAt:now}],now));
  }
  effects.push(economicReconciliationGuard(db));
  if(plan.posting){
   if(i.kind!=='replacement'||plan.posting.contractId!==i.expected_contract_id||
    plan.posting.eventId!=='coach-replaced:'+i.id||plan.posting.purpose!=='COACH_DISMISSAL'||
    !('beforePosting' in plan)||!plan.beforePosting?.length||!plan.afterPosting?.length)throw staleInvitation();
   await postFreshCoachSettlement(db,plan.posting,{actorId:session.actor.id,configVersion:plan.posting.configVersion},
    {access:[clubSessionGuard(db,session,now)],preconditions:plan.guards,
     beforePosting:plan.beforePosting,afterPosting:[...plan.afterPosting,...effects]},now);
  }else await db.batch([...plan.guards,...plan.effects,...effects]);
  return {invitationId,contractId:c,kind:'accepted'};
 }catch(error){
  const prior=await previous();if(prior)return prior;
  throw error;
 }
}
