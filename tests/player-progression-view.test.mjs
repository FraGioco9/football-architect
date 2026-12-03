import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROGRESSION_KEYS,PROGRESSION_GROUPS,parseProgressionState,selectedProgressionAttributes,writeProgressionState,progressionChartQuery,toggleProgressionAttribute,toggleProgressionGroup,progressionYAxis,buildProgressionChart} from '../assets/player-progression-model.mjs';
const vector=v=>Object.fromEntries(PROGRESSION_KEYS.map(k=>[k,v]));
const time='2026-12-03T14:32:18.000Z';
const day=d=>({season:1,day:d});
const boundary=(d,edge)=>({...day(d),edge,atUtc:null});
const change=(ref,before,after,dayNumber=3)=>({...day(dayNumber),eventRef:ref,committedAt:time,changes:[{attribute:'passing',before,after,delta:after-before,sources:['natural_development']}]});
const chart=()=>({view:'chart',interval:{kind:'season',season:1,firstDay:day(0),lastDay:day(7),fromUtc:null,toUtc:null},
 coverage:{status:'partial',reason:'incomplete_history',start:boundary(2,'before_events'),end:boundary(5,'after_events')},
 startAttributes:vector(60),endAttributes:{...vector(60),passing:63},events:[change('p1',60,61),change('p2',61,63)]});
