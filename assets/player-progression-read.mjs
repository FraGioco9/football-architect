/** D12-08: per-mounted-player, in-memory read session.
 * The host owns the canonical world adapter and navigation lifecycle.
 * No polling, persistent storage, fabricated history or writes.
 */
import {PROGRESSION_KEYS,progressionChartQuery,buildProgressionChart} from './player-progression-model.mjs';
const worldKeys=['generation','revision','seasonNumber','day','phase'];
const whole=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const sameWorld=(a,b)=>!!a&&!!b&&worldKeys.every(k=>a[k]===b[k]);
const vector=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===20&&PROGRESSION_KEYS.every(k=>Object.hasOwn(v,k)&&whole(v[k],1,99));
const equalVectors=(a,b)=>vector(a)&&vector(b)&&PROGRESSION_KEYS.every(k=>a[k]===b[k]);
const coverageStates=['available','partial','empty','unavailable'];
const abort=()=>Object.assign(Error('progression_read_cancelled'),{name:'AbortError'});
const stale=()=>Object.assign(Error('stale_world'),{status:409});
const unavailable=()=>Error('player_progression_unavailable');
const isStale=e=>e?.status===409||e?.message==='stale_world';
function worldLease(state){
 const w=state?.world;
 if(state?.source!=='authoritative'||state.worldStatus!=='ready'||!whole(state.sourceRevision)||!w||
  typeof w.generation!=='string'||!w.generation||!whole(w.revision)||!whole(w.seasonNumber)||!whole(w.day,0,56)||
  !(w.phase==='unstarted'?w.seasonNumber===0&&w.day===0:w.seasonNumber>0&&
   (w.phase==='preparing'?w.day===0:w.phase==='active'?w.day>=1:w.phase==='closed'&&w.day===56)))return null;
 return JSON.stringify([state.sourceRevision,...worldKeys.map(k=>w[k])]);
}
function validate(payload,id,representation){
 if(!payload||payload.playerId!==id||payload.view!==representation||!coverageStates.includes(payload.coverage?.status)||
  typeof payload.asOfUtc!=='string'||!Number.isFinite(Date.parse(payload.asOfUtc)))throw unavailable();
 if(representation==='chart'){
  // Validates all 20 vectors and every event, even with no selected series.
  if(!Array.isArray(payload.availableSeasons)||payload.availableSeasons.some(s=>!whole(s))||
   new Set(payload.availableSeasons).size!==payload.availableSeasons.length)throw unavailable();
  buildProgressionChart(payload,[]);
 }else{
  if(payload.interval?.kind!=='last_28'||!payload.deltas||Object.keys(payload.deltas).length!==20||
   PROGRESSION_KEYS.some(k=>!Object.hasOwn(payload.deltas,k)||
    !(payload.deltas[k]===null||whole(payload.deltas[k],0,98))))throw unavailable();
  if(payload.coverage.status==='available'&&payload.endAttributes!==null){
   if(!vector(payload.endAttributes)||PROGRESSION_KEYS.some(k=>payload.deltas[k]===null||payload.deltas[k]>=payload.endAttributes[k]))throw unavailable();
  }else if(payload.endAttributes!==null||PROGRESSION_KEYS.some(k=>payload.deltas[k]!==null))throw unavailable();
 }
 return payload;
}
function chartMatches(payload,state){
 return payload.interval?.kind===state.period&&
  (state.period!=='season'||state.season===null||payload.interval.season===state.season);
}
/** Only produce arrows for a complete relevant career intersection and the
 * exact current public attribute vector. Unknown is never a verified zero. */
