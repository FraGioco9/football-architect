/** D12: public Player Detail chart mount, scoped to the existing shell lifetime. */
import {PROGRESSION_KEYS,progressionArrowBand,parseProgressionState,writeProgressionState,progressionChartQuery} from './player-progression-model.mjs';
import {createProgressionChartView,createProgressionPointerMotion} from './player-progression-view.mjs';
import {createProgressionReadSession,fetchProgressionJson,revalidateProgressionWorld} from './player-progression-read.mjs';
export function mountProgressionHost({host,overviewHost,id,locale,attributeLabel,groupLabel,keyAttributes,supportingAttributes=()=>[],refreshProfile=()=>{}}){
 const lifetime=new AbortController(),signal=lifetime.signal;
 const canonical=globalThis.fcWorldState,adapter=globalThis.fcWorldClockAdapter;
 let presentation=parseProgressionState(location.search),visible=false,player=null,profileState='loading';
 let response=null,result=null,status='loading',readKey=null,ticket=0,availableSeasons=[];
 let lastLease=null,disposed=false,suspended=false,rememberedSelection=null,hasRememberedSelection=false,publishingWorld=false;
 let overviewVisible=false,profileWorldLease=null,overviewTicket=0,overviewKey=null,overviewResult=null,profileRefreshLease=null;
 const arrows=createProgressionOverview({host:overviewHost,locale,attributeLabel});
 const getState=()=>canonical?.get?.();
 const lease=()=>{const s=getState(),w=s?.world;return s?.source==='authoritative'&&s.worldStatus==='ready'&&w?JSON.stringify([s.sourceRevision,w.generation,w.revision,w.seasonNumber,w.day,w.phase]):null;};
 const session=createProgressionReadSession({id,getState,waitForWorld:args=>{
  if(!canonical?.waitForWorld)throw Error('World unavailable');
  return canonical.waitForWorld(args);
 },revalidateWorld:({signal:readSignal})=>revalidateProgressionWorld({canonical,adapter,signal:readSignal,
  publish:world=>{
   // This acceptance synchronously notifies the host. Do not cancel the
   // very request that discovered the new world; it owns its single retry.
   publishingWorld=true;
   try{return canonical.acceptWorld(world,canonical.beginRead());}
   finally{publishingWorld=false;}
  }}),fetchJson:fetchProgressionJson});
 const view=createProgressionChartView({host,locale,attributeLabel,groupLabel,onStateChange:(next,kind)=>{
  if(!visible||disposed)return;
  presentation=next;rememberedSelection=next.selection;hasRememberedSelection=true;write(kind==='period'?'push':'replace');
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
  const s=getState();
  view.render({state:presentation,keyAttributes:keyAttributes(player),supportingAttributes:supportingAttributes(player),response,status,availableSeasons,worldSeason:s?.source==='authoritative'&&s.worldStatus==='ready'?s.world.seasonNumber:null});
 }
 function clear(){ticket++;overviewTicket++;session.invalidate();readKey=null;response=null;result=null;status='loading';availableSeasons=[];overviewKey=null;overviewResult=null;arrows.clear();}
 function load(){
  if(disposed||suspended||!visible)return;
  if(profileState!=='ready'||!player){status=profileState==='loading'?'loading':'unavailable';paint();return;}
  const s=getState();
  if(s?.source==='dev'||s?.worldStatus==='unavailable'||!canonical){status='unavailable';paint();return;}
  if(s?.worldStatus!=='ready'){status='loading';paint();return;}
  if(s?.worldStatus==='ready'&&presentation.period==='season'&&presentation.season!==null&&(presentation.season===0||presentation.season>s.world.seasonNumber)){presentation={...presentation,season:null};write();}
  const key=progressionChartQuery(presentation).toString();
  if(readKey===key){paint();return;}
  const current=++ticket;readKey=key;response=null;result=null;status='loading';paint();
  void session.chart(presentation).then(value=>{
   if(disposed||suspended||!visible||current!==ticket)return;
   if(!session.isCurrent(value)){readKey=null;status='error';paint();return;}
   result=value;response=value.payload;availableSeasons=response.availableSeasons;
   if(presentation.period==='season'&&presentation.season!==null&&!availableSeasons.includes(presentation.season)){presentation={...presentation,season:null};write();readKey=null;load();return;}
   status='ready';paint();
  }).catch(()=>{
   if(disposed||suspended||!visible||current!==ticket)return;
   readKey=key;response=null;result=null;status='error';paint();
  });
 }
 function loadOverview(){
  if(disposed||suspended||!overviewVisible)return;
  if(profileState!=='ready'||!player){overviewTicket++;overviewKey=null;overviewResult=null;arrows.clear();return;}
  if(!PROGRESSION_KEYS.every(k=>Number.isSafeInteger(player.attributes?.[k])&&player.attributes[k]>=1&&player.attributes[k]<=99)){arrows.render(null,player.attributes);return;}
  const currentLease=lease();
  if(!currentLease){arrows.render(null,player.attributes);return;}
  if(profileWorldLease!==currentLease){
   arrows.render(null,player.attributes);
   if(profileRefreshLease!==currentLease){profileRefreshLease=currentLease;refreshProfile();}
   return;
  }
  const key=currentLease+':'+JSON.stringify(PROGRESSION_KEYS.map(k=>player.attributes?.[k]));
  if(overviewKey===key){arrows.render(overviewResult&&session.isCurrent(overviewResult)?overviewResult.deltas:null,player.attributes);return;}
  const current=++overviewTicket;overviewKey=key;overviewResult=null;arrows.clear();
  const attributes=player.attributes;
  void session.overview(attributes).then(value=>{
   if(disposed||suspended||!overviewVisible||current!==overviewTicket)return;
   if(!session.isCurrent(value)||profileWorldLease!==lease()){arrows.render(null,player.attributes);if(session.isCurrent(value))loadOverview();return;}
   overviewResult=value;arrows.render(value.deltas,player.attributes);
  }).catch(()=>{if(!disposed&&!suspended&&overviewVisible&&current===overviewTicket)arrows.render(null,player?.attributes);});
 }
 function invalidated(){if(disposed)return;clear();paint();if(!suspended){if(visible)load();if(overviewVisible)loadOverview();}}
 const unsubscribe=canonical?.subscribe?.(()=>{
  const next=lease();
  if(next===lastLease)return;
  lastLease=next;
  if(publishingWorld){
   // Hide superseded display data without starting another request or
   // incrementing the current ticket. The read session owns the retry.
   response=null;result=null;overviewResult=null;overviewKey=null;availableSeasons=[];status='loading';arrows.clear();paint();return;
  }
  invalidated();
 });
 lastLease=lease();
 function explicitInvalidation(){
  // A restore can retain the same generation/revision/day. An old profile
  // lease must not certify arrows on an explicitly invalidated world.
  profileWorldLease=null;profileRefreshLease=null;lastLease=lease();invalidated();
 }
 window.addEventListener('fc:source-change',explicitInvalidation,{signal});
 window.addEventListener('fc:world-invalidated',explicitInvalidation,{signal});
 window.addEventListener('pagehide',()=>{suspended=true;clear();paint();},{signal});
 window.addEventListener('pageshow',event=>{if(event.persisted){suspended=false;explicitInvalidation();}},{signal});
 let historyState=null;
 window.addEventListener('popstate',()=>{historyState=parseProgressionState(location.search);},{capture:true,signal});
 window.addEventListener('popstate',()=>{
  const restored=historyState;historyState=null;
  if(disposed||!visible||new URLSearchParams(location.search).get('view')!=='progression')return;
  const previous=progressionChartQuery(presentation).toString();
  presentation=restored??parseProgressionState(location.search);rememberedSelection=presentation.selection;hasRememberedSelection=true;write();
  if(previous!==progressionChartQuery(presentation).toString())load();else paint();
 },{signal});
 return {update(next){
  const was=visible,wasOverview=overviewVisible;visible=next.visible;overviewVisible=next.overviewVisible;player=next.player;profileState=next.state;profileWorldLease=next.profileWorldLease;
  if(!overviewVisible&&wasOverview){overviewTicket++;overviewKey=null;overviewResult=null;arrows.clear();}
  if(overviewVisible)loadOverview();
  if(!visible){if(was){rememberedSelection=presentation.selection;hasRememberedSelection=true;ticket++;readKey=null;response=null;result=null;status='loading';}return;}
  if(!was){presentation=historyState??parseProgressionState(location.search);if(!historyState&&hasRememberedSelection&&!new URLSearchParams(location.search).has('attributes'))presentation={...presentation,selection:rememberedSelection};write();readKey=null;}
  load();
 },dispose(){disposed=true;lifetime.abort();unsubscribe?.();session.dispose();arrows.dispose();view.dispose();}};
}

/** +1 yellow/30°, +2/+3 light green/60°, +4 or more green/90°. */
export {progressionArrowBand} from './player-progression-model.mjs';
const overviewCopy={
 en:['Last 28 sporting days','Progression unavailable','No increase'],
 it:['Ultimi 28 giorni sportivi','Progressione non disponibile','Nessun incremento'],
 de:['Letzte 28 Spieltage','Entwicklung nicht verfügbar','Keine Steigerung'],
 es:['Últimos 28 días deportivos','Progresión no disponible','Sin aumentos'],
 fr:['28 derniers jours sportifs','Progression indisponible','Aucune hausse']
};
export function progressionArrowDescription({key,delta,end,locale='en',label=k=>k}){
 const w=overviewCopy[locale]??overviewCopy.en;
 if(!Number.isSafeInteger(delta)||delta<0||delta>98||!Number.isSafeInteger(end)||end<1||end>99||end-delta<1)return label(key)+' · '+w[1];
 if(delta===0)return label(key)+' · '+w[0]+' · '+w[2]+' (0)';
 return label(key)+' · '+w[0]+' · '+(end-delta)+' → '+end+' (+'+delta+')';
}
export function createProgressionOverview({host,locale,attributeLabel,slotAttribute='data-progression-arrow',tooltipId='player-progression-overview-tooltip'}){
 const slots=[...(host?.querySelectorAll('['+slotAttribute+']')??[])],lifetime=new AbortController(),signal=lifetime.signal;
 const moved=createProgressionPointerMotion(signal);
 const tip=document.createElement('div');tip.className='app-progression-overview-tip';tip.setAttribute('role','tooltip');tip.id=tooltipId;tip.dataset.open='false';tip.setAttribute('aria-hidden','true');tip.hidden=true;
 if(slots.length)host.append(tip);
 let anchor=null,pinned=false,lastKey=null;
 function hide(immediate=false){anchor?.removeAttribute('aria-describedby');anchor=null;pinned=false;tip.dataset.open='false';tip.setAttribute('aria-hidden','true');if(immediate===true)tip.hidden=true;}
 function position(){
  if(!anchor)return false;
  const a=anchor.getBoundingClientRect();
  if(!anchor.isConnected||!a.width||!a.height||a.bottom<=0||a.right<=0||a.top>=window.innerHeight||a.left>=window.innerWidth){hide(true);return false;}
  const b=tip.getBoundingClientRect();
  const left=Math.max(8,Math.min(window.innerWidth-b.width-8,a.left+a.width/2-b.width/2));
  tip.style.left=left+'px';tip.style.top=Math.max(8,a.top>b.height+8?a.top-b.height-6:Math.min(window.innerHeight-b.height-8,a.bottom+6))+'px';
  return true;
 }
 function show(button,text,pin=false){
  if(anchor!==button)hide();
  anchor=button;pinned=pin||pinned;tip.textContent=text;tip.hidden=false;
  button.setAttribute('aria-describedby',tip.id);
  if(!position())return;
  void getComputedStyle(tip).opacity;
  tip.dataset.open='true';tip.setAttribute('aria-hidden','false');
 }
 // Native focus or scrollIntoView can deliver a scroll event after the click.
 // Follow the live anchor instead of dismissing the just-opened inspection.
 function onGeometryChange(){if(anchor)position();}
 function clear(){hide(true);lastKey=null;for(const slot of slots)slot.replaceChildren();}
 function render(deltas,attributes){
  const key=JSON.stringify([locale(),PROGRESSION_KEYS.map(k=>[deltas?.[k],attributes?.[k]])]);
  if(key===lastKey)return;
  clear();lastKey=key;
  for(const slot of slots){
   const key=slot.getAttribute(slotAttribute),delta=deltas?.[key],end=attributes?.[key];
   const description=progressionArrowDescription({key,delta,end,locale:locale(),label:attributeLabel});
   const band=Number.isSafeInteger(end)&&end>=1&&end<=99&&end-delta>=1?progressionArrowBand(delta):null;
   if(!band){
    const sr=document.createElement('span');sr.className='sr-only';sr.textContent=description;slot.append(sr);continue;
   }
   const b=document.createElement('button');b.type='button';b.className='app-progression-arrow';b.dataset.band=band.band;
   b.setAttribute('aria-label',description);
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');
   path.setAttribute('d','M2 8H13M9 4L13 8L9 12');path.setAttribute('transform','rotate(-'+band.angle+' 8 8)');svg.append(path);b.append(svg);slot.append(b);
   // Keep the full accessible name, but display only the numeric gain.
   const tooltipText='+'+delta;
   const hover=e=>{if(moved(e)&&anchor!==b)show(b,tooltipText);};
   b.addEventListener('pointerenter',hover);b.addEventListener('pointermove',hover);
   b.addEventListener('pointerleave',()=>{if(anchor===b&&!pinned)hide();});
   b.addEventListener('focus',()=>show(b,tooltipText));b.addEventListener('blur',hide);
   b.addEventListener('click',()=>{if(anchor===b&&pinned)hide();else show(b,tooltipText,true);});
   b.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();hide();}});
  }
 }
 window.addEventListener('resize',onGeometryChange,{signal});document.addEventListener('scroll',onGeometryChange,{capture:true,signal,passive:true});
 document.addEventListener('pointerdown',e=>{if(anchor&&!anchor.contains(e.target))hide();},{signal});
 return {clear,render,dispose(){clear();lifetime.abort();tip.remove();}};
}
