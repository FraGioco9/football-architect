import test from 'node:test';
import assert from 'node:assert/strict';
import {ARC_DENOMINATION,MAX_BASE_FOR_PUBLIC_ARC,baseToArc,arcToBaseExact,nullableBaseToArc,arcRangeToBase} from '../assets/arc-denomination.mjs';
import {PUBLIC_CURRENCY,formatExactCc,formatCompactCc} from '../assets/cc-amount-format.mjs';

test('explicit denomination, exact signed round trips and baseline totals',()=>{
 assert.equal(ARC_DENOMINATION.arcPerBase,1000);
 assert.equal(Object.isFrozen(ARC_DENOMINATION),true);
 for(const base of [0,1,-1,20,40,752368,6198061,2400000,-4320000,10**12,MAX_BASE_FOR_PUBLIC_ARC,-MAX_BASE_FOR_PUBLIC_ARC]){
  assert.equal(arcToBaseExact(baseToArc(base)),base);
 }
 assert.equal(baseToArc(752368),752368000);
 assert.equal(baseToArc(6198061),6198061000);
 assert.equal(baseToArc(2400000),2400000000);
 assert.equal(baseToArc(-4320000),-4320000000);
 assert.equal(nullableBaseToArc(null),null);
 assert.equal(nullableBaseToArc(10),10000);
 assert.equal(Object.is(baseToArc(-0),0),true);
});

test('invalid, unsafe or nonrepresentable financial input fails closed',()=>{
 for(const value of [undefined,null,'1000',NaN,Infinity,1.2,Number.MAX_SAFE_INTEGER+1]){
  assert.throws(()=>baseToArc(value),RangeError);
  assert.throws(()=>arcToBaseExact(value),RangeError);
 }
 for(const value of [1,-1,999,-1001,1001])assert.throws(()=>arcToBaseExact(value),/arc_precision_not_supported/);
 for(const value of [MAX_BASE_FOR_PUBLIC_ARC+1,-MAX_BASE_FOR_PUBLIC_ARC-1])assert.throws(()=>baseToArc(value),/arc_conversion_overflow/);
 assert.throws(()=>nullableBaseToArc(undefined),RangeError);
});

test('inclusive public filter bounds preserve exact integer membership',()=>{
 assert.deepEqual(arcRangeToBase(),{min:undefined,max:undefined,empty:false});
 assert.deepEqual(arcRangeToBase(1001,3000),{min:2,max:3,empty:false});
 assert.deepEqual(arcRangeToBase(1001,1999),{min:2,max:1,empty:true});
 assert.deepEqual(arcRangeToBase(0,999),{min:0,max:0,empty:false});
 assert.deepEqual(arcRangeToBase(undefined,1999),{min:undefined,max:1,empty:false});
 assert.deepEqual(arcRangeToBase(1001),{min:2,max:undefined,empty:false});
 assert.deepEqual(arcRangeToBase(Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER),{min:MAX_BASE_FOR_PUBLIC_ARC+1,max:MAX_BASE_FOR_PUBLIC_ARC,empty:true});
 for(const [min,max] of [[-1,1000],[1001,1000],[null,1000],[1.5,1000],[0,Infinity]])assert.throws(()=>arcRangeToBase(min,max),RangeError);
});

test('old rounding first, then conversion: both paydays and full annual wage',()=>{
 const wage=101;
 const first=Math.floor(wage*28/56);
 const second=wage-first;
 assert.equal(baseToArc(first),50000);
 assert.equal(baseToArc(second),51000);
 assert.equal(baseToArc(first)+baseToArc(second),baseToArc(wage));
 assert.notEqual(Math.floor(baseToArc(wage)/2),baseToArc(first));
});

test('compact formatter is explicit, signed, threshold-aware and not a multiplier',()=>{
 for(const [n,out] of [[0,'0'],[999,'999'],[1000,'1K'],[100000,'100K'],[125500,'125.5K'],[999994,'999.99K'],[999995,'1M'],[1000000,'1M'],[1005000,'1.01M'],[999995000,'1B'],[2400000000,'2.4B'],[-125500,'-125.5K']]){
  assert.equal(formatCompactCc(n),out+' $CC');
 }
 assert.equal(formatExactCc(125500),'125,500 $CC');
 assert.equal(formatExactCc(-125500),'-125,500 $CC');
 assert.equal(formatCompactCc(baseToArc(100)),'100K $CC');
 assert.equal(formatCompactCc(100),'100 $CC');
 for(const value of [null,undefined,'1000',NaN,Infinity,1.2,Number.MAX_SAFE_INTEGER+1]){
  assert.equal(formatCompactCc(value),'—');
  assert.equal(formatExactCc(value),'—');
 }
});

