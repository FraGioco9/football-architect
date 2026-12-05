import {assertArchivedCalibration} from '../tools/economy-archive-compare.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {competitionRewards,rewardTotals,REWARD_IDS,largestRemainder,placementReference,participationReference,pointsReference,CREDIT_MILESTONES,plannedRewardInstallments,formatRewardAmount,rewardEvidenceState,seasonRewardReference,rewardSeasonFinished,rewardClubTableVisible} from '../assets/competition-rewards.mjs';
test('all canonical competitions, no fabricated competition',()=>{
 const read=name=>JSON.parse(readFileSync(new URL('../data/'+name,import.meta.url),'utf8'));
 const definitions=[...read('divisions.json'),...read('international-competitions.json')];
 assert.equal(definitions.length,18);
 assert.deepEqual([...REWARD_IDS].sort(),definitions.map(d=>d.id).sort());
 for(const d of definitions){
  const reward=competitionRewards(d.id);
  assert.equal(reward.capacity,d.capacity);
  assert.equal(reward.pool,reward.participation+reward.points+reward.placement);
  assert.equal(reward.status,'draft-reference');
  assert.equal(reward.version,'draft-5');
  assert.equal(reward.shares.reduce((a,b)=>a+b),100);
  assert.equal(competitionRewards(d.id.toLowerCase()).id,d.id);
  for(const key of ['earned','paid','credited','payable'])assert.equal(Object.hasOwn(reward,key),false);
 }
 assert.equal(competitionRewards('IT-3'),null);
 assert.equal(competitionRewards(null),null);
});
test('approved totals and participation references',()=>{
 assert.deepEqual(rewardTotals(),{pool:2400000,participation:1353600,points:374400,placement:672000});
 for(const [id,pool,reference] of [['IT-1',160000,6000],['IT-2',80000,3000],['int-1',320000,5600],['int-2',160000,2800]]){
  const row=competitionRewards(id);
  assert.equal(row.pool,pool);
  assert.equal(row.participationReference,reference);
  assert.equal(row.participationIsAverage,false);
 }
});

test('Hamilton exact arithmetic, no default equal remainder ordering',()=>{
 const rows=Array.from({length:24},(_,i)=>({id:'club-'+i,weight:1})),order=rows.map(x=>x.id);
 for(const [pool,high,count] of [[3200000,133334,8],[1600000,66667,16]]){
  assert.equal(largestRemainder(pool,rows).status,'pending-tiebreak');
  const result=largestRemainder(pool,rows,order);
  assert.equal(result.allocations.reduce((s,x)=>s+x.amount,0),pool);
  assert.equal(result.allocations.filter(x=>x.amount===high).length,count);
  assert.deepEqual(Object.fromEntries(result.allocations.map(x=>[x.id,x.amount])),Object.fromEntries(largestRemainder(pool,[...rows].reverse(),order).allocations.map(x=>[x.id,x.amount])));
 }
 assert.equal(largestRemainder(100,[{id:'a',weight:0}]).status,'pending-zero-denominator');
 assert.throws(()=>largestRemainder(100,[{id:'a',weight:1},{id:'a',weight:2}]));
 assert.throws(()=>largestRemainder(100,rows,['club-0']));
 assert.deepEqual(largestRemainder(3,[{id:'a',weight:1},{id:'b',weight:2}]).allocations,[{id:'a',amount:1},{id:'b',amount:2}]);
});
test('reference tables and timing conserve each component',()=>{
 for(const id of REWARD_IDS){
  const r=competitionRewards(id),p=participationReference(r),schedule=placementReference(r);
  assert.equal(p.floor*p.lowerCount+p.higher*p.higherCount,r.participation);
  assert.equal(schedule.reduce((s,x)=>s+x.amount*(x.count??1),0),r.placement);
  assert.equal(pointsReference(r,[]).status,'pending-incomplete');
  assert.equal(p.installment*2,p.floor);
  assert.equal(p.higherCount,0);
  assert.equal(p.installment%100,0);
  assert.ok(schedule.every(x=>x.amount%100===0));
  if(!r.international)assert.ok(schedule.every((x,i)=>i===0||x.amount<schedule[i-1].amount));
 }
 assert.deepEqual(CREDIT_MILESTONES.participation,[28,56]);
 assert.equal(placementReference(competitionRewards('int-1'))[0].amount,36000);
 assert.equal(placementReference(competitionRewards('int-2'))[1].amount,10000);
});

