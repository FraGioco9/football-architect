import type {Database} from './database.ts';
import {ApiError} from './errors.ts';

const PAGE_SIZE=10;
const categories=['calendar','world','players','economy','permissions','licenses'] as const;
const sourceNames=['operation','permission','license','player-batch','opening-batch','transaction','reward-hold','policy'] as const;
// Explicit classification: unknown historical commands must be reviewed before exposure.
const calendar=['reschedule-admin-event-v1','initialize-admin-events-v2','confirm-admin-event-v1',
 'stage-domestic-calendar-v1','publish-international-calendar-v1','execute-international-draw-v1',
 'start-admin-calendar-v1','advance-admin-calendar-v1','start-season-v1','advance-season-v1'];
const world=['prepare-season-v1','confirm-season-zero-entrants-v1','approve-season-two-v1','prepare-season-two-v2',
 'approve-qualified-season-v1','prepare-qualified-season-v1','archive-season-v2','close-season-v2',
 'reset-world-v1','publish-opening-world-v1'];
const players=['sign-initial-ai-contract-v1','sign-opening-slot-v1'];
const finance=['complete-reward-calendar-v1'];
const literals=(values:readonly string[])=>values.map(v=>"'"+v+"'").join(',');
const invalid=()=>new ApiError(422,'invalid_audit_query');
const safeId=/^[A-Za-z0-9._:-]{1,120}$/;
type Cursor={time:number;source:string;id:string;count:number;finance:number};
export function parseAuditQuery(query:URLSearchParams){
 const keys=['category','operation','from','to','id','cursor','outcome'];
 query.forEach((_v,k)=>{if(!keys.includes(k)||query.getAll(k).length!==1)throw invalid()});
 const category=query.get('category'),operation=query.get('operation'),id=query.get('id'),outcome=query.get('outcome');
 if(category!==null&&!categories.some(v=>v===category))throw invalid();
 if(operation!==null&&!/^[A-Za-z0-9_-]{1,100}$/.test(operation))throw invalid();
 if(id!==null&&!safeId.test(id))throw invalid();
 if(outcome!==null&&outcome!=='completed')throw invalid();
 const timestamp=(v:string|null)=>{
  if(v===null)return null;
  if(!/^[1-9][0-9]{0,11}$/.test(v)||!Number.isSafeInteger(Number(v)))throw invalid();
  return Number(v);
 };
 const from=timestamp(query.get('from')),to=timestamp(query.get('to'));
 if(from!==null&&to!==null&&from>to)throw invalid();
 const raw=query.get('cursor');let cursor:Cursor|null=null;
 if(raw!==null){
  if(raw.length>220)throw invalid();
  const [time,source,recordId,count,financeFlag,...extra]=raw.split('|');
  if(extra.length||!time||!sourceNames.some(s=>s===source)||!safeId.test(recordId??'')||
    !/^[0-9]{1,12}$/.test(count??'')||!['0','1'].includes(financeFlag))throw invalid();
  const seconds=timestamp(time);if(seconds===null)throw invalid();
  cursor={time:seconds,source,id:recordId,count:Number(count),finance:Number(financeFlag)};
 }
 return {category,operation,id,from,to,cursor};
}
export type AuditReader={actorId:string;legacyId:string;sessionDigest:string;csrfDigest:string;now:number};