test('D12 presentation keys match the existing Player Detail groups',()=>{
 const source=readFileSync(new URL('../assets/player-detail.js',import.meta.url),'utf8');
 for(const [group,keys] of Object.entries(PROGRESSION_GROUPS)){
  const match=source.match(new RegExp(group+':\\[([^\\]]+)\\]'));
  assert.ok(match,group);assert.deepEqual([...match[1].matchAll(/'([^']+)'/g)].map(m=>m[1]),keys);
 }
 assert.equal(PROGRESSION_KEYS.length,20);
});
test('D12 canonical selection distinguishes default, explicit none and ordered manual attributes',()=>{
 const defaults=parseProgressionState('');
 assert.deepEqual(defaults,{period:'season',season:null,selection:null});
 assert.deepEqual(selectedProgressionAttributes(defaults,['vision','passing']),['passing','vision']);
 assert.deepEqual(parseProgressionState('attributes=none').selection,[]);
 assert.deepEqual(parseProgressionState('attributes=vision,passing').selection,['passing','vision']);
 for(const q of ['attributes=passing,passing','attributes=private','attributes=none,passing','attributes=passing&attributes=vision'])assert.equal(parseProgressionState(q).selection,null);
 const manual={period:'last_7',season:null,selection:[]};
 assert.equal(writeProgressionState('view=overview&season=3&returnPage=4',manual).get('attributes'),'none');
 assert.equal(writeProgressionState('returnPage=4',manual).get('returnPage'),'4');
 assert.equal(progressionChartQuery({...manual,selection:['passing']}).toString(),'period=last_7');
});
test('D12 explicit Season 0, invalid periods, duplicate filters and tab cleanup',()=>{
 assert.equal(parseProgressionState('season=0').season,0);
 assert.equal(parseProgressionState('period=last_28&season=2').season,null);
 assert.equal(parseProgressionState('period=all_time&period=last_7').period,'season');
 assert.equal(parseProgressionState('season=2',{availableSeasons:[0,1]}).season,null);
 assert.equal(writeProgressionState('',{period:'season',season:2,selection:null}).toString(),'view=progression&season=2');
 assert.equal(writeProgressionState('view=history&period=last_7&season=2&attributes=none&returnPage=1',{}, {active:false}).toString(),'view=history&returnPage=1');
});
test('D12 local group and attribute toggles preserve explicit empty state',()=>{
 let state={period:'all_time',season:null,selection:null};
 state=toggleProgressionAttribute(state,'passing',['passing','vision']);
 assert.deepEqual(state.selection,['vision']);
 state=toggleProgressionGroup(state,'mental');
 assert.deepEqual(state.selection,PROGRESSION_GROUPS.mental);
 state=toggleProgressionGroup(state,'mental');
 assert.deepEqual(state.selection,[]);
 assert.equal(state.period,'all_time');
});
test('D12 shared absolute integer axis stays within 1–99 with minimum span',()=>{
 for(const values of [[1],[99],[60],[43,45],[1,99],[17,94]]){
  const a=progressionYAxis(values);
  assert.ok(a.min>=1&&a.max<=99&&a.max-a.min>=10);
  assert.ok(values.every(v=>v>=a.min&&v<=a.max));
  assert.ok(a.ticks.every(Number.isInteger));
 }
 assert.equal(progressionYAxis([]),null);
 assert.throws(()=>progressionYAxis([100]),/invalid_progression_values/);
});
test('D12 step model clips coverage and preserves distinct coincident events',()=>{
 const m=buildProgressionChart(chart(),['passing','vision']);
 assert.deepEqual(m.domain,{min:0,max:7,coverageMin:2,coverageMax:5,clock:'sporting'});
 assert.deepEqual(m.series[0].points,[{x:2,y:60},{x:3,y:60},{x:3,y:61},{x:3,y:61},{x:3,y:63},{x:5,y:63}]);
 assert.deepEqual(m.series[1].points,[{x:2,y:60},{x:5,y:60}]);
 assert.deepEqual(m.markers.map(x=>[x.id,x.order,x.x,x.committedAt]),[['p1:passing',0,3,time],['p2:passing',1,3,time]]);
 assert.equal(buildProgressionChart(chart(),[]).status,'no_selection');
 assert.throws(()=>buildProgressionChart({...chart(),endAttributes:vector(60)},['vision']),/invalid_progression_end/);
});
test('D12 uses real UTC coordinates and rejects fictitious/out-of-order boundaries',()=>{
 const c=chart(),from='2026-12-03T00:00:00.000Z',to='2026-12-04T00:00:00.000Z';
 c.interval={...c.interval,kind:'last_24h',firstDay:null,lastDay:null,fromUtc:from,toUtc:to};
 c.coverage={...c.coverage,start:{...c.coverage.start,atUtc:from},end:{...c.coverage.end,atUtc:to}};
 const m=buildProgressionChart(c,['passing']);
 assert.equal(m.domain.clock,'utc');assert.equal(m.markers[0].x,Date.parse(time));assert.equal(m.markers[1].x,m.markers[0].x);
 c.events[1].committedAt='2026-12-03T00:01:00.000Z';
 assert.throws(()=>buildProgressionChart(c,['passing']),/invalid_progression_event_order/);
});
test('D12 unknown is not a flat zero-change line; real baseline is a point',()=>{
 const c=chart();
 const unknown={...c,coverage:{status:'unavailable',start:null,end:null},startAttributes:null,endAttributes:null,events:[]};
 assert.deepEqual(buildProgressionChart(unknown,['passing']),{status:'unavailable',series:[],markers:[],domain:null,yAxis:null});
 const opening={...c,interval:{...c.interval,season:0,firstDay:{season:0,day:0},lastDay:{season:0,day:0}},coverage:{status:'available',start:{season:0,day:0,atUtc:time,edge:'instant'},end:{season:0,day:0,atUtc:time,edge:'instant'}},startAttributes:vector(60),endAttributes:vector(60),events:[]};
 const m=buildProgressionChart(opening,['passing']);
 assert.equal(m.domain.min,m.domain.max);assert.equal(m.markers.length,0);
});

import {progressionWords,progressionSeriesStyle,progressionXTicks,progressionMarkerDescription} from '../assets/player-progression-view.mjs';
test('D12 localizes renderer controls and actual sources in all supported languages',()=>{
 for(const locale of ['en','it','de','es','fr']){
  const w=progressionWords(locale);assert.equal(Object.keys(w).length,30);
  assert.ok(Object.values(w).every(v=>typeof v==='string'&&v.length));
  const label=progressionMarkerDescription({attribute:'passing',before:60,after:62,delta:2,season:1,day:3,committedAt:time,sources:['natural_development']},()=> 'Passing',locale);
  assert.match(label,/60 → 62 \(\+2\)/);assert.ok(label.includes(w.natural_development));
 }
});
test('D12 series identity is stable across selections and both themes',()=>{
 const styles=PROGRESSION_KEYS.map(progressionSeriesStyle);
 assert.equal(new Set(styles.map(s=>s.light)).size,20);assert.equal(new Set(styles.map(s=>s.dark)).size,20);
 assert.ok(new Set(styles.map(s=>s.dash)).size>1);
 assert.throws(()=>progressionSeriesStyle('xp'));
});
test('D12 axis ticks do not resample event coordinates',()=>{
 const utc={min:Date.parse('2026-12-03T00:00:00.000Z'),max:Date.parse('2026-12-04T00:00:00.000Z'),clock:'utc'};
 const ticks=progressionXTicks(utc,'last_24h','it',4);
 assert.equal(ticks.length,4);assert.equal(ticks[0].x,utc.min);assert.equal(ticks.at(-1).x,utc.max);
 const season=progressionXTicks({min:56,max:112,clock:'sporting'},'season','en');
 assert.equal(season[0].label,'0');assert.equal(season.at(-1).label,'56');
});