test('all five locale suffixes and decimal separators; regional aliases',()=>{
 const expected={
 en:['100K','1.25M','2.4B'],
 it:['100 mila','1,25 mln','2,4 mld'],
 de:['100 Tsd.','1,25 Mio.','2,4 Mrd.'],
 es:['100 mil','1,25 M','2,4 mil M'],
 fr:['100 k','1,25 M','2,4 Md'],
 };
 for(const [locale,amounts] of Object.entries(expected)){
  [100000,1250000,2400000000].forEach((value,i)=>assert.equal(formatCompactCc(value,locale),amounts[i]+' $CC'));
  assert.equal(formatExactCc(1234567,locale),new Intl.NumberFormat(locale,{maximumFractionDigits:0,useGrouping:true}).format(1234567)+' $CC');
 }
 assert.equal(formatCompactCc(1250000,'it-IT'),'1,25 mln $CC');
 assert.equal(formatCompactCc(1250000,'unknown'),'1.25M $CC');
});

test('public currency branding is immutable and independent of denomination',()=>{
 assert.deepEqual(PUBLIC_CURRENCY,{name:'Conductor Credits',symbol:'$CC'});
 assert.ok(Object.isFrozen(PUBLIC_CURRENCY));
 assert.equal(baseToArc(101),101000);
 assert.equal(arcToBaseExact(101000),101);
 for(const locale of ['en','de','es','fr','it']){
  const expected=new Intl.NumberFormat(locale,{maximumFractionDigits:0,useGrouping:true}).format(-101000)+' $CC';
  assert.equal(formatExactCc(-101000,locale),expected);
 }
});

test('CC transport projects only explicit fields, preserves evidence and rejects scaled input',async()=>{
 const {projectCcPlayers,projectCcDetail,projectCcContractQuote,projectCcEconomyLedger,projectCcEconomySummary}=await import('../backend/src/cc-read-projection.mjs');
 const base={players:[{id:7,market_value_arc:123},{id:8,market_value_arc:null}],count:2};
 const snapshot=JSON.stringify(base);
 const expected={ccDenomination:'cc-denomination-v2',players:[{id:7,market_value_cc:123000},{id:8,market_value_cc:null}],count:2};
 assert.deepEqual(projectCcPlayers(base),expected);
 assert.equal(JSON.stringify(base),snapshot);
 assert.deepEqual(projectCcDetail({player:base.players[0],contract:{salaryPerSeasonArc:101,paidThisSeasonArc:50,status:'signed'},representation:{id:'agent'}}),{player:{id:7,market_value_cc:123000},contract:{salaryPerSeasonCc:101000,paidThisSeasonCc:50000,status:'signed'},representation:{id:'agent'}});
 assert.deepEqual(projectCcContractQuote({minimumArc:40,annualSalaryArc:null,quoteHash:'immutable'}),{ccDenomination:'cc-denomination-v2',minimumCc:40000,annualSalaryCc:null,quoteHash:'immutable'});
 assert.deepEqual(projectCcEconomyLedger({rows:[{amountArc:'-1',purpose:'ARC_ACQUISITION',hash:'immutable'}]}),{ccDenomination:'cc-denomination-v2',rows:[{amountCc:'-1000',purpose:'ARC_ACQUISITION',hash:'immutable'}]});
 const summary=projectCcEconomySummary({accounts:[{balanceArc:'-1',heldArc:'0',availableArc:null}],genesis:{plannedArc:'1'},rewards:{rows:[{forecastArc:'1',creditedArc:null}]},payroll:{rows:[{earnedArc:'1',paidArc:'0',arrearsArc:'0'}]}});
 assert.deepEqual(summary.accounts,[{balanceCc:'-1000',heldCc:'0',availableCc:null}]);
 assert.deepEqual(summary.payroll.rows,[{earnedCc:'1000',paidCc:'0',arrearsCc:'0'}]);
 assert.throws(()=>projectCcPlayers(expected));
 assert.throws(()=>projectCcPlayers({...base,arcDenomination:'arc-denomination-v2'}));
 assert.throws(()=>projectCcPlayers({...base,players:[{market_value_arc:1,market_value_cc:1000}]}));
 const {parsePublicPlayerQuery}=await import('../backend/src/public-players-filters.mjs');
 assert.deepEqual(parsePublicPlayerQuery('?denomination=cc2&sort=market_value_cc&valueMin=1001'),{page:1,filters:{sort:'market_value_arc',order:'desc',valueMin:1001},denomination:'cc2'});
 for(const q of ['?denomination=cc2&denomination=arc2','?denomination=cc2&sort=market_value_arc','?sort=market_value_cc','?denomination=%63c2'])assert.throws(()=>parsePublicPlayerQuery(q));
});

