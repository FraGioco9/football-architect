// Isolated loopback DEV-only fictional chart. No API interception, no writes,
 // no synthetic state in the public progression reader or real player profile.
import {PROGRESSION_KEYS,PROGRESSION_PERIODS} from '../assets/player-progression-model.mjs';
import {createProgressionChartView} from '../assets/player-progression-view.mjs';
export const PROGRESSION_DEBUG_SCENARIOS=Object.freeze(['growth','flat','partial','empty','unavailable','error','loading']);
const DAY=86400000,BASE=Date.UTC(2026,0,1),sources=['natural_development','group_training','individual_training','sporting_experience'];
const initial=()=>Object.fromEntries(PROGRESSION_KEYS.map((key,i)=>[key,45+i%12]));
const point=tick=>tick===0?{season:0,day:0}:{season:Math.ceil(tick/56),day:(tick-1)%56+1};
const time=tick=>BASE+tick*DAY+12*3600000;
const iso=ms=>new Date(ms).toISOString();
const safeInt=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
// Fixture chronology is deterministic and deliberately fictional; it is not
// a calibration model or a reconstruction of any actual player's history.
export function buildProgressionDebugFixture({season,day},state,scenario='growth'){
 if(!safeInt(season,0,4)||!safeInt(day,season===0?0:1,56)||!PROGRESSION_DEBUG_SCENARIOS.includes(scenario)||!PROGRESSION_PERIODS.includes(state.period))throw Error('invalid_progression_debug');
 const current=season===0?0:(season-1)*56+day,availableSeasons=Array.from({length:season+1},(_,i)=>i);
 if(scenario==='error'||scenario==='loading')return {status:scenario,response:null,availableSeasons};
 const kind=state.period,selected=kind==='season'&&availableSeasons.includes(state.season)?state.season:season;
 const last=kind==='season'?Math.min(current,selected*56):current;
 const first=kind==='season'?Math.max(0,(selected-1)*56):kind==='last_7'?Math.max(0,last-6):kind==='last_28'?Math.max(0,last-27):0;
 const utc=kind==='last_24h',asOf=time(last)+8*3600000,fromUtc=asOf-DAY;
 const interval={kind,season:kind==='season'?selected:null,firstDay:utc?null:point(first),lastDay:utc?null:point(last),fromUtc:utc?iso(fromUtc):null,toUtc:utc?iso(asOf):null};
 const response={view:'chart',interval,availableSeasons,coverage:null,startAttributes:null,endAttributes:null,events:[]};
 if(scenario==='empty'||scenario==='unavailable'){
  response.coverage={status:scenario,reason:null,start:null,end:null};
  return {status:'ready',response,availableSeasons};
 }
 const partial=scenario==='partial'&&(utc||last>first);
 const covered=partial&&!utc?Math.ceil((first+last)/2):first;
 const coveredUtc=partial&&utc?fromUtc+DAY/2:fromUtc;
 const vector=initial();
 const history=[];
 if(scenario!=='flat')for(let tick=1;tick<=last;tick++){
  const keys=[...new Set([PROGRESSION_KEYS[(tick-1)%PROGRESSION_KEYS.length],PROGRESSION_KEYS[(tick-1)%3]])];
  const changes=keys.flatMap(attribute=>{
   const before=vector[attribute],after=Math.min(99,before+(tick%7===0?2:1));
   if(after===before)return [];
   vector[attribute]=after;return [{attribute,before,after,delta:after-before,sources:[sources[(tick-1)%sources.length]]}];
  });
  if(changes.length)history.push({tick,event:{...point(tick),eventRef:'debug-'+tick,committedAt:iso(time(tick)),changes}});
 }
 const start=initial();
 for(const {tick,event} of history){
  // Season begins after the prior season's day 56 at the same sporting coordinate.
  const before=utc?time(tick)<=coveredUtc:tick<covered||(kind==='season'&&tick===first);
  if(before){for(const c of event.changes)start[c.attribute]=c.after;}
  else response.events.push(event);
 }
 response.startAttributes=start;response.endAttributes=vector;
 const at=(tick,stamp,edge)=>({...point(tick),atUtc:utc?iso(stamp):null,edge});
 response.coverage={status:partial?'partial':'available',reason:partial?'incomplete_history':null,start:at(covered,coveredUtc,'before_events'),end:at(last,asOf,'after_events')};
 return {status:'ready',response,availableSeasons};
}
const labels={
 en:'DEBUG — Fictional progression. Real player data is unchanged.',
 it:'DEBUG — Progressione fittizia. I dati reali del giocatore non cambiano.',
 de:'DEBUG — Fiktive Entwicklung. Echte Spielerdaten bleiben unverändert.',
 es:'DEBUG — Progresión ficticia. Los datos reales no cambian.',
 fr:'DEBUG — Progression fictive. Les données réelles restent inchangées.'
};
export function createProgressionDebug({readClock,syncControls=()=>{}}){
 let scenario='growth',state={period:'season',season:null,selection:null},mounted=null,started=false;
 const root=()=>document.querySelector('[data-player-detail-mode="public"]');
 const visible=()=>/^\/players\/[1-9]\d*\/?$/.test(location.pathname)&&document.documentElement.dataset.playerDetailView==='progression'&&!!root();
 const active=()=>window.fcDevPreviewMode===true&&location.host==='app.localhost:2000'&&window.fcDebugEnabled===true&&visible();
 const locale=()=>document.documentElement.lang.toLowerCase().slice(0,2)||'en';
 function unmount(){
  if(!mounted)return;
  const {real,oldDisplay,wrapper,view}=mounted;mounted=null;
  view.dispose();wrapper.remove();real.style.display=oldDisplay;
 }
 function mount(real,player){
  const controls=real.querySelector('.app-progression-controls')?.cloneNode(true);
  if(!controls)return;
  // Never reuse live picker IDs or handlers. The real host remains mounted
  // with its own authoritative state, merely hidden while Debug is ON.
  for(const filter of controls.querySelectorAll('[data-progression-filter]')){
   const menu=filter.querySelector('[role="listbox"]'),trigger=filter.querySelector('.language-trigger');
   menu.id='local-debug-'+filter.dataset.progressionFilter+'-menu';menu.hidden=true;menu.replaceChildren();
   trigger.setAttribute('aria-controls',menu.id);trigger.setAttribute('aria-expanded','false');
  }
  const wrapper=document.createElement('section');wrapper.className='app-player-detail-progression';wrapper.dataset.localProgressionDebug='true';
  // Debug state is available in the existing widget and accessible label;
  // no visible banner or extra spacing in the simulated page.
  wrapper.setAttribute('role','region');wrapper.setAttribute('aria-label',labels[locale()]||labels.en);
  const panel=document.createElement('section');panel.className='app-player-detail-progression';panel.append(controls);wrapper.append(panel);
  const oldDisplay=real.style.display;let view;
  try{
   view=createProgressionChartView({host:panel,locale,
    attributeLabel:key=>player.querySelector('[data-detail-attr-label="'+key+'"]')?.textContent||key,
    groupLabel:key=>player.querySelector('[data-detail-group-title="'+key+'"]')?.textContent||key,
    onStateChange:next=>{state=next;sync();},onRetry:()=>{scenario='growth';sync();syncControls();}});
   real.after(wrapper);real.style.display='none';mounted={real,oldDisplay,wrapper,view,panel};
  }catch(error){view?.dispose();wrapper.remove();real.style.display=oldDisplay;throw error;}
 }
 function sync(){
  syncControls();
  const player=root(),real=player?.querySelector('[data-detail-progression]');
  if(!active()||!real){unmount();return;}
  if(mounted?.real!==real){unmount();mount(real,player);}
  if(!mounted)return;
  const clock=readClock(),season=clock.season,day=season===0?0:clock.day;
  if(state.season!==null&&state.season>season)state={...state,season:null};
  const result=buildProgressionDebugFixture({season,day},state,scenario);
  mounted.wrapper.setAttribute('aria-label',labels[locale()]||labels.en);
  mounted.view.render({state,keyAttributes:['passing','technique','dribbling'],...result});
 }
 const controls=[{type:'select',id:'progression-scenario',label:'Progression scenario',scope:'general',
  stringValue:true,syncValue:true,options:PROGRESSION_DEBUG_SCENARIOS,optionLabel:value=>({growth:'Growth',flat:'No increases',partial:'Partial history',empty:'No covered interval',unavailable:'Unavailable',error:'Read error',loading:'Loading'})[value],
  value:()=>scenario,visible,disabled:()=>!window.fcDebugEnabled,onChange:value=>{if(!PROGRESSION_DEBUG_SCENARIOS.includes(value))return false;scenario=value;sync();return true;}}];
 return {controls,reset(){scenario='growth';state={period:'season',season:null,selection:null};sync();},start(){
  if(started)return;started=true;
  const refresh=()=>queueMicrotask(sync);
  for(const event of ['fc:source-change','fc:dev-progress-change','fc:dev-world-day-change','fc:navigation-change','popstate','pageshow'])window.addEventListener(event,refresh);
  const observer=new MutationObserver(refresh);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-player-detail-view','lang']});
  sync();
 }};
}
