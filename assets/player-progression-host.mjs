/** D12: public Player Detail chart mount, scoped to the existing shell lifetime. */
import {parseProgressionState,writeProgressionState,progressionChartQuery} from './player-progression-model.mjs';
import {createProgressionChartView} from './player-progression-view.mjs';
import {createProgressionReadSession,fetchProgressionJson} from './player-progression-read.mjs';
export function mountProgressionHost({host,id,locale,attributeLabel,groupLabel,keyAttributes}){
 const lifetime=new AbortController(),signal=lifetime.signal;
 const canonical=globalThis.fcWorldState,adapter=globalThis.fcWorldClockAdapter;
 let presentation=parseProgressionState(location.search),visible=false,player=null,profileState='loading';
 let response=null,result=null,status='loading',readKey=null,ticket=0,availableSeasons=[];
 let lastLease=null,disposed=false,suspended=false;
 const getState=()=>canonical?.get?.();
 const lease=()=>{const s=getState(),w=s?.world;return s?.source==='authoritative'&&s.worldStatus==='ready'&&w?JSON.stringify([s.sourceRevision,w.generation,w.revision,w.seasonNumber,w.day,w.phase]):null;};
 const session=createProgressionReadSession({id,getState,waitForWorld:args=>{
  if(!canonical?.waitForWorld)throw Error('World unavailable');
  return canonical.waitForWorld(args);
 },revalidateWorld:async({signal:readSignal})=>{
  const data=await fetchProgressionJson('/api/world',{signal:readSignal});
  if(!adapter?.validPublicWorld(data?.world))throw Error('World unavailable');
  const current=getState();
  if(current?.source!=='authoritative')throw Error('World source changed');
  if(!adapter.sameWorld(current.world,data.world))canonical.acceptWorld(data.world,canonical.beginRead());
  return data.world;
 },fetchJson:fetchProgressionJson});
 const view=createProgressionChartView({host,locale,attributeLabel,groupLabel,onStateChange:(next,kind)=>{
  if(!visible||disposed)return;
  presentation=next;write(kind==='period'?'push':'replace');
  if(kind==='period')load();else paint();
 },onRetry:()=>{readKey=null;load();}});
 function write(mode='replace'){
  if(!visible)return;
  const url=new URL(location.href);
  url.search=writeProgressionState(url.search,presentation).toString();
  const next=url.pathname+url.search+url.hash;
  if(next!==location.pathname+location.search+location.hash)history[mode+'State'](history.state,'',next);
 }
 function paint(){
  if(disposed||!visible)return;
  if(result&&!session.isCurrent(result)){response=null;result=null;status='loading';readKey=null;}
  view.render({state:presentation,keyAttributes:keyAttributes(player),response,status,availableSeasons});
 }
 function clear(){ticket++;session.invalidate();readKey=null;response=null;result=null;status='loading';availableSeasons=[];}
 function load(){
  if(disposed||suspended||!visible)return;
  if(profileState!=='ready'||!player){status=profileState==='loading'?'loading':'unavailable';paint();return;}
  const s=getState();
  if(s?.source==='dev'||s?.worldStatus==='unavailable'||!canonical){status='unavailable';paint();return;}
  const key=progressionChartQuery(presentation).toString();
  if(readKey===key){paint();return;}
  const current=++ticket;readKey=key;response=null;result=null;status='loading';paint();
  void session.chart(presentation).then(value=>{
   if(disposed||suspended||!visible||current!==ticket)return;
   if(!session.isCurrent(value)){readKey=null;status='error';paint();return;}
   result=value;response=value.payload;availableSeasons=response.availableSeasons;status='ready';paint();
  }).catch(()=>{
   if(disposed||suspended||!visible||current!==ticket)return;
   readKey=key;response=null;result=null;status='error';paint();
  });
 }
 function invalidated(){if(disposed)return;clear();paint();if(visible&&!suspended)load();}
 const unsubscribe=canonical?.subscribe?.(()=>{
  const next=lease();
  if(next!==lastLease){lastLease=next;invalidated();}
 });
 lastLease=lease();
 window.addEventListener('fc:source-change',invalidated,{signal});
 window.addEventListener('fc:world-invalidated',invalidated,{signal});
 window.addEventListener('pagehide',()=>{suspended=true;clear();paint();},{signal});
 window.addEventListener('pageshow',event=>{if(event.persisted){suspended=false;invalidated();}},{signal});
 window.addEventListener('popstate',()=>{
  if(disposed||!visible||new URLSearchParams(location.search).get('view')!=='progression')return;
  const previous=progressionChartQuery(presentation).toString();
  presentation=parseProgressionState(location.search);write();
  if(previous!==progressionChartQuery(presentation).toString())load();else paint();
 },{signal});
 return {update(next){
  const was=visible;visible=next.visible;player=next.player;profileState=next.state;
  if(!visible){if(was){ticket++;readKey=null;response=null;result=null;status='loading';}return;}
  if(!was){presentation=parseProgressionState(location.search);write();readKey=null;}
  load();
 },dispose(){disposed=true;lifetime.abort();unsubscribe?.();session.dispose();view.dispose();}};
}