test('#891 canonical CC denomination is numerically identical to the legacy transport',async()=>{
 const {CC_DENOMINATION,MAX_BASE_FOR_PUBLIC_CC,baseToCc,ccToBaseExact,nullableBaseToCc,ccRangeToBase}=await import('../assets/cc-denomination.mjs');
 assert.deepEqual(CC_DENOMINATION,{version:'cc-denomination-v2',baseVersion:'cc-base-v1',ccPerBase:1000});
 assert.ok(Object.isFrozen(CC_DENOMINATION));
 assert.equal(MAX_BASE_FOR_PUBLIC_CC,MAX_BASE_FOR_PUBLIC_ARC);
 for(const value of [0,1,-1,101,374604,377764,752368,6198061,2400000,-4320000,MAX_BASE_FOR_PUBLIC_CC,-MAX_BASE_FOR_PUBLIC_CC]){
  assert.equal(baseToCc(value),baseToArc(value));
  assert.equal(ccToBaseExact(baseToCc(value)),value);
 }
 assert.equal(nullableBaseToCc(null),null);
 for(const [min,max] of [[undefined,undefined],[1001,1999],[1001,3000],[0,999],[undefined,1999],[1001,undefined],[Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER]])assert.deepEqual(ccRangeToBase(min,max),arcRangeToBase(min,max));
 assert.throws(()=>baseToCc(MAX_BASE_FOR_PUBLIC_CC+1),/cc_conversion_overflow/);
 assert.throws(()=>baseToArc(MAX_BASE_FOR_PUBLIC_ARC+1),/arc_conversion_overflow/);
 assert.throws(()=>ccToBaseExact(1001),/cc_precision_not_supported/);
 assert.throws(()=>arcToBaseExact(1001),/arc_precision_not_supported/);
});

test('#891 CC endpoints project canonical base amounts directly and reject marked data',async()=>{
 const p=await import('../backend/src/cc-read-projection.mjs');
 const list={count:2,players:[{id:1,market_value_arc:123},{id:2,market_value_arc:null}]};
 assert.deepEqual(p.projectCcPlayers(list),{count:2,players:[{id:1,market_value_cc:123000},{id:2,market_value_cc:null}],ccDenomination:'cc-denomination-v2'});
 assert.equal(list.players[0].market_value_arc,123);
 for(const marked of [{...list,arcDenomination:'arc-denomination-v2'},{...list,ccDenomination:'cc-denomination-v2'}])assert.throws(()=>p.projectCcPlayers(marked));
 assert.deepEqual(p.projectCcDetail({player:list.players[0],contract:{status:'free_agent'},representation:null}),{player:{id:1,market_value_cc:123000},contract:{status:'free_agent'},representation:null});
 assert.deepEqual(p.projectCcDetail({player:list.players[0],contract:{status:'signed',salaryPerSeasonArc:101,paidThisSeasonArc:50},representation:{id:'agent'}}).contract,{status:'signed',salaryPerSeasonCc:101000,paidThisSeasonCc:50000});
 assert.deepEqual(p.projectCcContractList({players:[{id:1,contract:{annualSalaryArc:125}},{id:2,contract:null}]}).players,[{id:1,contract:{annualSalaryCc:125000}},{id:2,contract:null}]);
 assert.deepEqual(p.projectCcRosterContracts({players:[{...list.players[0],contract:{currentSeasonalSalaryArc:125}}]}).players,[{id:1,market_value_cc:123000,contract:{currentSeasonalSalaryCc:125000}}]);
 assert.deepEqual(p.projectCcContractQuote({minimumArc:40,annualSalaryArc:125,quoteHash:'immutable'}),{minimumCc:40000,annualSalaryCc:125000,quoteHash:'immutable',ccDenomination:'cc-denomination-v2'});
 assert.deepEqual(p.projectCcDraft({candidates:list.players}).candidates,[{id:1,market_value_cc:123000},{id:2,market_value_cc:null}]);
 assert.deepEqual(p.projectCcEconomyLedger({rows:[{amountArc:'-123',purpose:'ARC_ACQUISITION',hash:'immutable'}]}),{rows:[{amountCc:'-123000',purpose:'ARC_ACQUISITION',hash:'immutable'}],ccDenomination:'cc-denomination-v2'});
 assert.deepEqual(p.projectCcEconomyReconciliation({report:{stockArc:'123',netIssuedArc:'123'}}).report,{stockCc:'123000',netIssuedCc:'123000'});
 assert.deepEqual(p.projectCcEconomyClubs({rows:[{balanceArc:'123',heldArc:'3',availableArc:'120'}]}).rows,[{balanceCc:'123000',heldCc:'3000',availableCc:'120000'}]);
 for(const value of ['01','1e3','1.5','9007199254740991',1])assert.throws(()=>p.projectCcEconomyLedger({rows:[{amountArc:value}]}));
 assert.throws(()=>p.projectCcPlayers({players:[{market_value_arc:1,market_value_cc:1000}]}));
});