export function progressionOverviewDeltas(payload,currentAttributes){
 if(payload?.coverage?.status!=='available'||payload.interval?.kind!=='last_28'||!equalVectors(payload.endAttributes,currentAttributes))return null;
 if(payload.view==='overview')return PROGRESSION_KEYS.every(k=>whole(payload.deltas?.[k],0,98))?Object.fromEntries(PROGRESSION_KEYS.map(k=>[k,payload.deltas[k]])):null;
 if(payload.view!=='chart'||!vector(payload.startAttributes))return null;
 const entries=PROGRESSION_KEYS.map(k=>[k,payload.endAttributes[k]-payload.startAttributes[k]]);
 return entries.every(([,v])=>whole(v,0,98))?Object.fromEntries(entries):null;
}
export function createProgressionReadSession({id,getState,waitForWorld,revalidateWorld,fetchJson}){
 if(!whole(id,1)||[getState,waitForWorld,revalidateWorld,fetchJson].some(f=>typeof f!=='function'))throw TypeError('invalid_progression_session');
 let epoch=0,disposed=false,identity=null;
 const cached=new Map(),pending=new Map();
 function clear(){epoch++;for(const entry of pending.values())entry.controller.abort();pending.clear();cached.clear();identity=null;}
 function sync(){
  const lease=worldLease(getState());
  if(identity!==null&&lease!==identity)clear();
  identity=lease;
  return lease;
 }
 const current=(entry)=>!disposed&&!entry.controller.signal.aborted&&entry.epoch===epoch;
 const assertCurrent=entry=>{if(!current(entry))throw abort();};
 function fresh(entry,lease){
  assertCurrent(entry);
  if(worldLease(getState())!==lease)throw stale();
 }
 async function run(entry,path,representation,state){
  const signal=entry.controller.signal;
  // Wait for the existing shared authoritative world, not a fictional
  // DEV clock. Each navigation/source invalidation is owned by the host.
  await waitForWorld({signal});assertCurrent(entry);
  for(let attempt=0;attempt<2;attempt++){
   const lease=worldLease(getState());
   if(!lease)throw unavailable();
   try{
    const before=getState().world;
    const payload=validate(await fetchJson(path,{signal}),id,representation);
    fresh(entry,lease);
    if(!sameWorld(before,payload.world))throw stale();
    if(representation==='chart'&&!chartMatches(payload,state))throw unavailable();
    // A held response can outlive a remote reset. Recheck canonical world
    // once after the new response. No extra reads for local selection or
    // already verified matching cache entries.
    const latest=await revalidateWorld({signal});assertCurrent(entry);
    if(!sameWorld(latest,payload.world)||worldLease(getState())!==lease)throw stale();
    identity=lease;
    return {payload,lease,epoch:entry.epoch};
   }catch(error){
    assertCurrent(entry);
    if(!isStale(error)||attempt===1)throw error;
    // One retry only. Clear stale cached results without cancelling this
    // retry; caller lifecycle invalidation still wins via epoch and signal.
    cached.clear();
    await revalidateWorld({signal});assertCurrent(entry);
   }
  }
  throw stale();
 }
 function read(path,representation,state=null,{fresh=false}={}){
  if(disposed)return Promise.reject(abort());
  const lease=sync();
  const prior=cached.get(path);
  if(!fresh&&lease&&prior?.lease===lease)return Promise.resolve(prior);
  if(fresh)cached.delete(path);
  const old=pending.get(path);
  if(old)return old.promise;
  const entry={epoch,controller:new AbortController(),promise:null};
  entry.promise=run(entry,path,representation,state).then(result=>{
   assertCurrent(entry);
   if(worldLease(getState())!==result.lease)throw stale();
   cached.set(path,result);return result;
  }).finally(()=>{if(pending.get(path)===entry)pending.delete(path);});
  pending.set(path,entry);return entry.promise;
 }
 const base='/api/players/'+id+'/progression';
 const chartPath=state=>{const q=progressionChartQuery(state).toString();return base+(q?'?'+q:'');};
 function chart(state,{fresh=false}={}){
  const path=chartPath(state);
  // A new temporal selection cancels only obsolete chart work, not an
  // independent Overview consumer. Ticket guards remain mandatory in host.
  for(const [key,entry] of pending)if(key!==path&&key!==base+'?view=overview'){entry.controller.abort();pending.delete(key);}
  return read(path,'chart',state,{fresh:fresh||state.period==='last_24h'});
 }
 function overview(currentAttributes){
  const lease=sync(),last28=cached.get(base+'?period=last_28');
  if(lease&&last28?.lease===lease){
   const deltas=progressionOverviewDeltas(last28.payload,currentAttributes);
   if(deltas)return Promise.resolve({...last28,deltas,derived:true});
  }
  return read(base+'?view=overview','overview').then(result=>({...result,deltas:progressionOverviewDeltas(result.payload,currentAttributes),derived:false}));
 }
 return Object.freeze({chart,overview,isCurrent(result){return !disposed&&!!result&&result.epoch===epoch&&worldLease(getState())===result.lease;},
  invalidate:clear,dispose(){disposed=true;clear();}});
}
/** Canonical anonymous GET helper; status 409 is preserved for bounded retry. */
export async function fetchProgressionJson(path,{signal,fetcher=globalThis.fetch}={}){
 const response=await fetcher(path,{signal,credentials:'omit',cache:'no-store',redirect:'error'});
 if(!response.ok)throw Object.assign(Error(response.status===409?'stale_world':'player_progression_unavailable'),{status:response.status});
 return response.json();
}

/** Accept only a world read which still owns the canonical source and read
 * revision. A late GET cannot replace a newer shell refresh/reset. */
export async function revalidateProgressionWorld({canonical,adapter,fetchJson=fetchProgressionJson,signal,publish}){
 const before=canonical?.get?.();
 if(before?.source!=='authoritative'||before.worldStatus!=='ready')throw stale();
 const payload=await fetchJson('/api/world',{signal});
 if(signal?.aborted)throw abort();
 const current=canonical.get();
 if(current.source!=='authoritative'||current.sourceRevision!==before.sourceRevision||
  current.readRevision!==before.readRevision||current.worldStatus!=='ready'||
  !sameWorld(current.world,before.world))throw stale();
 if(!adapter?.validPublicWorld(payload?.world))throw unavailable();
 if(!sameWorld(current.world,payload.world)){
  if(publish(payload.world)===false)throw stale();
 }
 return payload.world;
}