test('public rewards exposes only pool and season club table; admin retains schedule',async()=>{
 const {renderCompetitionRewards,renderAdminRewards,renderRewardCard}=await import('../tools/render-competition-rewards.mjs');
 for(const id of REWARD_IDS){
  const html=renderCompetitionRewards(id);
  assert.match(html,/rewardPool/);
  assert.doesNotMatch(html,/rewardSeasonEstimateNote/);
  assert.match(html,/rewardSeasonEstimate/);
  assert.match(html,/aria-busy="true"/);
  assert.match(html,/fc-reward-name-slot/);
  assert.match(html,/app-view-skeleton-crest-slot/);
  assert.doesNotMatch(html,/rewardLegendTiming/);
  assert.match(html,/rewardCalculatedNote/);
  assert.match(html,/rewardPerClub/);
  assert.match(html,/data-season-reward-heading/);
  assert.match(html,/fc-reward-milestone-row/);
  assert.match(html,/rewardPaymentAtDay">Payment at day<\/span> 28/);
  assert.match(html,/rewardPaymentAtDay">Payment at day<\/span> 56/);
  const legend=html.slice(html.indexOf('data-season-reward-legend'),html.indexOf('data-season-reward-table'));
  assert.equal((legend.match(/<table /g)||[]).length,1,'one distribution table');
  assert.equal((legend.match(/data-reward-disclosure=/g)||[]).length,2);
  for(const group of ['points','placement']){
   const button=legend.match(new RegExp('data-reward-disclosure="'+group+'" aria-expanded="false" aria-controls="([^"]+)"'));
   assert.ok(button);
   const ids=button[1].split(' ');
   assert.equal(ids.length,group==='points'?1:placementReference(competitionRewards(id)).length+2);
   for(const detailId of ids)assert.ok(legend.includes('id="'+detailId+'" class="fc-reward-detail-row" data-reward-detail="'+group+'" hidden'));
   assert.ok(legend.indexOf('data-reward-disclosure="'+group+'"')<legend.indexOf('id="'+ids[0]+'"'));
  }
  assert.match(html,/class="language-chevron"/);
  assert.match(html,id.startsWith('int-')?/rewardCupPointsExplanation/:/rewardDomesticPointsExplanation/);
  assert.match(html,id.startsWith('int-')?/rewardAdvancementExplanation/:/rewardPlacementExplanation/);
  assert.match(html,id.startsWith('int-')?/rewardOutcome/:/rewardRank/);
  assert.ok(html.indexOf('data-season-reward-legend')<html.indexOf('data-season-reward-table'));
  assert.match(html,/rewardParticipation/);
  assert.match(html,/rewardPoints/);
  assert.match(html,/fc-reward-value-cell/);
  assert.match(html,/data-season-reward-rows/);
  assert.equal((html.match(/data-reward-placeholder/g)||[]).length,competitionRewards(id).capacity);
  assert.doesNotMatch(html,/rewardCreditSchedule|rewardHamilton|rewardPointsFormula|data-reward-(?:earned|paid|credited|payable)=/);
  assert.match(renderRewardCard(id),/fc-reward-card-pool/);
 }
 const admin=renderAdminRewards([],String);
 assert.match(admin,/data-admin-rewards-content hidden/);
 assert.match(admin,/data-admin-rewards-status hidden><\/p>/);
 assert.doesNotMatch(admin,/rewardChecking|Checking access/);
 assert.match(admin,/class="app-panel admin-rewards-summary"/);
 assert.match(admin,/class="language-trigger" data-admin-rewards-trigger role="combobox"/);
 assert.match(admin,/aria-controls="admin-reward-season-options"/);
 assert.match(admin,/class="fc-reward-table admin-rewards-distribution"/);
 assert.equal((admin.match(/role="region" tabindex="0"/g)||[]).length,2);
 assert.match(admin,/<tfoot><tr>/);
 assert.match(admin,/<h2 class="sr-only" id="admin-rewards-payments-heading"/);
 assert.match(admin,/<h2 class="sr-only" id="admin-rewards-distribution-heading"/);
 assert.match(admin,/<th scope="col"><span data-app-i18n="rewardCreditSchedule">Planned payments<\/span><\/th>/);
 assert.equal((admin.match(/data-reward-state=/g)||[]).length,3);
 assert.doesNotMatch(admin,/rewardDraftNote|rewardCertifiedBeforePayment|(?:fa|fc)-reward-(?:footnote|note)/);
 assert.match(admin,/rewardEvidenceConfigOnly" hidden>Planned amounts, not confirmed payments\./);
 assert.doesNotMatch(admin,/class="(?:fa|fc)-rewards"/);
 assert.match(admin,/rewardDay">Day<\/span> 28/);
 assert.match(admin,/rewardDay">Day<\/span> 56/);
});
test('current and historical season reward estimates use season-specific clubs and results',()=>{
 const participants=Array.from({length:16},(_,i)=>({countryId:'IT',clubId:i+1,primaryName:'Club '+(i+1)}));
 const context={selectedSeason:1,definition:{id:'IT-1'},seasonData:{season:1,seasonState:{phase:'closed',day:56},provenance:{kind:'authoritative'},participants,statistics:{standings:participants.map((club,i)=>({club,played:30,pts:60-i}))}}};
 const model=seasonRewardReference('IT-1',context);
 assert.equal(model.rows.length,16);assert.equal(model.pending,false);
 assert.equal(model.rows.reduce((n,r)=>n+r.amount,0),160000);
 assert.ok(model.rows.every(r=>Number.isSafeInteger(r.amount)));
 assert.equal(model.rows[0].id,'IT-1');
 context.seasonData.seasonState={phase:'active',day:28};
 assert.ok(seasonRewardReference('IT-1',context).rows.every(r=>r.amount===3000));
 context.seasonData.seasonState.day=27;
 assert.ok(seasonRewardReference('IT-1',context).rows.every(r=>r.amount===0));
 context.seasonData.seasonState.day=56;context.seasonData.statistics.standings[0].played=29;
 assert.ok(seasonRewardReference('IT-1',context).rows.every(r=>r.amount===null));
 context.selectedSeason=2;assert.equal(seasonRewardReference('IT-1',context),null);
});
test('Rewards routes and public static assets are explicitly allowed',async()=>{
 const {parseRoute}=await import('../assets/routes-registry.mjs');
 const {publicRequestFile,isAllowlistedPublicPath}=await import('../tools/publication-guard.mjs');
 for(const id of REWARD_IDS){
  const route='/competitions/'+id.toLowerCase()+'/rewards';
  assert.equal(parseRoute(route)?.view,'rewards');
  assert.equal(publicRequestFile(route),'competitions/'+id.toLowerCase()+'/index.html');
 }
 assert.equal(parseRoute('/admin/rewards')?.canonical,'/admin/rewards');
 assert.equal(publicRequestFile('/admin/rewards'),'admin/rewards/index.html');
 for(const path of ['admin/rewards/index.html','assets/rewards-ui.mjs','assets/competition-rewards.mjs','assets/competition-rewards.css'])assert.equal(isAllowlistedPublicPath(path),true,path);
});

test('literal $CC display and no rounding of exact allocations',()=>{
 assert.equal(formatRewardAmount(864000,'en'),'864,000 $CC');
 assert.equal(formatRewardAmount(864000,'it'),'864.000 $CC');
 assert.equal(formatRewardAmount(0),'0 $CC');
 assert.equal(formatRewardAmount(1.5),'—');
 assert.equal(formatRewardAmount(133333.333,'en',{average:true}),'≈ 133,333 $CC');
});
test('sporting evidence is never confused with historical rewards or completed cup',()=>{
 const snapshot={source:'authoritative',world:{seasonNumber:2}},id='int-1';
 const context={selectedSeason:2,definition:{id},seasonData:{season:2,world:{seasonNumber:2},provenance:{kind:'authoritative'},participants:Array(24).fill('club'),statistics:{standings:Array.from({length:24},()=>({played:6}))}}};
 const state=(overrides={})=>rewardEvidenceState({id,context,worldSnapshot:snapshot,...overrides});
 assert.equal(state(),'rewardEvidenceLeagueComplete');
 assert.equal(state({debug:true}),'rewardEvidenceDebug');
 assert.equal(state({worldSnapshot:{source:'preview',world:{seasonNumber:2}}}),'rewardEvidencePending');
 assert.equal(state({context:{...context,selectedSeason:1}}),'rewardEvidenceHistory');
 assert.equal(state({context:{...context,selectedSeason:3}}),'rewardEvidencePending');
 assert.equal(state({worldSnapshot:{source:'authoritative',world:{seasonNumber:0}}}),'rewardEvidenceZero');
 assert.equal(state({context:{...context,seasonData:{...context.seasonData,entrantsOnly:true}}}),'rewardEvidenceEntrants');
 assert.equal(state({context:{...context,seasonData:{...context.seasonData,season:1}}}),'rewardEvidencePending');
 assert.equal(state({context:{...context,seasonData:{...context.seasonData,statistics:{standings:[]}}}}),'rewardEvidencePartial');
});

test('two configured payment dates conserve all pools without settlement claims',()=>{
 assert.equal(CREDIT_MILESTONES.performanceDay,56);
 for(const id of REWARD_IDS){
  const r=competitionRewards(id),[first,second]=plannedRewardInstallments(r);
  assert.equal(first.day,28);assert.equal(second.day,56);
  assert.equal(first.total,r.participation/2);
  assert.equal(first.points+first.placement,0);
  assert.equal(second.participation,r.participation/2);
  assert.equal(second.points,r.points);assert.equal(second.placement,r.placement);
  assert.equal(first.total+second.total,r.pool);
 }
 assert.deepEqual(plannedRewardInstallments(rewardTotals()).map(x=>x.total),[676800,1723200]);
});

test('season read lifecycle is shared with Rewards and independent of world readiness',()=>{
 const page=readFileSync(new URL('../assets/competition-page.js',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../assets/rewards-ui.mjs',import.meta.url),'utf8');
 const css=readFileSync(new URL('../assets/competition-rewards.css',import.meta.url),'utf8');
 assert.match(page,/const applySeasonReadState=state=>\{if\(!pageActive\(\)\)return;publishSeasonReadState\(state\)/);
 assert.match(page,/onState:applySeasonReadState/);
 assert.match(page,/applySeasonReadState\(cached.status\)/);
 assert.match(ui,/fc:competition-season-read-state/);
 assert.match(ui,/read\?\.season===context\?\.selectedSeason/);
 assert.doesNotMatch(ui,/worldStatus!==/);
 assert.match(ui,/table.setAttribute\('aria-busy',String\(loading\)\)/);
 assert.match(css,/\.fc-reward-name-slot>\.app-skeleton-bar\{[^}]*margin:0/);
 assert.match(css,/\.fc-reward-value>\.app-skeleton-bar\{[^}]*margin:0/);
});

test('Rewards orders legend and table by the selected season, including archives and DEV',()=>{
 const context={selectedSeason:2,seasonData:null},world={source:'authoritative',world:{seasonNumber:3,phase:'active'}};
 assert.equal(rewardSeasonFinished(context,world),true);
 assert.equal(rewardSeasonFinished({...context,selectedSeason:3},world),false);
 assert.equal(rewardSeasonFinished({...context,selectedSeason:3}, {...world,world:{seasonNumber:3,phase:'closed'}}),true);
 const current={selectedSeason:3,seasonData:{season:3,provenance:{kind:'authoritative'},seasonState:{phase:'active',day:56}}};
 assert.equal(rewardSeasonFinished(current,world,{pending:true}),false);
 assert.equal(rewardSeasonFinished(current,world,{pending:false}),true);
 assert.equal(rewardSeasonFinished(context,{source:'dev',current:{season:3,day:1}},null,true),true);
 assert.equal(rewardSeasonFinished(context,{source:'dev',current:{season:2,day:1}},null,true),false);
});

test('international participation reference is integer, deterministic and conserves installment pool',()=>{
 const participants=Array.from({length:24},(_,i)=>({countryId:'IT',clubId:i+1,primaryName:'Club '+(i+1)}));
 const context={selectedSeason:2,definition:{id:'int-1'},seasonData:{season:2,seasonState:{phase:'active',day:28},provenance:{kind:'authoritative'},participants}};
 const a=seasonRewardReference('int-1',context);
 assert.equal(a.rows.reduce((sum,r)=>sum+r.amount,0),67200);
 assert.ok(a.rows.every(r=>r.amount===2800));
 context.seasonData.participants=[...participants].reverse();
 assert.deepEqual(seasonRewardReference('int-1',context),a);
});

// Club license calibration is research only; the canonical reward schedule is shared.
test('club license DRAFT reference covers all clubs and preserves genesis separation',async()=>{
 const {buildCalibration}=await import('../tools/run-club-license-calibration.mjs');
 const {makeCalibration}=await import('../tools/club-license-calibration.mjs');
 const rewards=await import('../assets/competition-rewards.mjs');
 const {MARKET_VALUE_CONFIG}=await import('../backend/src/player-market-value.mjs');
 const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
 const c=read('tools/club-license-calibration-v1.json'),clubs=read('data/clubs.json'),selection=read('backend/catalogues/season-1.participants.json');
 const result=buildCalibration();
 assert.deepEqual(result,read('docs/club-license-calibration-v1-results.json'));
 assert.equal(result.rows.length,320);assert.equal(new Set(result.rows.map(r=>r.clubKey)).size,320);
 assert.ok(Math.abs(result.totals.expectedRewardsArc-rewardTotals().pool)<4);
 assert.ok(result.rows.every(r=>r.genesisArc>0&&r.baseLicenseCents>=c.minimumCents&&r.initialDay28GapArc===0));
 assert.deepEqual(makeCalibration([...clubs].reverse(),selection,c,rewards,MARKET_VALUE_CONFIG),result);
 const key='IT-1',old=result.rows.find(r=>r.clubKey===key),changed=makeCalibration(clubs,selection,{...c,clubOverrides:{[key]:{genesisArc:9999}}},rewards,MARKET_VALUE_CONFIG).rows.find(r=>r.clubKey===key);
 assert.equal(changed.genesisArc,9999);assert.equal(changed.baseLicenseCents,old.baseLicenseCents);
 assert.throws(()=>makeCalibration(clubs,selection,{...c,clubOverrides:{'XX-1':{genesisArc:1}}},rewards,MARKET_VALUE_CONFIG));
 assert.throws(()=>makeCalibration(clubs,selection,{...c,clubOverrides:{[key]:{genesisArc:0}}},rewards,MARKET_VALUE_CONFIG));
 assert.ok(result.rows.filter(r=>r.initialTier===0).every(r=>r.baseLicenseCents===c.minimumCents&&r.expectedSurplusArc===0));
});

test('offline finance stress deterministic shortfall and conservation',async()=>{
 const {runStress}=await import('../tools/club-finance-stress.mjs');
 const {buildCalibration}=await import('../tools/run-club-license-calibration.mjs');
 const rewards=await import('../assets/competition-rewards.mjs');
 const {MARKET_VALUE_CONFIG}=await import('../backend/src/player-market-value.mjs');
 const config=JSON.parse(readFileSync(new URL('../tools/club-finance-stress-v1.json',import.meta.url),'utf8'));
 const ref=buildCalibration(),scenario=config.scenarios[0];
 const short={...config,seasons:2};const a=runStress(ref,rewards,MARKET_VALUE_CONFIG,short,scenario,769);
 assert.equal(a.completed,2);assert.deepEqual(a,runStress(ref,rewards,MARKET_VALUE_CONFIG,short,scenario,769));
 for(const s of a.series)assert.equal(s.wagePaid,s.humanPaid+s.aiPaid);
 assert.equal(a.closingClubArc+a.closingReserveArc+a.closingWalletArc,a.openingArc+a.totalIssuedArc+a.capitalIssuedArc);
 const blocked=runStress(ref,rewards,MARKET_VALUE_CONFIG,{...short,initialReserveArc:0},{...scenario,annualCapArc:0},769);
 assert.equal(blocked.completed,0);assert.equal(blocked.stopped.season,1);assert.equal(blocked.totalIssuedArc,0);
 const historical=JSON.parse(readFileSync(new URL('../docs/club-finance-stress-v1-results.json',import.meta.url),'utf8'));
 assert.deepEqual(historical.runs.find(r=>r.scenario===scenario.name&&r.seed===769).series.slice(0,2),a.series);
});

test('retirement-aware club license references and supply sensitivity',async()=>{
 const {buildRenewal}=await import('../tools/run-club-license-renewal.mjs');
 const result=buildRenewal();
 assert.deepEqual(result,JSON.parse(readFileSync(new URL('../docs/club-license-renewal-v2-results.json',import.meta.url),'utf8')));
 assert.equal(result.selected.rows.length,320);assert.equal(result.retirement.annualCandidates,768);
 assert.equal(result.selected.topReference.baseLicenseCents,29500);assert.equal(result.selected.lowReference.baseLicenseCents,10000);
 assert.ok(result.retirement.annualWorld>300&&result.retirement.annualWorld<350);
 assert.ok(result.retirement.scenarios.find(s=>s.activations===206).endingShortfallAgainstSlots>0);
 assert.ok(result.retirement.scenarios.find(s=>s.activations===497).endingShortfallAgainstSlots===0);
 assert.ok(result.feeSensitivity[0].topBaseCents>result.selected.topReference.baseLicenseCents);
});

test('academy dual quote is independently rounded and preserves same denomination',async()=>{
 const {quoteYouth,unitEconomics}=await import('../tools/academy-dual-pricing.mjs');
 const c=JSON.parse(readFileSync(new URL('../tools/academy-dual-pricing-v1.json',import.meta.url),'utf8'));
 assert.deepEqual(quoteYouth(1000,100,85),{arc:1000,eurCents:850});assert.deepEqual(quoteYouth(101,100,85),{arc:101,eurCents:86});
 assert.throws(()=>quoteYouth(-1,100,85));assert.throws(()=>quoteYouth(1000,101,85));
 const unit=unitEconomics(c,quoteYouth),snapshot=JSON.parse(readFileSync(new URL('../docs/academy-dual-pricing-v1-results.json',import.meta.url),'utf8'));
 assert.deepEqual(unit,snapshot.unitEconomics);assert.ok(unit.every(x=>x.mix.every(m=>m.arcOrders+m.eurOrders===m.activations)));
});

test('retirement-matched academy recycling counts each currency once',async()=>{
 const {buildRenewalRecycling}=await import('../tools/run-academy-renewal-recycling.mjs');
 const x=buildRenewalRecycling();assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/academy-renewal-recycling-v2-results.json',import.meta.url),'utf8')));
 assert.ok(x.mix.every(m=>m.arcOrders+m.eurOrders===x.annualRetirements));
 const mix=x.mix.find(m=>m.eurOrders===83);assert.equal(mix.arcReceipts,387195);assert.equal(mix.requiredAverageArcPriceForAcademyOnly,9639);
 assert.equal(mix.reserveScenarios[0].uncoveredRewardsArc,2012805);
 assert.ok(mix.contributionBeforeFixedCostsCents[0].contributionCents>mix.contributionBeforeFixedCostsCents[3].contributionCents);
});

test('joint economy grid reconciles reserve and aggregate stocks',async()=>{
 const {buildJointCalibration}=await import('../tools/run-economy-joint-calibration.mjs');
 const x=buildJointCalibration();assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-joint-calibration-v1-results.json',import.meta.url),'utf8')));
 assert.equal(x.grid.length,48);assert.equal(x.baseline.topLicenseEur,295);assert.equal(x.baseline.lowLicenseEur,100);
 assert.ok(x.baseline.unfundedYouthArcDemand>0);assert.ok(x.baseline.requiredAdditionalReserveReceiptsArc>0);
 assert.ok(x.aggregateCashFlow[0].totalIssuedArc>0);assert.equal(x.aggregateCashFlow[1].totalIssuedArc,0);
});

test('optional staff remains within club surplus and is not a reserve receipt',async()=>{
 const {buildJointCalibration}=await import('../tools/run-economy-joint-calibration-v2.mjs');
 const x=buildJointCalibration(),prior=JSON.parse(readFileSync(new URL('../docs/economy-joint-calibration-v1-results.json',import.meta.url),'utf8')).baseline;
 assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-joint-calibration-v2-results.json',import.meta.url),'utf8')));
 assert.ok(Math.abs(x.baseline.clubSurplusBeforeDiscretionaryArc-prior.clubSurplusBeforeDiscretionaryArc-prior.staffBudgetArc)<=1);
 assert.ok(Math.abs(x.baseline.estimatedPayrollArc-prior.estimatedPayrollArc)<=1);
 assert.ok(Math.abs(x.baseline.baseReserveReceiptsArc-prior.baseReserveReceiptsArc+prior.assumedStaffReserveArc)<=1);
 assert.ok(x.grid.every(y=>y.staffBudgetArc===0&&y.assumedStaffReserveArc===0));
});

test('higher wage human-only candidate funds renewal in aggregate and reconciles conditional closure',async()=>{
 const {buildJointCalibration}=await import('../tools/run-economy-joint-calibration-v3.mjs');
 const x=buildJointCalibration();assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-joint-calibration-v3-results.json',import.meta.url),'utf8')));
 assert.equal(x.grid.grid.length,49);assert.equal(x.grid.baseline.aiSalaryReserveArc,0);assert.equal(x.grid.baseline.unfundedYouthArcDemand,0);
 assert.equal(x.closure.at(-1).gap,0);assert.equal(x.closure.at(-1).totalIssuedArc,0);assert.ok(x.closure[0].gap>0);
 assert.ok(x.humanShareSensitivity.find(y=>y.humanShare===0.5).unfundedYouthArcDemand>0);
});

test('10 percent EUR renewal reference preserves club internal transfer distinction',async()=>{
 const {buildJointCalibration}=await import('../tools/run-economy-joint-calibration-v4.mjs');
 const x=buildJointCalibration();assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-joint-calibration-v4-results.json',import.meta.url),'utf8')));
 const b=x.grid.baseline;assert.equal(b.fundedYouthArcReceipts,1340836);assert.equal(b.unfundedYouthArcDemand,0);
 assert.equal(b.worldClubCashGrowthBeforeDiscretionaryArc,b.clubSurplusBeforeDiscretionaryArc+b.internalRecruitmentBudgetArc);
 assert.equal(b.requiredAdditionalReserveReceiptsArc,1779164);assert.equal(x.closure.at(-1).gap,0);assert.ok(x.closure[0].gap>0);
});

test('full club reinvestment alone does not close the agent ARC balance',async()=>{
 const {reinvestmentTarget}=await import('../tools/economy-club-reinvestment.mjs');
 const b=JSON.parse(readFileSync(new URL('../docs/economy-joint-calibration-v4-results.json',import.meta.url),'utf8')).grid.baseline;
 const x=reinvestmentTarget(b,332,33);
 assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-club-reinvestment-results.json',import.meta.url),'utf8')));
 assert.equal(x.current.additionalAgentReceiptsRequiredArc,166135);assert.equal(x.current.reserveIfOnlyClubAndYouthSpendArc,2953865);
 assert.ok(x.payrollShareSensitivities.every(y=>y.additionalAgentReceiptsRequiredArc>0));
});

test('stationary career model reconciles payroll and shows EUR buyer effect on ARC recycling',async()=>{
 const {buildCareerRecycling}=await import('../tools/run-economy-career-recycling.mjs');
 const x=buildCareerRecycling();assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-career-recycling-v1-results.json',import.meta.url),'utf8')));
 assert.equal(x.pool,6600000);assert.equal(x.payroll,4950000);assert.equal(x.arcOrders+x.eurOrders,x.retirements);
 assert.ok(Math.abs(x.meanRaw*x.retirements-x.payroll)<1e-5);
 assert.equal(x.pricing[0].agentResidual,406396);assert.ok(x.pricing.find(y=>y.bps===11000).unfundedArcDemand>0);
 assert.equal(x.flows.at(-1).totalIllustrativeIssuance,0);assert.ok(x.flows[0].gap>0);
 assert.equal(x.license.top.baseLicenseCents,29500);assert.equal(x.license.low.baseLicenseCents,10000);assert.equal(x.license.rows.length,320);
 assert.ok(x.clubLiquidityStress.every(y=>y.day28Negative===0&&y.adverseYearEndNegative===0));
});

test('no staff or undefined services can replenish the reserve',async()=>{
 const {buildNoStaff}=await import('../tools/run-economy-no-staff.mjs');
 const x=buildNoStaff();assertArchivedCalibration(x,JSON.parse(readFileSync(new URL('../docs/economy-no-staff-v1-results.json',import.meta.url),'utf8')));
 const old=x.cases[0],clean=x.cases[1],all=x.cases[3];assert.equal(old.scenarios[0].gap,2056396);assert.equal(clean.scenarios[0].gap,1660855);
 assert.ok(x.cases.every(c=>c.scenarios.every(s=>s.actualClubReserveReceipts===0&&s.gap===s.clubGrowth+s.walletGrowth&&s.fundedArcCeiling<=c.payroll)));
 assert.equal(all.maxGap,0);assert.equal(all.license.top.baseLicenseCents,1000);assert.equal(all.license.low.baseLicenseCents,1000);
});

test('full payroll candidate raises raw value once and prices licenses independently of zero surplus',async()=>{
 const {buildFullPayrollResearch}=await import('../tools/run-economy-full-payroll.mjs');
 const x=buildFullPayrollResearch();assertArchivedCalibration(x,JSON.parse(readFileSync(new URL('../docs/economy-full-payroll-v1-results.json',import.meta.url),'utf8')));
 assert.equal(x.pool,x.payroll);assert.equal(x.clubCash,0);assert.ok(Math.abs(x.newRawMean/x.oldRawMean-1.1)<1e-8);
 assert.equal(x.license.topBaseEur,300);assert.equal(x.license.lowBaseEur,100);assert.equal(x.license.rows.length,320);
 assert.equal(x.reference.desiredArcReceipts,6685790);assert.equal(x.reference.unfundedArcDemand,85790);
 assert.equal(x.reference.fundedArcCeiling,6600000);assert.ok(x.scenarios.find(s=>s.eurOrders===50).reserveGapArc>0);
});

test('owner-selected ARC99 and nominal scale options preserve full payroll and EUR license anchors',async()=>{
 const {buildScaleResearch}=await import('../tools/run-economy-scale-options.mjs');
 const x=buildScaleResearch();assertArchivedCalibration(x,JSON.parse(readFileSync(new URL('../docs/economy-scale-options-v1-results.json',import.meta.url),'utf8')));
 assert.equal(x.youthArcPriceBps,9900);assert.equal(x.youthEurPriceBps,9000);assert.equal(x.cases.length,5);
 assert.ok(x.cases.every(c=>c.poolArc===c.payrollArc&&c.licenseTopEur===300&&c.licenseLowEur===100));
 assert.equal(x.cases[1].meanPlayerValueArc,8180.5);assert.equal(x.cases[1].unfundedArcDemand,21510);
});

test('flexible EUR purchase mix has no fixed quota and conserves illustrative aggregate ARC stocks',async()=>{
 const {flexibleMix}=await import('../tools/economy-flexible-eur-mix.mjs');
 const source=JSON.parse(readFileSync(new URL('../docs/economy-scale-options-v1-results.json',import.meta.url),'utf8'));
 const x=flexibleMix(source);assert.deepEqual(x,JSON.parse(readFileSync(new URL('../docs/economy-flexible-eur-mix-v1-results.json',import.meta.url),'utf8')));
 const c=x.cases.find(c=>c.poolArc===2400000);assert.ok(c.breakEvenEurShare>0.10&&c.breakEvenEurShare<0.11);
 assert.equal(c.neighbors[0].deltaArc,5312);assert.equal(c.neighbors[1].deltaArc,-2786);
 assert.ok(x.cases.every(c=>c.illustrativePath.path.every(s=>s.reserveArc+s.walletArc===c.illustrativePath.initialReserveArc&&s.walletArc>=0&&s.arcOrders+s.eurOrders===332)));
});

test('individual economy smoke detects the first reserve shortfall without treating diagnostics as authorized issuance',async()=>{
 const {buildIndividualStress}=await import('../tools/run-economy-individual-100.mjs');
 const config=JSON.parse(readFileSync(new URL('../tools/economy-individual-100-v1.json',import.meta.url),'utf8'));
 const snapshot=JSON.parse(readFileSync(new URL('../docs/economy-individual-100-v1-summary.json',import.meta.url),'utf8'));
 const x=buildIndividualStress({seasons:3,seeds:[config.seeds[0]],scenarios:[config.scenarios[0]]}).runs[0];
 assert.equal(snapshot.length,12);assert.ok(snapshot.every(r=>r.firstShortfall.season===2&&r.diagnosticInjectionArc>0));
 assert.deepEqual(x.firstShortfall,snapshot[0].firstShortfall);assert.equal(x.completedDiagnosticSeasons,3);
 assert.ok(x.series.every(s=>s.activated===s.arcBuys+s.eurBuys&&s.wagePaid===s.humanPaid+s.aiPaid));
});

test('mixed launch reserve prefixes stop before unfunded awards and contract guard remains distinct',async()=>{
 const {buildMixedStress}=await import('../tools/run-economy-mixed-launch.mjs');
 const c=JSON.parse(readFileSync(new URL('../tools/economy-mixed-launch-v1.json',import.meta.url),'utf8'));
 const saved=JSON.parse(readFileSync(new URL('../docs/economy-mixed-launch-v1-summary.json',import.meta.url),'utf8'));
 assert.equal(saved.length,18);assert.ok(saved.filter(r=>r.contractPolicy==='guarded').every(r=>r.finalArrearsArc===0));
 const x=buildMixedStress({seasons:3,seeds:[c.seeds[0]],scenarios:[c.scenarios[0]]});
 assert.equal(x.runs.length,2);for(const r of x.runs){assert.equal(r.initialAgeHistogram[33],0);assert.equal(Object.values(r.initialAgeHistogram).reduce((a,b)=>a+b,0),6400);assert.equal(r.reserves[0].completedSeasons,1);assert.equal(r.reserves[0].firstUnfundedSeason,2);assert.equal(r.reserves.at(-1).completedSeasons,3);}
});

test('opening affordability and mandate distribution are research-only and preserve no-issuance reserve prefixes',async()=>{
 const {buildOpeningStress}=await import('../tools/run-economy-opening-affordability.mjs');
 const c=JSON.parse(readFileSync(new URL('../tools/economy-opening-affordability-v1.json',import.meta.url),'utf8'));
 const saved=JSON.parse(readFileSync(new URL('../docs/economy-opening-affordability-v1-summary.json',import.meta.url),'utf8'));
 assert.equal(saved.length,15);assert.ok(saved.every(r=>r.firstSeasonArrears===0&&r.peakArrearsArc===0&&r.finalArrearsArc===0));
 const x=buildOpeningStress({seasons:3,seeds:[c.seeds[0]],calibrationSeeds:[c.calibrationSeeds[0]],scenarios:[c.scenarios[0]]});
 assert.equal(x.runs.length,3);assert.ok(x.runs.every(r=>r.openingWagesAfter<=r.openingWagesBefore&&r.firstSeasonUnpaid28===0&&r.firstSeasonArrears===0&&r.reserveChecks.at(-1).completed===3));
 assert.ok(x.runs[1].openingMandateIncomeSpread.max-x.runs[1].openingMandateIncomeSpread.min<x.runs[0].openingMandateIncomeSpread.max-x.runs[0].openingMandateIncomeSpread.min);
});

test('paid opening mandates start AI and zero wallets; no double sales or simulated free grants',async()=>{
 const {buildPaidMandateStress}=await import('../tools/run-economy-paid-mandate-launch.mjs');
 const c=JSON.parse(readFileSync(new URL('../tools/economy-paid-mandate-launch-v1.json',import.meta.url),'utf8'));
 const dual=JSON.parse(readFileSync(new URL('../docs/economy-paid-mandate-launch-v1-dual-summary.json',import.meta.url),'utf8'));
 const alt=JSON.parse(readFileSync(new URL('../docs/economy-paid-mandate-launch-v1-alternatives-summary.json',import.meta.url),'utf8'));
 assert.equal(dual.length,9);assert.equal(alt.length,6);assert.ok([...dual,...alt].every(r=>r.primaryArcBuys+r.primaryEurBuys+r.primaryRetiredUnsold+r.primaryUnsold===6400&&r.peakArrearsArc===0));
 const x=buildPaidMandateStress({seasons:3,seeds:[c.seeds[0]],scenarios:[c.scenarios[0]],primaryPolicies:[c.primaryPolicies[0]]}).runs[0];
 assert.equal(x.openingMandateIncomeSpread.mean,0);assert.equal(x.firstSeason.primaryArcBuys,0);assert.ok(x.firstSeason.primaryEurBuys>0&&x.firstSeason.aiPaid>0);assert.deepEqual(x.firstSeason,dual[0].firstSeason);assert.equal(x.primaryArcBuys+x.primaryEurBuys+x.primaryRetiredUnsold+x.primaryUnsold,6400);
});

test('agent circulation tracks individual paid mandate tenures and reconciles phase reserve flows',async()=>{
 const {buildCirculationStress}=await import('../tools/run-economy-agent-circulation.mjs');
 const c=JSON.parse(readFileSync(new URL('../tools/economy-agent-circulation-v1.json',import.meta.url),'utf8'));
 const ref=JSON.parse(readFileSync(new URL('../docs/economy-agent-circulation-v1-reference-summary.json',import.meta.url),'utf8'));
 const alt=JSON.parse(readFileSync(new URL('../docs/economy-agent-circulation-v1-alternatives-summary.json',import.meta.url),'utf8'));
 assert.equal(ref.length,3);assert.equal(alt.length,9);assert.ok(ref.every(r=>r.groups.find(g=>g.kind==='youth'&&g.currency==='ARC').recoveryRatio<1));assert.ok(alt.filter(r=>r.variant==='return-sensitive').every(r=>r.reserveChecks.at(-1).completed<100));
 const x=buildCirculationStress({seasons:3,seeds:[c.seeds[0]],variants:[c.variants[0]]}).runs[0];assert.equal(x.openingMandateIncomeSpread.mean,0);assert.equal(x.agentTotals.salary+x.agentTotals.resale-x.agentTotals.arcSpend,x.finalWalletArc);assert.equal(x.phases[0].walletChange,x.finalWalletArc);assert.equal(x.peakArrearsArc,0);
});

test('competitive strategies distinguish sporting management, closed returns and reserve acceptance',async()=>{
 const {buildCompetitiveStress}=await import('../tools/run-economy-competitive-strategies.mjs');
 const c=JSON.parse(readFileSync(new URL('../tools/economy-competitive-strategies-v1.json',import.meta.url),'utf8'));
 const basic=JSON.parse(readFileSync(new URL('../docs/economy-competitive-strategies-v1-summary.json',import.meta.url),'utf8'));
 const selective=JSON.parse(readFileSync(new URL('../docs/economy-competitive-strategies-v1-disciplined-summary.json',import.meta.url),'utf8'));
 assert.equal(basic.length,6);assert.equal(selective.length,3);assert.ok(basic.filter(r=>r.variant==='mixed-strategies').every(r=>r.clubGroups[2].d1Share>r.clubGroups[0].d1Share&&r.finalPopulation===6400));assert.ok(selective.every(r=>r.agentGroups[2].medianClosedArcNet>0&&r.finalPopulation<6400&&r.reserveChecks.at(-1).completed<100));
 const x=buildCompetitiveStress({seasons:3,strategyObservationStart:1,seeds:[c.seeds[0]],variants:[c.variants[1]]}).runs[0];assert.equal(x.agents.length,256);assert.equal(x.clubs.length,256);assert.equal(x.agents.reduce((a,v)=>a+v.wallet,0),x.finalWalletArc);assert.ok(x.clubs.every(v=>v.net===v.operatingNet+v.transferNet));assert.equal(x.peakArrearsArc,0);
});

test('archive comparator preserves exact accounting while tolerating only known float representation differences',()=>{
 assert.doesNotThrow(()=>assertArchivedCalibration({license:{exponent:1.546607318762685},expectedSurplusArc:-0},{license:{exponent:1.5466073187626854},expectedSurplusArc:0}));
 assert.throws(()=>assertArchivedCalibration({license:{exponent:1.5466},expectedSurplusArc:0},{license:{exponent:1.5467},expectedSurplusArc:0}));
 assert.throws(()=>assertArchivedCalibration({amountArc:100},{amountArc:101}));
 assert.throws(()=>assertArchivedCalibration({other:1.000000000000001},{other:1}));
});


 // #776: synthetic calculation-only fixtures. No certification or ledger writes.
test('settlement reference conserves each of the 18 competitions and both paydays',()=>{
 const world=[0,0];
 for(const id of REWARD_IDS){
  const rule=competitionRewards(id),days=plannedRewardInstallments(rule);
  assert.deepEqual(days.map(d=>d.day),[28,56]);
  const weights=Array.from({length:rule.capacity},(_,i)=>({id:'fixture-'+i,weight:i+1+(i===rule.capacity-1?1:0)}));
  const order=weights.map(w=>w.id);
  const allocated=pointsReference(rule,weights,order);
  assert.equal(allocated.status,'calculated-reference');
  assert.equal(allocated.allocations.reduce((s,r)=>s+r.amount,0),rule.points);
  assert.ok(allocated.allocations.every(r=>Number.isSafeInteger(r.amount)&&r.amount>=0));
  const placement=placementReference(rule).reduce((s,r)=>s+r.amount*(r.count??1),0);
  const half=participationReference(rule).installment;
  assert.equal(half*rule.capacity,days[0].total);
  assert.equal(half*rule.capacity+rule.points+placement,days[1].total);
  assert.equal(days[0].total+days[1].total,rule.pool);
  world[0]+=days[0].total;world[1]+=days[1].total;
 }
 assert.deepEqual(world,[676800,1723200]);
});
test('settlement calculation refuses incomplete, zero and unresolved remainder inputs',()=>{
 const rule=competitionRewards('IT-1');
 const weights=Array.from({length:rule.capacity},(_,i)=>({id:'fixture-'+i,weight:0}));
 assert.equal(pointsReference(rule,weights.slice(1)).status,'pending-incomplete');
 assert.equal(pointsReference(rule,weights).status,'pending-zero-denominator');
 assert.equal(largestRemainder(1,[{id:'a',weight:1},{id:'b',weight:1}]).status,'pending-tiebreak');
 assert.throws(()=>pointsReference(rule,weights.map(w=>({...w,id:'duplicate'}))));
 assert.throws(()=>pointsReference(rule,weights.map((w,i)=>({...w,weight:i===0?-1:0}))));
});
test('explicit hypothetical remainder order is deterministic independent of input order',()=>{
 const weights=[{id:'a',weight:1},{id:'b',weight:1},{id:'c',weight:0}];
 const order=['b','a','c'];
 const map=rows=>Object.fromEntries(rows.map(r=>[r.id,r.amount]));
 const a=largestRemainder(3,weights,order),b=largestRemainder(3,[...weights].reverse(),order);
 assert.equal(a.status,'calculated-reference');
 assert.deepEqual(map(a.allocations),{a:1,b:2,c:0});
 for(const row of b.allocations)assert.equal(row.amount,map(a.allocations)[row.id]);
});
test('future odd installment is not silently rounded by current shared schedule',()=>{
 const r=competitionRewards('IT-1');
 assert.throws(()=>plannedRewardInstallments({...r,participation:r.participation+1}));
});


import {planRewardSettlement,rewardPostingIntents,reconcileRewardPlan} from '../backend/src/reward-settlement-plan.mjs';
import {encodeLedgerLinesV1} from '../backend/src/economic-evidence-codec.mjs';
import {participationInstallments} from '../assets/competition-rewards.mjs';
const rewardFixture=day=>{
 const clubs=JSON.parse(readFileSync(new URL('../data/clubs.json',import.meta.url),'utf8'));
 const countries=['BR','DE','ENG','ES','FR','IT','NL','PT'];
 const byCountry=c=>clubs.filter(x=>x.countryId===c).map(x=>c+'-'+x.clubId);
 const competitions=REWARD_IDS.map(competitionId=>{
  const cup=competitionId.startsWith('int-');
  const entrants=cup?countries.flatMap(c=>byCountry(c).slice(competitionId==='int-1'?0:3,competitionId==='int-1'?3:6)):
   byCountry(competitionId.split('-')[0]).slice(competitionId.endsWith('-1')?0:16,competitionId.endsWith('-1')?16:32);
  const table=entrants.map((clubId,i)=>({clubId,rank:i+1,played:cup?6:30,points:cup?6:30}));
  const outcomes=cup?entrants.map((clubId,i)=>({clubId,outcome:['champion','runnerUp',...Array(2).fill('semifinalLoser'),...Array(4).fill('quarterfinalLoser'),...Array(4).fill('playoffLoser'),...Array(12).fill('leagueEliminated')][i]})):undefined;
  return {competitionId,entrants,table,outcomes};
 });
 return {generation:'11111111-1111-4111-8111-111111111111',season:1,day,rewardVersion:'draft-5',evidenceHash:'a'.repeat(64),competitions};
};
const rewardBinding={manifestHash:'b'.repeat(64),configVersion:'synthetic',actorId:'fixture',holdId:'fixture-budget'};
const receiptFor=(i,n)=>({id:'tx-'+n,business_key:i.businessKey,request_key:i.requestKey,purpose:i.purpose,
 actor_kind:i.actorKind,actor_id:i.actorId,config_version:i.configVersion,source_id:i.sourceId,generation:i.generation,
 season:i.season,day:i.day,hold_id:i.holdId,reversal_of:null,lines_json:encodeLedgerLinesV1(i.lines)});
test('#776 full-world inert planner: both paydays, exact component conservation and stable permutations',()=>{
 const first=planRewardSettlement(rewardFixture(28)),last=planRewardSettlement(rewardFixture(56));
 assert.equal(first.rows.length,304);assert.equal(last.rows.length,912);
 assert.deepEqual([first.totalBaseCc,last.totalBaseCc,first.annualBudgetBaseCc],[676800,1723200,2400000]);
 assert.deepEqual([first.startingHoldBaseCc,first.endingHoldBaseCc,last.startingHoldBaseCc,last.endingHoldBaseCc],[2400000,1723200,1723200,0]);
 const input=rewardFixture(56);
 input.competitions.reverse().forEach(c=>{c.entrants.reverse();c.table.reverse();c.outcomes?.reverse()});
 assert.deepEqual(planRewardSettlement(input),last);
 const intents=rewardPostingIntents(last,rewardBinding);
 assert.equal(intents.length,888);assert.ok(intents.every(i=>i.lines.length===2&&i.lines[0].amountCc>0&&i.lines[0].amountCc+i.lines[1].amountCc===0));
 assert.equal(new Set(intents.map(i=>i.businessKey)).size,intents.length);
 assert.ok(intents.every(i=>i.requestKey.length<=160));
 assert.deepEqual(rewardPostingIntents(last,{...rewardBinding,manifestHash:'c'.repeat(64)}).map(i=>i.businessKey),intents.map(i=>i.businessKey));
});
test('#776 rejects unsupported scope, incomplete or inconsistent evidence projections',()=>{
 for(const mutate of [
  x=>{x.day=0},x=>{x.rewardVersion='draft-4'},x=>{x.evidenceHash='bad'},x=>{x.competitions.pop()},
  x=>{x.competitions[0].entrants[0]='fake'},x=>{x.competitions[0].entrants[1]=x.competitions[0].entrants[0]},
  x=>{x.competitions[0].table[0].played=29},x=>{x.competitions[0].table[0].rank=2},
  x=>{x.competitions[0].table.forEach(t=>t.points=0)},x=>{x.competitions[16].outcomes[0].outcome='runnerUp'},
  x=>{const a=x.competitions[16].outcomes;[a[0].outcome,a[23].outcome]=[a[23].outcome,a[0].outcome]}
 ]){const x=rewardFixture(56);mutate(x);assert.throws(()=>planRewardSettlement(x));}
});
test('#776 rank wins equal remainder, independent of club identity or input ordering',()=>{
 const input=rewardFixture(56),cup=input.competitions.find(c=>c.competitionId==='int-1');
 // With equal points this pool is divisible; change weights to create a tied cutoff.
 cup.table.forEach((t,i)=>{t.points=i===0?7:6});
 // Move a lexically later club into a higher tied rank without changing the top 12.
 [cup.table[1].rank,cup.table[11].rank]=[cup.table[11].rank,cup.table[1].rank];
 cup.table.sort((a,b)=>a.rank-b.rank);
 const plan=planRewardSettlement(input),pointRows=plan.rows.filter(r=>r.competitionId==='int-1'&&r.component==='points');
 const expected=pointsReference(competitionRewards('int-1'),cup.table.map(t=>({id:t.clubId,weight:t.points})),cup.table.map(t=>t.clubId));
 assert.deepEqual(Object.fromEntries(pointRows.map(r=>[r.clubKey,r.amountBaseCc])),Object.fromEntries([...expected.allocations].sort((a,b)=>a.id<b.id?-1:1).map(r=>[r.id,r.amount])));
 const byClub=new Map(pointRows.map(r=>[r.clubKey,r.amountBaseCc]));
 assert.equal(byClub.get(cup.table[1].clubId),2384);
 assert.equal(byClub.get(cup.table[10].clubId),2384);
 assert.equal(byClub.get(cup.table[11].clubId),2383);
 assert.equal(largestRemainder(1,[{id:'z',weight:1},{id:'a',weight:1}],['z','a']).allocations[0].amount,1);
});
test('#776 future odd award splits per club, never by rounding the aggregate',()=>{
 const rule={...competitionRewards('IT-1'),participationReference:6001,participation:6001*16};
 assert.deepEqual(participationInstallments(rule),[3000,3001]);
 assert.deepEqual(participationInstallments({participationReference:Number.MAX_SAFE_INTEGER,participation:Number.MAX_SAFE_INTEGER,capacity:1}),[4503599627370495,4503599627370496]);
 assert.equal(plannedRewardInstallments(rule)[0].participation,48000);
 assert.equal(plannedRewardInstallments(rule)[1].participation,48016);
});
test('#776 receipt reconciliation: unknown, pending, resumed, complete, mismatch and reversal',()=>{
 const plan=planRewardSettlement(rewardFixture(28)),intents=rewardPostingIntents(plan,rewardBinding);
 const receipts=intents.map(receiptFor),base={receipts:[],reversedIds:[],holdRemainingBaseCc:plan.startingHoldBaseCc,ledgerOk:true};
 assert.equal(reconcileRewardPlan(plan,rewardBinding).status,'unknown');
 assert.equal(reconcileRewardPlan(plan,rewardBinding,base).missingKeys.length,304);
 const partial={...base,receipts:receipts.slice(0,1),holdRemainingBaseCc:plan.startingHoldBaseCc-intents[0].lines[0].amountCc};
 assert.deepEqual(reconcileRewardPlan(plan,rewardBinding,partial).missingKeys,intents.slice(1).map(i=>i.businessKey));
 const complete={...base,receipts:[...receipts].reverse(),holdRemainingBaseCc:plan.endingHoldBaseCc};
 assert.deepEqual(reconcileRewardPlan(plan,rewardBinding,complete),{status:'complete',missingKeys:[],paidBaseCc:plan.totalBaseCc});
 for(const bad of [{...complete,holdRemainingBaseCc:0},{...complete,ledgerOk:false},{...complete,reversedIds:[receipts[0].id]},
  {...complete,receipts:[...receipts,receipts[0]]},{...complete,receipts:[{...receipts[0],source_id:'changed'},...receipts.slice(1)]},
  {...complete,receipts:[{...receipts[0],lines_json:'[]'},...receipts.slice(1)]}])
  assert.equal(reconcileRewardPlan(plan,rewardBinding,bad).status,'mismatch');
});


test('#776 canonical aggregate schedule matches per-competition installments and Admin Rewards rendering',async()=>{
 const totals=rewardTotals();
 const schedule=plannedRewardInstallments(totals);
 for(const [i,day] of [28,56].entries()){
  const expected=REWARD_IDS.map(id=>plannedRewardInstallments(competitionRewards(id))[i]);
  assert.equal(schedule[i].day,day);
  for(const key of ['participation','points','placement','total'])
   assert.equal(schedule[i][key],expected.reduce((s,row)=>s+row[key],0));
 }
 assert.deepEqual(schedule.map(x=>x.total),[676800,1723200]);
 assert.throws(()=>plannedRewardInstallments({...totals,participation:totals.participation+1}));
 assert.throws(()=>plannedRewardInstallments({...totals,capacity:304}));
 const {renderAdminRewards}=await import('../tools/render-competition-rewards.mjs');
 const html=renderAdminRewards([],String);
 assert.match(html,/data-reward-amount="676800"/);
 assert.match(html,/data-reward-amount="1723200"/);
});


test('#830 Rewards presentation scales only completed base calculations and preserves canonical settlement',async()=>{
 const {rewardBaseToPublicCc,formatRewardBaseAmount}=await import('../assets/reward-cc-presentation.mjs');
 const {renderRewardCard,renderCompetitionRewards,renderAdminRewards,refreshRewardAmounts}=await import('../tools/render-competition-rewards.mjs');
 const {isAllowlistedPublicPath}=await import('../tools/publication-guard.mjs');
 assert.equal(rewardTotals().pool,2400000);
 assert.equal(rewardBaseToPublicCc(rewardTotals().pool),2400000000);
 assert.deepEqual(plannedRewardInstallments(rewardTotals()).map(x=>rewardBaseToPublicCc(x.total)),[676800000,1723200000]);
 for(const [locale,expected] of Object.entries({en:'2.4B',it:'2,4 mld',de:'2,4 Mrd.',es:'2,4 mil M',fr:'2,4 Md'}))assert.equal(formatRewardBaseAmount(2400000,locale),expected+' $CC');
 assert.equal(formatRewardBaseAmount(1723200,'en',{exact:true}),'1,723,200,000 $CC');
 assert.equal(formatRewardBaseAmount(133333.333,'en',{average:true,exact:true}),'≈ 133,333,000 $CC');
 assert.equal(formatRewardBaseAmount(0),'0 $CC');
 for(const invalid of [null,undefined,NaN,Infinity,-1,1.5,Number.MAX_SAFE_INTEGER])assert.equal(formatRewardBaseAmount(invalid),'—');
 for(const id of REWARD_IDS){
  const rule=competitionRewards(id),installments=plannedRewardInstallments(rule);
  assert.equal(installments.reduce((n,x)=>n+rewardBaseToPublicCc(x.total),0),rewardBaseToPublicCc(rule.pool));
  assert.equal([rule.participation,rule.points,rule.placement].reduce((n,x)=>n+rewardBaseToPublicCc(x),0),rewardBaseToPublicCc(rule.pool));
  const generated=readFileSync(new URL('../competitions/'+id.toLowerCase()+'/index.html',import.meta.url),'utf8');
  assert.equal(refreshRewardAmounts(generated),generated,id+' first paint parity');
  assert.equal(refreshRewardAmounts(renderCompetitionRewards(id)),renderCompetitionRewards(id));
  assert.match(renderRewardCard(id),new RegExp('data-reward-amount="'+rule.pool+'"'));
 }
 for(const path of ['competitions/index.html','admin/rewards/index.html']){
  const generated=readFileSync(new URL('../'+path,import.meta.url),'utf8');
  assert.equal(refreshRewardAmounts(generated),generated,path+' first paint parity');
 }
 assert.match(renderAdminRewards([],String),/data-reward-amount="2400000">2\.4B \$CC/);
 const legacyStatus='<p class="admin-rewards-message" role="status" aria-live="polite" data-admin-rewards-status data-app-i18n="rewardChecking">Checking access…</p>';
 const pendingStatus='<p class="admin-rewards-message" role="status" aria-live="polite" data-admin-rewards-status hidden></p>';
 assert.equal(refreshRewardAmounts(legacyStatus),pendingStatus);
 assert.equal(refreshRewardAmounts(pendingStatus),pendingStatus);
 const original='<span data-reward-amount="160000">160,000 $CC</span>';
 assert.equal(refreshRewardAmounts(original),'<span data-reward-amount="160000">160M $CC</span>');
 assert.equal(refreshRewardAmounts(refreshRewardAmounts(original)),refreshRewardAmounts(original));
 for(const day of [28,56]){
  const plan=planRewardSettlement(rewardFixture(day));
  assert.equal(plan.rows.reduce((n,row)=>n+rewardBaseToPublicCc(row.amountBaseCc),0),rewardBaseToPublicCc(plan.totalBaseCc));
  assert.equal(plan.rewardVersion,'draft-5');
 }
 for(const path of ['assets/cc-denomination.mjs','assets/cc-amount-format.mjs','assets/reward-cc-presentation.mjs'])assert.equal(isAllowlistedPublicPath(path),true,path);
});

test('S0-01: per-club Rewards visibility follows canonical kickoff, not amounts or route selection',()=>{
 const authoritative=(seasonNumber,phase,day)=>({source:'authoritative',worldStatus:'ready',world:{seasonNumber,phase,day}});
 assert.equal(rewardClubTableVisible(undefined),false);
 assert.equal(rewardClubTableVisible({source:'authoritative',worldStatus:'pending',world:null}),false);
 assert.equal(rewardClubTableVisible({source:'authoritative',worldStatus:'unavailable',world:null}),true,'settled failure remains visible as unavailable');
 assert.equal(rewardClubTableVisible(authoritative(0,'unstarted',0)),false);
 assert.equal(rewardClubTableVisible(authoritative(1,'preparing',0)),false);
 assert.equal(rewardClubTableVisible(authoritative(1,'active',1)),true,'legitimate zero estimates before payday remain visible');
 assert.equal(rewardClubTableVisible(authoritative(1,'closed',56)),true);
 assert.equal(rewardClubTableVisible(authoritative(2,'preparing',0)),true,'later seasons and historical views retain existing behavior');
 assert.equal(rewardClubTableVisible(authoritative(2,'active',20)),true);
 assert.equal(rewardClubTableVisible({source:'dev',current:{season:0,day:0}},true),false);
 assert.equal(rewardClubTableVisible({source:'dev',current:{season:1,day:1}},true),true);
 assert.equal(rewardClubTableVisible({source:'dev',current:{season:1,day:1}},false),false,'source switch cannot use stale DEV clock');
 assert.equal(rewardClubTableVisible(authoritative(1,'active',1),true),false,'source switch cannot use stale public clock');
});

test('mounted Rewards follows the canonical world publisher and disposes with the page',async()=>{
 const {runInNewContext}=await import('node:vm');
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const listeners=new Map();
 const window={
  addEventListener(name,fn){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(fn)},
  removeEventListener(name,fn){listeners.get(name)?.delete(fn)}
 };
 const emit=name=>{for(const fn of listeners.get(name)||[])fn()};
 const node=()=>({dataset:{},hidden:false,textContent:'',setAttribute(k,v){this[k]=v},append(){},querySelectorAll(){return []}});
 const panel=node(),status=node(),heading=node(),legend=node(),table=node(),tbody=node();
 const note={textContent:'reference'};
 const map={'[data-season-reward-rows]':tbody,'[data-season-reward-status]':status,'[data-season-reward-legend]':legend,'[data-season-reward-table]':panel,'#reward-calculation-note':note};
 const competition={dataset:{competitionRewards:'IT-1'},isConnected:true,querySelector:key=>map[key],insertBefore(a,b){a.nextElementSibling=b;b.nextElementSibling=null}};
 table.querySelector=()=>heading;
 tbody.closest=()=>table;tbody.innerHTML='<tr data-reward-placeholder></tr>';tbody.querySelector=()=>tbody.innerHTML.includes('data-reward-placeholder')?{}:null;
 let renders=0;
 tbody.replaceChildren=()=>{renders++;tbody.innerHTML='rows'};
 legend.nextElementSibling=panel;
 const document={documentElement:{lang:'en'},querySelector:()=>null,querySelectorAll:()=>[],createElement:node};
 window.document=document;
 let disconnected=0,model=null;
 const sandbox={window,document,location:{pathname:'/'},MutationObserver:class{observe(){}disconnect(){disconnected++}},
  rewardClubTableVisible,rewardSeasonFinished,seasonRewardReference:()=>model,formatRewardBaseAmount:String};
 runInNewContext(read('assets/world-clock-adapter.js'),sandbox);
 const code=read('assets/rewards-ui.mjs').replace(/^import .*;\r?\n/gm,'').replace(/\bexport function /g,'function ');
 runInNewContext(code,sandbox);
 const state=window.fcWorldState;
 const world=(revision,seasonNumber,day,phase)=>({schemaVersion:1,generation:'11111111-1111-4111-8111-111111111111',revision,seasonNumber,day,phase});
 const accept=(...args)=>assert.equal(state.acceptWorld(world(...args),state.beginRead()),true);
 window.fcCompetitionContext={selectedSeason:1,definition:{id:'IT-1'}};
 window.fcCompetitionSeasonReadState={id:'IT-1',season:1,state:'available'};
 const dispose=window.fcMountCompetitionRewards(competition);
 assert.equal(window.fcMountCompetitionRewards(competition),dispose,'mount is idempotent');
 assert.equal(panel.hidden,true,'cold world');
 accept(1,0,0,'unstarted');assert.equal(panel.hidden,true,'Season 0');
 accept(2,1,0,'preparing');assert.equal(panel.hidden,true,'preparing Season 1');
 model={rows:[{id:'IT-1',club:{primaryName:'Fixture',countryId:'IT',clubId:1},amount:100}],pending:false};
 accept(3,1,1,'active');assert.equal(panel.hidden,false);assert.equal(renders,1);assert.equal(heading.textContent,'Estimated rewards');
 accept(4,1,2,'active');emit('fc:source-change');assert.equal(renders,1,'unchanged model is not rebuilt');
 accept(5,1,56,'closed');assert.equal(heading.textContent,'Rewards');assert.equal(panel.nextElementSibling,legend);assert.equal(renders,1);
 model=null;assert.equal(state.unavailable(state.beginRead()),true);assert.equal(panel.hidden,false);assert.equal(status.hidden,false);assert.equal(table['aria-busy'],'false');
 window.fcDebugEnabled=true;state.setSource({kind:'dev',current:{season:0,day:0}});assert.equal(panel.hidden,true);
 state.setSource({kind:'dev',current:{season:1,day:1}});assert.equal(panel.hidden,false);
 dispose();dispose();assert.equal(disconnected,1);
 assert.ok([...listeners.values()].every(group=>group.size===0),'all scoped DOM event listeners removed');
 state.setSource({kind:'dev',current:{season:0,day:0}});assert.equal(panel.hidden,false,'disposed scope never updates');
 const second=window.fcMountCompetitionRewards(competition);assert.notEqual(second,dispose);assert.equal(panel.hidden,true,'remount sees latest world');second();
 assert.equal(disconnected,2);
});


test('Rewards presentation selectors use only the canonical FC namespace',()=>{
 const css=readFileSync('assets/competition-rewards.css','utf8');
 const suffixes=["calculation","footnote","legend-split","list","note","per-club","schedule","season"];
 for(const suffix of suffixes){
  assert.match(css,new RegExp('\\.fc-reward-'+suffix+'(?![\\w-])'));
  assert.doesNotMatch(css,new RegExp('\\.fa-reward-'+suffix+'(?![\\w-])'));
 }
});


test('SL-05 Admin Rewards reads stay silent pending and retain genuine localized failures',()=>{
 const source=readFileSync(new URL('../assets/rewards-ui.mjs',import.meta.url),'utf8');
 const start=source.indexOf(' async function check(){'),end=source.indexOf(' void check();',start);
 assert.ok(start>=0&&end>start);
 const check=source.slice(start,end);
 assert.match(check,/content\.hidden=true;status\.hidden=true;delete status\.dataset\.appI18n;status\.textContent=''/);
 assert.doesNotMatch(check,/rewardChecking|Checking access/);
 assert.match(check,/if\(id!==ticket\)return;/);
 assert.match(check,/host\.dataset\.adminAccess='granted';content\.hidden=false;status\.hidden=true/);
 assert.match(check,/host\.dataset\.adminAccess='denied';content\.hidden=true;status\.hidden=false/);
 assert.match(check,/rewardForbidden':'rewardUnavailable/);
 assert.match(check,/window\.fcAppRenderLanguage\?\.\(\)/);
});