test('#891 persisted V1 economic evidence retains exact ordered bytes and canonical payroll keys',async()=>{
 const {encodeLedgerIntentV1,encodeLedgerLinesV1,payrollCompletionV1,encodeOpeningContractQuoteV1}=await import('../backend/src/economic-evidence-codec.mjs');
 const legacy={businessKey:'fixture:1',requestKey:'fixture:1',purpose:'GENESIS_RESERVE',actorKind:'system',actorId:'fixture',
  configVersion:'legacy-policy',sourceId:'source',generation:null,season:null,day:null,reversalOf:null,holdId:null,
  lines:[{accountId:'issuance',amountArc:-100},{accountId:'reserve',amountArc:100}]};
 const cc={...legacy,lines:legacy.lines.map(({accountId,amountArc})=>({accountId,amountCc:amountArc}))};
 assert.equal(encodeLedgerLinesV1(cc.lines),JSON.stringify(legacy.lines));
 assert.equal(encodeLedgerIntentV1(cc),JSON.stringify(legacy));
 assert.equal(encodeLedgerIntentV1({...cc,unrelated:'not evidence'}),JSON.stringify(legacy));
 assert.deepEqual(cc.lines,[{accountId:'issuance',amountCc:-100},{accountId:'reserve',amountCc:100}]);
 const receipts=[{id:'posting',business_key:'key',request_hash:'a'.repeat(64),allocation_id:'allocation'}];
 assert.deepEqual(payrollCompletionV1({runId:'payroll',seal:'b'.repeat(64),plannedCc:50,paidCc:50,arrearsCc:0,receipts}),
  {runId:'payroll',seal:'b'.repeat(64),plannedArc:50,paidArc:50,arrearsArc:0,receipts});
 const quote={kind:'opening-contract-quote-v1',generation:'gen',revision:4,club:'IT-1',id:193,duration:2,
  playerPayloadHash:'a'.repeat(64),salaryFormulaVersion:'formula-v1',forecastVersion:'forecast-v1',expectedAnnualRewardsArc:1234,
  financeVersion:'finance-v1',bounds:{minimum:40,reference:100,maximum:200,aiDemand:125},newDue:62,committed:0,availableArc:1000};
 const {kind,expectedAnnualRewardsArc,availableArc,...terms}=quote;
 assert.equal(encodeOpeningContractQuoteV1({...terms,expectedAnnualRewardsCc:expectedAnnualRewardsArc,availableCc:availableArc}),JSON.stringify(quote));
});

test('#891 retired presentation facades and pre-scaled CC adapters stay absent',async()=>{
 const {existsSync,readdirSync,readFileSync}=await import('node:fs');
 const {join,relative}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const root=fileURLToPath(new URL('../',import.meta.url));
 const retiredFiles=['assets/arc-amount-format.mjs','assets/arc-amount-format.d.mts','assets/reward-arc-presentation.mjs'];
 for(const path of retiredFiles)assert.equal(existsSync(join(root,path)),false,path);
 const retired=/\b(?:formatExactArc|formatCompactArc|rewardBaseToPublicArc|toCc(?:Players|Detail|RosterContracts|ContractList|ContractQuote|Draft|EconomySummary|EconomyReconciliation|EconomyClubs|EconomyLedger))\b|arc-amount-format\.(?:mjs|d\.mts)|reward-arc-presentation\.mjs/;
 const hits=[];
 function visit(path){
  for(const entry of readdirSync(path,{withFileTypes:true})){
   const full=join(path,entry.name),rel=relative(root,full).replaceAll('\\','/');
   if(entry.isDirectory()){
    if(!['node_modules','.git','.wrangler','dist','coverage','__pycache__'].includes(entry.name))visit(full);
   }else if(entry.isFile()&&/\.(?:[cm]?js|[cm]?ts|html)$/.test(entry.name)&&rel!=='tests/arc-denomination.test.mjs'){
    if(retired.test(readFileSync(full,'utf8')))hits.push(rel);
   }
  }
 }
 for(const dir of ['assets','backend/src','backend/tools','backend/tests','tools','tests','templates'])if(existsSync(join(root,dir)))visit(join(root,dir));
 assert.deepEqual(hits,[],'retired currency source references');
 const p=await import('../backend/src/cc-read-projection.mjs');
 assert.equal(Object.keys(p).some(key=>key.startsWith('toCc')),false);
});
