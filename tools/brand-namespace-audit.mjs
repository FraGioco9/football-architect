// Read-only exact-commit inventory. Reports paths, never matching source text.
import {execFileSync,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const rules=[
 // Heuristic semantic candidates, kept distinct from exact lexical symbols.
 ["legacy-mixed-camel-review","(^|[^[:alnum:]_])([fF][aA][A-Z][[:alnum:]_]*|[fF][aA][0-9]+[A-Z][[:alnum:]_]*)([^[:alnum:]_]|$)",false],
 ["legacy-numeric-prefix-review","(^|[^[:alnum:]_])((data-|--)?[fF][aA][0-9]+[-_:][[:alpha:]_][[:alnum:]_-]*|[fF][aA][0-9]+[A-Z][[:alnum:]_]*)([^[:alnum:]_]|$)",false],
 ["legacy-404-namespace-review","(^|[^[:alnum:]_])((data-|--)?f[a]404[-_:][[:alnum:]_-]+|f[a]404[A-Z][[:alnum:]_]*)([^[:alnum:]_]|$)",false],
 ["legacy-split-letter-prefix-review","[\"'`]f[\"'`][[:space:]]*[+][[:space:]]*[\"'`]a([-_:][^\"'`]*|[A-Z][[:alnum:]_]*)?[\"'`]",true],
 ["legacy-brand-array-fragment-review","[\"'`]football[\"'`][[:space:]]*,[[:space:]]*[\"'`]architect[\"'`]",true],
 ["legacy-brand-encoded-separator-review","football(&nbsp;|&#(0*32|0*160);|&#x(0*20|0*a0);|%20|%2d|%5f|\\\\u00(20|a0|2d|5f)|\\\\x(20|a0|2d|5f))+architect",true],
 ["legacy-private-camel-prefix-review","(^|[^[:alnum:]_])__[fF][aA][A-Z0-9][[:alnum:]_]*([^[:alnum:]_]|$)",false],
 ["legacy-brand-separators-review","football[[:space:]_.:/-]*architect",true],
 ["legacy-brand-fragment-review","football[\"'`][[:space:]]*[+][[:space:]]*[\"'`]architect",true],
 ["legacy-prefix-case-review","(^|[^[:alnum:]_])((data-|--|x-)?fa[-_:][[:alnum:]_-]+|fa_[[:alnum:]_]+|__fa_[[:alnum:]_]+__)",true],
 ["legacy-quoted-prefix-review","[\"'`]((data-|--|x-)?fa[-_:]?|football[-_ ]?architect[-_:]?)[\"'`]",true],
 ["legacy-prefix-fragment-review","[\"'`]fa[\"'`][[:space:]]*[+]|[\"'`]fa[-_:][^\"'`]*[\"'`][[:space:]]*[+]|[\"'`]fa[-_:][^`]*[$][{]",true],
 ["legacy-svg-reference-review","(id|href|xlink:href)=[\"']#?fa[-_:]|url\\([\"']?#fa[-_:]",true],
 ["legacy-http-header-review","(^|[^[:alnum:]_])x-fa-[[:alnum:]_-]+",true],
 ['sidebar-first-paint-global-review','(^|[^[:alnum:]_])(fa|fc)Sidebar(Paint|AlignFragment)([^[:alnum:]_]|$)',false],
 ['app-render-language-global-review','(^|[^[:alnum:]_])(fa|fc)AppRenderLanguage([^[:alnum:]_]|$)',false],
 ['app-render-view-global-review','(^|[^[:alnum:]_])(fa|fc)AppRenderView([^[:alnum:]_]|$)',false],
 ['legacy-brand','football[ _-]?architect|architect credits',true],
 ['currency-review','architect credits|\\$ARC|X-FA-ARC|arc-denomination',true],
 ['browser-storage','football-architect:|fa:(admin|player|shell-clock|dev):|fa-nav01-expanded|fa:roster-contracts:v[0-9]+',false],
 ['knockout-match-marker-review','(^|[^[:alnum:]_])(fa|fc)Match(Legs?|Row)([^[:alnum:]_]|$)|data-(fa|fc)-match-(legs?|row)([^[:alnum:]_-]|$)',false],
 ['players-compact-marker-review','(^|[^[:alnum:]_])(fa|fc)Compact([^[:alnum:]_]|$)|data-(fa|fc)-compact',false],
 ['flag-mask-namespace-review','(fa|fc)-flag-rounded-',false],
 ['account-ui-global-review','(^|[^[:alnum:]_])(fa|fc)AccountUI([^[:alnum:]_]|$)',false],
 ['frontend-namespace','(^|[^[:alnum:]_])fa[-_:][[:alnum:]_-]+|(^|[^[:alnum:]_])fa[A-Z][[:alnum:]_]*|data-fa-|--fa-',false],
 ['admin-document-contract-review','(fa|fc):admin-access|(^|[^[:alnum:]_])(fa|fc)Admin(Access|Dropdowns|PermissionsCache|GeneratorOptions)',false],
 ['inbox-namespace-review','(fa|fc):inbox[-:]|(^|[^[:alnum:]_])(fa|fc)InboxNavigation',false],
 ['roster-signal-review','(fa|fc):roster-contracts(:v[0-9]+|-changed)',false],
 ['shell-clock-contract-review','(fa|fc):shell-clock-handoff:v1|(^|[^[:alnum:]_])(fa|fc)ShellClockHint',false],
 ['shell-event-review','(fa|fc):(navigation-change|admin-access|debug-panel-open|club-route-change|profile-route-change)',false],
 ['history-dataset-review','(fa|fc)History(ReadState|Loading|Static|ContentReady)|data-(fa|fc)-history-(first-paint-ready|loading|static|content-ready)',false],
 ['history-player-global-review','(^|[^[:alnum:]_])(fa|fc)HistoryPlayer(Records|UI)([^[:alnum:]_]|$)',false],
 ['fixture-hover-dataset-review','(fa|fc)FixtureHoverSuspended|data-(fa|fc)-fixture-hover-suspended',false],
 ['competition-first-paint-marker-review','data-(fa|fc)-(competition-first-paint-(init|ready)|standings-first-paint-ready)',false],
 ['standings-legend-signature-review','(^|[^[:alnum:]_])(fa|fc)LegendSignature([^[:alnum:]_]|$)|data-(fa|fc)-legend-signature',false],
 ['competition-tabs-restoration-review','(^|[^[:alnum:]_])(fa|fc)TabsRestored([^[:alnum:]_]|$)|data-(fa|fc)-tabs-restored',false],
 ['player-history-scroll-disposal-review','(^|[^[:alnum:]_])(fa|fc)DisposePlayerHistoryScroll([^[:alnum:]_]|$)',false],
 ['competition-first-paint-disposal-review','(^|[^[:alnum:]_])(fa|fc)DisposeCompetitionFirstPaint([^[:alnum:]_]|$)',false],
 ['club-first-paint-contract-review','data-(fa|fc)-club-first-paint|(fa|fc)(ClubRosterPreboot|DisposeClubFirstPaint)',false],
 ['competition-secondary-loading-review','(fa|fc)(Stats|Awards)Loading|data-(fa|fc)-(stats|awards)-loading',false],
 ['competition-content-state-review','(fa|fc)Content(State|Season|Revision)|data-(fa|fc)-content-state',false],
 ['competition-prepaint-shell-review','(fa|fc)CompetitionPrepaint|data-(fa|fc)-competition-(prepaint|shell)',false],
 ['competition-bootstrap-marker-review','data-(fa|fc)-(competition-(selected-panel-first-paint|tabs-scroll-first-paint|preboot)|postseason-first-paint-ready|rewards-first-paint-ready)',false],
 ['competition-fixtures-global-review','(^|[^[:alnum:]_])(fa|fc)Fixtures([^[:alnum:]_]|$)',false],
 ['competition-context-global-review','(^|[^[:alnum:]_])(fa|fc)CompetitionContext(Api)?([^[:alnum:]_]|$)',false],
 ['competition-model-global-review','(^|[^[:alnum:]_])(fa|fc)CompetitionModel([^[:alnum:]_]|$)',false],
 ['competition-rules-global-review','(^|[^[:alnum:]_])(fa|fc)CompetitionRules([^[:alnum:]_]|$)',false],
 ['competition-event-review','(fa|fc):(competition-route-change|competition-context-change|stats-dialog-open|stats-shell-selection|fictional-standings-change)',false],
 ['dev-clock-event-review','(fa|fc):dev-(progress|world-day)-change',false],
 ['world-calendar-clock-global-review','(^|[^[:alnum:]_])(fa|fc)World(CalendarModel|ClockAdapter|State)([^[:alnum:]_]|$)',false],
 ['world-event-review','(fa|fc):(dev-progress-change|dev-world-day-change|source-change|world-invalidated|world-clock-snapshot)',false],
 ['dev-navigation-catalogue-review','(^|[^[:alnum:]_])(fa|fc)DevNavigationCatalogue',false],
 ['dev-navigation-preview-contract-review','(^|[^[:alnum:]_])(fa|fc)NavigationPreview',false],
 ['dev-first-paint-release-review','(^|[^[:alnum:]_])(fa|fc)DebugFirstPaintRelease',false],
 ['dev-calendar-clock-review','(^|[^[:alnum:]_])(fa|fc)DevCalendarClockSnapshot',false],
 ['dev-world-clock-snapshot-review','(^|[^[:alnum:]_])(fa|fc)DevWorldClockSnapshot',false],
 ['dev-club-stats-provider-review','(^|[^[:alnum:]_])(fa|fc)Dev(Club(Fixtures|History)(Published|Snapshot)|StatsProvider)',false],
 ['dev-widget-internal-style-review','(fa|fc)-dev-(panel-in|panel-out|number-wrap|number-spin|number-arrow|disclosure-chevron)',false],
 ['dev-widget-child-style-review','(fa|fc)-dev-(widget-(header|title|section|option|reset|backdrop|close)|select|dropdown-menu)',false],
 ['dev-widget-root-id-review','(fa|fc)-dev-(widget|navigation-preview-options|[^[:space:]]+-number)',false],
 ['stats-dialog-namespace-review','(fa|fc)-(dev-stats-(dialog(-[[:alnum:]_-]+)?|closing)|stats-(dialog|backdrop)-(in|out))',false],
 ['stats-runtime-namespace-review','(^|[^[:alnum:]_])(fa|fc)CompetitionStats|(fa|fc)-dev-stats-expand-placeholder',false],
 ['stats-view-style-review','(fa|fc)-dev-stats([^-[:alnum:]_]|$|-[[:alnum:]_-]+)',false],
 ['stats-history-shared-namespace-review','(fa|fc)-dev-stats-player-portrait|(^|[^[:alnum:]_])(fa|fc)StatsSelectedView|--(fa|fc)-stats-row-height',false],
 ['shell-stats-token-review','--(fa|fc)-(shell-(border|accent)|stats-skeleton-(value-width|player-name|club-name))',false],
 ['shell-clock-search-style-review','(fa|fc)-shell-(date-full|date-short|time|search)([^[:alnum:]_-]|$)',false],
 ['local-history-transfers-token-review','--(fa|fc)-(world-history-(row|header)-height|transfers-value-width)',false],
 ['shared-field-token-review','--(fa|fc)-(field-(hover-bg|hover-border|focus-border|error-color|transition)|dropdown-shadow)',false],
 ['shared-layout-token-review','--(fa|fc)-(text-(body|control|panel-heading)|space-[234]|radius-(control|panel)|control-height-(regular|compact|filter)|tab-width-regular)',false],
 ['domain-css-token-review','--(fa|fc)-(flag-(width|height)|crest-(shield-(shape|fill)|skeleton-fill)|record-heading|bracket-(score-(inset|width)|crest-size)|table-fade-(left|right))',false],
 ['shell-navigation-group-review','(fa|fc)-shell-nav-(group(-title|-items)?|secondary)([^[:alnum:]_-]|$)',false],
 ['shell-structure-review','(fa|fc)-(career-shell|shell-(sidebar(-head)?|workspace|content-scroll|topbar|club|primary|nav|link)|icon|skip-link)([^[:alnum:]_-]|$)',false],
 ['lab-private-test-prefix-review','(fa|fc)-(me01-viewport|action-labs)-',false],
 ['dev-script-marker-review','data-(fa|fc)-dev-(club-summary|preview|stats)',false],
 ['dev-mode-season-review','(fa|fc)(DebugEnabled|DevPreviewMode|DevSeasons|DevCurrentSeason|DevDefaultSeason)|data-(fa|fc)-dev-seasons',false],
 ['dev-first-paint-pending-review','(fa|fc)(DevStandingsPending|DebugPending|DevSeasonTransition)|data-(fa|fc)-(dev-standings-pending|debug-pending|dev-season-transition)',false],
 ['dev-origin-dataset-review','(fa|fc)Dev(App|Site)Origin|data-(fa|fc)-dev-(app|site)-origin',false],
 ['lab-private-route-review','__f[ac]_match_engine__',false],
 ['dev-operator','__fa_dev__|FA_[A-Z][A-Z_]*|fa-preview-source-',false],
 ['security-review','(__Host-)?fa_player|fa-(player|admin)-csrf|X-FA-(Expected-Pool|Source-SHA)|FA-MAIN-PROTECTION',true]
];
const run=(root,args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:32*1024*1024});
const split=text=>text.split('\0').filter(Boolean);
const area=path=>path.startsWith('docs/')?'documentation-review':path.startsWith('tests/')||path.includes('/tests/')?'test-review':path.startsWith('backend/')?'backend-review':path.endsWith('.html')&&!path.startsWith('templates/')?'rendered-html-review':'source-review';
export function inventory(root,ref='HEAD'){
 const head=run(root,['rev-parse','--verify',ref+'^{commit}']).trim();
 if(!/^[a-f0-9]{40}$/.test(head))throw Error('Expected exact commit');
 const paths=split(run(root,['ls-tree','-r','--name-only','-z',head]));
 const groups=[];
 for(const [rule,pattern,ignoreCase] of rules){
  const result=spawnSync('git',['-C',root,'grep','-I','-l','-z','-E',...(ignoreCase?['-i']:[]),'-e',pattern,head,'--'],{encoding:'utf8',maxBuffer:32*1024*1024});
  if(result.error||![0,1].includes(result.status))throw Error('Inventory failed: '+rule);
  const matches=split(result.stdout).map(value=>{
   if(!value.startsWith(head+':'))throw Error('Unexpected Git path');
   const path=value.slice(head.length+1);return {path,area:area(path)};
  });
  groups.push({rule,count:matches.length,matches});
 }
 const filenames=paths.filter(path=>/football[ ._:-]*architect|(^|[\/_-])[fF][aA][-_]|__fa_dev__/i.test(path)||/(^|[\/_.-])[fF][aA][A-Z][A-Za-z0-9_]*(?=[./_-]|$)/.test(path));
 return {head,trackedPaths:paths.length,groups,filenames,classification:'Review candidates only; no automatic renaming or historical/security exclusions.'};
}
// Exact lexical symbol inventory for coordinated producer/consumer changes.
// Only emit matched identifiers and tracked paths, never surrounding source text.
// Non-code identifiers are reported in a separate review scope, never auto-renamed.
// Private camel/numeric browser probes need per-symbol counts, not only broad path hits.
const symbolPattern='\\b__[fF][aA][A-Z0-9][A-Za-z0-9_]*\\b|\\bfa[A-Z][A-Za-z0-9_]*\\b|data-[fF][aA]-[A-Za-z0-9_-]+|--[fF][aA]-[A-Za-z0-9_-]+|\\b[xX]-[fF][aA]-[A-Za-z0-9_-]+|\\b[fF][aA][-:][A-Za-z0-9_:-]+|\\b[fF][aA]_[A-Za-z0-9_]+\\b|\\b__[fF][aA]_[A-Za-z0-9_]+__\\b';
const symbolPathspecs=['js','mjs','cjs','ts','mts','cts','css','html','yml','yaml','py','ps1','sh'].map(ext=>':(glob)**/*.'+ext);
// Keep historical data/documentation candidates separate from live frontend guards.
const nonCodePathspecs=['svg','xml','json','jsonl','sql','toml','md','csv','txt'].map(ext=>':(glob)**/*.'+ext);
export function summarizeIdentifierMatches(output,head,trackedPaths){
 const known=new Set(trackedPaths),symbols=new Map();
 let pos=0;
 while(pos<output.length){
  const sep=output.indexOf('\0',pos),end=output.indexOf('\n',sep+1);
  if(sep<pos||end<sep||!output.startsWith(head+':',pos))throw Error('Malformed identifier inventory');
  const path=output.slice(pos+head.length+1,sep),identifier=output.slice(sep+1,end);
  if(!known.has(path)||!/^(?:__[fF][aA][A-Z0-9][A-Za-z0-9_]*|fa[A-Z][A-Za-z0-9_]*|[xX]-[fF][aA]-[A-Za-z0-9_-]+|(?:data-|--)?[fF][aA][-:][A-Za-z0-9_:-]+|[fF][aA]_[A-Za-z0-9_]+|__[fF][aA]_[A-Za-z0-9_]+__)$/.test(identifier))throw Error('Unexpected identifier inventory record');
  if(!symbols.has(identifier))symbols.set(identifier,new Map());
  const paths=symbols.get(identifier);
  paths.set(path,(paths.get(path)||0)+1);
  pos=end+1;
 }
 return [...symbols.keys()].sort().map(identifier=>{
  const paths=symbols.get(identifier),matches=[...paths.keys()].sort().map(path=>({path,area:area(path),occurrences:paths.get(path)}));
  return {identifier,occurrences:matches.reduce((n,item)=>n+item.occurrences,0),matches};
 });
}
function scopedIdentifierInventory(root,ref,pathspecs){
 const head=run(root,['rev-parse','--verify',ref+'^{commit}']).trim();
 if(!/^[a-f0-9]{40}$/.test(head))throw Error('Expected exact commit');
 const paths=split(run(root,['ls-tree','-r','--name-only','-z',head]));
 const result=spawnSync('git',['-C',root,'grep','-I','-o','-z','-E','-e',symbolPattern,head,'--',...pathspecs],{encoding:'utf8',maxBuffer:32*1024*1024});
 if(result.error||![0,1].includes(result.status))throw Error('Identifier inventory failed');
 return {head,trackedPaths:paths.length,identifiers:summarizeIdentifierMatches(result.stdout,head,paths),classification:'Lexical review candidates, not authorized substitutions or defect counts.'};
}
export function identifierInventory(root,ref='HEAD'){
 return scopedIdentifierInventory(root,ref,symbolPathspecs);
}
export function nonCodeIdentifierInventory(root,ref='HEAD'){
 return scopedIdentifierInventory(root,ref,nonCodePathspecs);
}
// Compact, independently indexed chunks with a digest of the complete record list.
// A missing or clipped log record must be detected, never silently accepted.
export function auditRecordChunks(name,records,limit=900){
 const digest=createHash('sha256').update(JSON.stringify(records)).digest('hex');
 const frame=(start,rows)=>({name,total:records.length,digest,start,records:rows});
 const fits=value=>Buffer.byteLength(JSON.stringify(value),'utf8')<=limit;
 const chunks=[];
 if(records.length===0){
  const empty=frame(0,[]);
  if(!fits(empty))throw Error('Audit chunk exceeds limit: '+name);
  return [empty];
 }
 let start=0,rows=[];
 for(const record of records){
  if(rows.length&&!fits(frame(start,[...rows,record]))){
   chunks.push(frame(start,rows));start+=rows.length;rows=[];
  }
  rows.push(record);
  if(!fits(frame(start,rows)))throw Error('Audit record exceeds limit: '+name);
 }
 if(rows.length)chunks.push(frame(start,rows));
 return chunks;
}
// Verify recovered native log frames independently of the inventory producer.
// Missing, truncated, duplicated, stale-head or corrupted evidence fails closed.
export function verifyAuditLog(log,expectedHead,checkoutRoot){
 const fail=reason=>{throw Error('Invalid brand audit manifest: '+reason);};
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 if(!/^[a-f0-9]{40}$/.test(expectedHead))fail('expected exact commit');
 let begin,end,chunks=0,records=0;
 const groups=new Map();
 for(const line of log.split(/\r?\n/)){
  const marker=line.match(/\bBRAND_AUDIT_V2_(BEGIN|ITEM|END) /);
  if(!marker)continue;
  let value;
  try{value=JSON.parse(line.slice(marker.index+marker[0].length));}catch{fail('malformed frame');}
  if(!value||typeof value!=='object'||Array.isArray(value))fail('invalid frame');
  if(end)fail('frame after END');
  if(marker[1]==='BEGIN'){
   if(begin||value.head!==expectedHead||!['trackedPaths','rules','identifiers','nonCodeIdentifiers','groups'].every(key=>integer(value[key]))||!value.trackedPaths||value.groups!==value.rules+value.identifiers+value.nonCodeIdentifiers+1)fail('BEGIN metadata');
   begin=value;continue;
  }
  if(!begin)fail('frame before BEGIN');
  if(marker[1]==='END'){end=value;continue;}
  const {name,total,digest,start,records:rows}=value;
  if(typeof name!=='string'||! /^(?:filenames|(?:rule|symbol|noncode-symbol):.+)$/.test(name)||!integer(total)||total>begin.trackedPaths||!integer(start)||! /^[a-f0-9]{64}$/.test(digest)||!Array.isArray(rows)||(!rows.length&&total!==0))fail('ITEM metadata');
  let group=groups.get(name);
  if(!group){group={total,digest,rows:[],paths:new Set()};groups.set(name,group);}
  else if(group.rows.length===group.total)fail('duplicate completed group');
  if(group.total!==total||group.digest!==digest||start!==group.rows.length||start+rows.length>total)fail('chunk sequence '+name);
  const lexical=name.startsWith('symbol:')||name.startsWith('noncode-symbol:');
  for(const row of rows){
   const path=lexical&&Array.isArray(row)?row[0]:row;
   if(typeof path!=='string'||!path||group.paths.has(path)||(lexical&&(!Array.isArray(row)||row.length!==2||!integer(row[1])||row[1]===0)))fail('invalid or duplicate path '+name);
   group.paths.add(path);group.rows.push(row);
  }
  chunks++;records+=rows.length;
 }
 if(!begin||!end||end.head!==expectedHead||end.groups!==groups.size||begin.groups!==groups.size||end.chunks!==chunks||end.records!==records)fail('manifest totals');
 const counts={rule:0,symbol:0,'noncode-symbol':0,filenames:0};
 for(const [name,group] of groups){
  counts[name.split(':')[0]]++;
  if(group.rows.length!==group.total||createHash('sha256').update(JSON.stringify(group.rows)).digest('hex')!==group.digest)fail('group completeness or digest '+name);
 }
 if(counts.rule!==begin.rules||counts.symbol!==begin.identifiers||counts['noncode-symbol']!==begin.nonCodeIdentifiers||counts.filenames!==1)fail('group types');
 // Optional independent reconciliation against the exact Git object, not the working tree.
 // A self-consistent log alone cannot prove that the producer omitted no group or path.
 if(checkoutRoot!==undefined){
  const broad=inventory(checkoutRoot,expectedHead),code=identifierInventory(checkoutRoot,expectedHead),nonCode=nonCodeIdentifierInventory(checkoutRoot,expectedHead);
  if([broad,code,nonCode].some(result=>result.head!==expectedHead||result.trackedPaths!==begin.trackedPaths))fail('checkout metadata');
  const expected=new Map(broad.groups.map(item=>['rule:'+item.rule,item.matches.map(match=>match.path).sort()]));
  expected.set('filenames',[...broad.filenames].sort());
  for(const [prefix,result] of [['symbol:',code],['noncode-symbol:',nonCode]]){
   for(const item of result.identifiers)expected.set(prefix+item.identifier,item.matches.map(match=>[match.path,match.occurrences]));
  }
  if(expected.size!==groups.size)fail('checkout group count');
  for(const [name,rows] of expected){
   if(!groups.has(name)||JSON.stringify(groups.get(name).rows)!==JSON.stringify(rows))fail('checkout records '+name);
  }
 }
 return {head:expectedHead,trackedPaths:begin.trackedPaths,groups:groups.size,chunks,records};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv[2]==='--verify-log'){
  const reconcile=process.argv[5]==='--verify-checkout';
  if(process.argv.length!==5&&!(process.argv.length===6&&reconcile))throw Error('Usage: --verify-log <native-log-file> <exact-head> [--verify-checkout]');
  console.log(JSON.stringify(verifyAuditLog(readFileSync(process.argv[3],'utf8'),process.argv[4],reconcile?process.cwd():undefined),null,2));
 }else console.log(JSON.stringify(inventory(process.cwd(),process.argv[2]||'HEAD'),null,2));
}