// No guard writes, raw payloads, account IDs, monetary values, request hashes or keys
// leave this query. The live authorization and the page share a single SQL statement.
// D1 limits compound SELECT terms to five; materialized groups of 5 and 3
// keep the limit bounded without weakening the same-statement permission check.
const auditSql=`
WITH access AS (
 SELECT EXISTS(SELECT 1 FROM economic_finance_permissions f WHERE f.account_id=a.id AND f.capability='read') AS finance
 FROM player_sessions s JOIN player_accounts a ON a.id=s.account_id
 JOIN player_admin_operator_links l ON l.player_account_id=a.id
 JOIN admin_accounts legacy ON legacy.id=l.legacy_admin_account_id
 WHERE a.id=? AND legacy.id=? AND s.token_digest=? AND s.csrf_digest=?
 AND legacy.enabled=1 AND legacy.email_normalized=a.email_normalized
 AND a.status='active' AND a.email_verified_at IS NOT NULL AND a.credential_version=s.credential_version
 AND s.created_at>0 AND s.created_at<=? AND s.last_seen_at>=s.created_at AND s.last_seen_at<=?
 AND s.last_seen_at>? AND s.expires_at>? AND s.expires_at<=s.created_at+2592000
 AND EXISTS(SELECT 1 FROM account_permissions p WHERE p.account_id=a.id AND p.permission='admin.access')
 AND EXISTS(SELECT 1 FROM account_permissions p WHERE p.account_id=a.id AND p.permission='admin.world.read')
), general_events AS MATERIALIZED (
 SELECT 'operation' AS source,o.id AS id,o.created_at AS time,
 CASE WHEN o.command IN (${literals(calendar)}) THEN 'calendar'
 WHEN o.command IN (${literals(world)}) THEN 'world'
 WHEN o.command IN (${literals(players)}) THEN 'players' ELSE 'economy' END AS category,
 o.command AS operation
 FROM admin_operations o CROSS JOIN access a
 WHERE o.command IN (${literals([...calendar,...world,...players])}) OR (a.finance=1 AND o.command IN (${literals(finance)}))
 UNION ALL SELECT 'permission',p.id,p.created_at,'permissions','admin-permission-'||p.action
 FROM account_permission_events p CROSS JOIN access
 UNION ALL SELECT 'license',l.id,l.occurred_at,'licenses','club-license-'||l.action
 FROM club_license_events l CROSS JOIN access
 UNION ALL SELECT 'player-batch',d.id,d.committed_at,'players','generate-players'
 FROM player_generation_drafts d CROSS JOIN access
 WHERE d.status='committed' AND d.committed_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM opening_world_runs o WHERE o.draft_id=d.id)
 UNION ALL SELECT 'opening-batch',o.world_generation||':'||o.batch_index,o.created_at,'world',
 CASE WHEN o.batch_index=-1 THEN 'prepare-opening-world' ELSE 'populate-opening-batch' END
 FROM opening_world_runs o CROSS JOIN access WHERE o.batch_index BETWEEN -1 AND 255
), finance_events AS MATERIALIZED (
 SELECT 'transaction' AS source,t.id AS id,t.occurred_at AS time,'economy' AS category,t.purpose AS operation
 FROM economic_transactions t CROSS JOIN access a WHERE a.finance=1 AND t.actor_kind IN ('admin','system')
 UNION ALL SELECT 'reward-hold',h.id,h.created_at,'economy','reserve-reward-budget'
 FROM economic_holds h CROSS JOIN access a
 WHERE a.finance=1 AND h.purpose='REWARD_BUDGET' AND h.account_id='reserve'
 AND h.actor_id='reward-settlement-v1' AND h.id=h.source_id AND h.id GLOB 'reward-budget:*'
 UNION ALL SELECT 'policy',p.version,p.created_at,'economy','record-economic-policy'
 FROM economic_policy_versions p CROSS JOIN access a WHERE a.finance=1
), events AS MATERIALIZED (
 SELECT * FROM general_events UNION ALL SELECT * FROM finance_events
), filtered AS MATERIALIZED (
 SELECT * FROM events WHERE time>0 AND length(id) BETWEEN 1 AND 120 AND id NOT GLOB '*[^A-Za-z0-9._:-]*'
 AND (? IS NULL OR category=?) AND (? IS NULL OR operation=?) AND (? IS NULL OR id=?)
 AND (? IS NULL OR time>=?) AND (? IS NULL OR time<=?)
), page AS (
 SELECT * FROM filtered WHERE (? IS NULL OR time<? OR (time=? AND (source<? OR (source=? AND id<?))))
 ORDER BY time DESC,source DESC,id DESC LIMIT ${PAGE_SIZE+1}
), metadata AS (SELECT COUNT(*) AS count FROM filtered)
SELECT access.finance,metadata.count,page.source,page.id,page.time,page.category,page.operation,
 player.id AS player_id,json_extract(player.payload_json,'$.first_name') AS player_first_name,
 json_extract(player.payload_json,'$.last_name') AS player_last_name
FROM access CROSS JOIN metadata LEFT JOIN page ON 1=1
LEFT JOIN admin_operations receipt ON page.source='operation' AND page.operation IN (${literals(players)}) AND receipt.id=page.id
LEFT JOIN generated_players player ON player.id=CASE WHEN json_valid(receipt.outcome_json) THEN
 CASE WHEN json_type(receipt.outcome_json,'$.contract.playerId')='integer' THEN json_extract(receipt.outcome_json,'$.contract.playerId') END END
ORDER BY page.time DESC,page.source DESC,page.id DESC
`;
type AuditSqlRow={finance:number;count:number;source:string|null;id:string|null;time:number|null;category:string|null;operation:string|null;player_id:number|null;player_first_name:string|null;player_last_name:string|null};
export async function readAdminAudit(db:Database,reader:AuditReader,query:ReturnType<typeof parseAuditQuery>){
 const {category,operation,id,from,to,cursor}=query;
 const result=await db.prepare(auditSql).bind(reader.actorId,reader.legacyId,reader.sessionDigest,reader.csrfDigest,
 reader.now,reader.now,reader.now-604800,reader.now,
 category,category,operation,operation,id,id,from,from,to,to,
 cursor?.time??null,cursor?.time??null,cursor?.time??null,cursor?.source??null,cursor?.source??null,cursor?.id??null).all<AuditSqlRow>();
 const meta=result.results[0];
 if(!meta)throw new ApiError(403,'permission_denied');
 if(cursor&&(cursor.count!==meta.count||cursor.finance!==meta.finance))throw new ApiError(409,'stale_audit_snapshot');
 const items=result.results.filter(r=>r.source!==null);
 const rows=items.slice(0,PAGE_SIZE).map(r=>{
  // Only public identity fields are projected, never receipt or financial details.
  const first=typeof r.player_first_name==='string'?r.player_first_name.trim():'';
  const last=typeof r.player_last_name==='string'?r.player_last_name.trim():'';
  const player=typeof r.player_id==='number'&&Number.isSafeInteger(r.player_id)&&r.player_id>0&&first&&last?{id:r.player_id,name:first+' '+last}:null;
  return {source:r.source,id:r.id,occurredAt:r.time,category:r.category,operation:r.operation,outcome:'completed' as const,player};
 });
 const last=rows[rows.length-1];
 const nextCursor=items.length>PAGE_SIZE&&last?[last.occurredAt,last.source,last.id,meta.count,meta.finance].join('|'):null;
 return {rows,nextCursor,total:meta.count,finance:meta.finance===1};
}
