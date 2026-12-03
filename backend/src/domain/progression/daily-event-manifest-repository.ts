/** Private isolated durable prospective manifest. Not an XP authority.
 * No scheduler, clock mutation or public route. */
import type {Database} from '../../database.ts';
import {abortUnless} from '../../atomic-guard.ts';
import type {WorldV1} from '../../types.ts';
import {readDailyAdmissionPage} from './daily-event-admission.ts';
import {beginDailyManifest,appendDailyManifestPage,completeDailyManifest,nextDailyBoundary,DAILY_MANIFEST_PAGE_SIZE} from './daily-event-policy.ts';
import {verifyIsolatedDestinationMember} from './natural-event-repository.ts';
import type {NaturalNumericalRules} from './natural-development.ts';
import type {TrainingNumericalRules} from './training-daily.ts';
import {requirePrivateProgressionContext,type ProgressionContext} from './private-progression-context.ts';
type Header={event_id:string;source_revision:number;scope_hash:string;expected_count:number;phase:string;manifest_root:string|null};
type Member={player_id:number;request_hash:string;before_hash:string;after_hash:string;history_hash:string;derived_hash:string;change_count:number;training_freeze_hash:string|null};
const check=(v:unknown,m:string)=>{if(!v)throw Error(m);};
const header=(db:Database,id:string)=>db.prepare('SELECT * FROM progression_daily_events WHERE event_id=?').bind(id).first<Header>();
export async function openIsolatedDailyManifest(db:Database,source:WorldV1,context:ProgressionContext){
 const a=await readDailyAdmissionPage(db,source,context,0,1),b=requirePrivateProgressionContext(context),id=a.boundary.eventId;
 const prior=await header(db,id);
 if(!prior){
  await db.batch([
   db.prepare('INSERT OR IGNORE INTO progression_generation_pins(generation,ruleset_version,draw_key_version,key_check,ruleset_hash) VALUES(?,?,?,?,?)').bind(source.generation,b.rules.version,b.keyVersion,b.keyCheck,b.rulesetHash),
   abortUnless(db,'SELECT 1 FROM progression_generation_pins WHERE generation=? AND ruleset_version=? AND draw_key_version=? AND key_check=? AND ruleset_hash=?',[source.generation,b.rules.version,b.keyVersion,b.keyCheck,b.rulesetHash]),
   db.prepare('INSERT INTO progression_daily_events(event_id,generation,season,day,source_revision,scope_hash,expected_count) VALUES(?,?,?,?,?,?,?)').bind(id,source.generation,a.boundary.target.season,a.boundary.target.day,source.revision,a.scopeHash,a.total)
  ]);
 }
 const stored=await header(db,id);
 check(stored&&stored.source_revision===source.revision&&stored.scope_hash===a.scopeHash&&stored.expected_count===a.total,'conflicting daily manifest header');
 return {eventId:id,expectedCount:a.total};
}
/** Recompute the root from actual immutable rows in bounded keyset pages.
 * SQL independently checks membership, XP, payload, contract and config
 * revision at the final CAS. No caller-provided digest can certify coverage. */
export async function sealIsolatedDailyManifest(db:Database,source:WorldV1,context:ProgressionContext){
 const boundary=nextDailyBoundary(source),id=boundary.eventId,a=await readDailyAdmissionPage(db,source,context,0,1),h=await header(db,id);
 if(!h||h.source_revision!==source.revision||h.scope_hash!==a.scopeHash||h.expected_count!==a.total||!['Pending','Frozen'].includes(h.phase))throw Error('invalid daily manifest header');
 let p=await beginDailyManifest(boundary,h.scope_hash,h.expected_count);
 for(;;){
  const {results}=await db.prepare('SELECT player_id,request_hash,before_hash,after_hash,history_hash,derived_hash,change_count,training_freeze_hash FROM progression_daily_manifest WHERE event_id=? AND player_id>? ORDER BY player_id LIMIT ?').bind(id,p.lastPlayerId,DAILY_MANIFEST_PAGE_SIZE).all<Member>();
  if(!results.length)break;
  p=await appendDailyManifestPage(p,p.lastPlayerId,results.map(m=>({playerId:m.player_id,requestHash:m.request_hash,beforeHash:m.before_hash,afterHash:m.after_hash,historyHash:m.history_hash,derivedHash:m.derived_hash,changeCount:m.change_count,trainingFreezeHash:m.training_freeze_hash})));
 }
 completeDailyManifest(p);
 await db.batch([
  abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM progression_stale_daily_members WHERE event_id=?)',[id]),
  ...(h.phase==='Pending'?[db.prepare("UPDATE progression_daily_events SET phase='Frozen',manifest_root=? WHERE event_id=? AND phase='Pending'").bind(p.root,id)]:[]),
  abortUnless(db,"SELECT 1 FROM progression_daily_events WHERE event_id=? AND phase='Frozen' AND manifest_root=? AND expected_count=?",[id,p.root,p.count])
 ]);
 return {eventId:id,count:p.count,manifestRoot:p.root};
}

/** Before the first isolated write, revalidate every frozen candidate against
 * actual canonical inputs, in bounded keyset pages. No caller-supplied root.
 * The SQL transition repeats exact storage guards; no calendar activation. */
export async function beginIsolatedDailyProcessing(db:Database,source:WorldV1,context:ProgressionContext,rules:NaturalNumericalRules,training:TrainingNumericalRules){
 const id=nextDailyBoundary(source).eventId,h=await header(db,id);
 if(!h||h.source_revision!==source.revision)throw Error('invalid daily processing source');
 if(h.phase==='Processing'){
  const a=await readDailyAdmissionPage(db,source,context,0,1);
  check(a.scopeHash===h.scope_hash&&a.total===h.expected_count,'conflicting daily processing retry');
  return {eventId:id,manifestRoot:h.manifest_root,count:h.expected_count};
 }
 const sealed=await sealIsolatedDailyManifest(db,source,context);
 let last=0,count=0;
 for(;;){
  const {results}=await db.prepare('SELECT player_id FROM progression_daily_manifest WHERE event_id=? AND player_id>? ORDER BY player_id LIMIT ?').bind(id,last,DAILY_MANIFEST_PAGE_SIZE).all<{player_id:number}>();
  if(!results.length)break;
  for(const row of results){await verifyIsolatedDestinationMember(db,row.player_id,source,context,rules,training);last=row.player_id;count++;}
 }
 check(count===sealed.count,'invalid processing coverage');
 await db.batch([
  db.prepare("UPDATE progression_daily_events SET phase='Processing' WHERE event_id=? AND phase='Frozen' AND manifest_root=?").bind(id,sealed.manifestRoot),
  abortUnless(db,"SELECT 1 FROM progression_daily_events WHERE event_id=? AND phase='Processing' AND manifest_root=?",[id,sealed.manifestRoot])
 ]);
 return sealed;
}
