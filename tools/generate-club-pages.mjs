import clubModel from '../assets/club-model.js';
import recordsUI from '../assets/club-records.js';
import fixtureUI from '../assets/club-fixtures.js';
// CLUB-01: derive public presentation data without modifying canonical inputs.
import {clubCrestAssets} from './club-crest-assets.mjs';
import {loadWorldCatalog} from './load-world-catalog.mjs';
function bootstrapClubFirstPaint(rosterLabels,rosterTabs,menuMarkup,statKeys,statHelp,recordLabels,recordScopes){
 const match=location.pathname.match(/^\/clubs\/(it|eng|es|de|fr|pt|nl|br)\/([1-9]|[1-3][0-9]|40)\/(overview|roster|fixtures|records|history)\/?$/);
 if(!match)return;
 const country=match[1],clubId=match[2],view=match[3];
 const names=['overview','roster','fixtures','records','history'];
 const labels={
  en:['Overview','Roster','Fixtures','Records','History'],
  de:['Übersicht','Kader','Spielplan','Rekorde','Historie'],
  es:['Resumen','Plantilla','Partidos','Récords','Historial'],
  fr:['Présentation','Effectif','Matchs','Records','Historique'],
  it:['Panoramica','Rosa','Partite','Record','Storia']
 };
 const locale=Object.hasOwn(labels,document.documentElement.lang)?document.documentElement.lang:'en';
 const header=document.querySelector('#club-page > .club-header'),tabs=document.querySelector('#club-page > .club-tabs');
 if(!header||!tabs)return;
 const params=new URLSearchParams(location.search),context=new URLSearchParams();
 for(const key of ['season','matchday'])if(params.has(key))context.set(key,params.get(key));
 const activeIndex=names.indexOf(view);
 for(const link of tabs.querySelectorAll('[data-club-first-paint-tab]')){
  const id=link.dataset.clubFirstPaintTab,active=id===view;
  link.href='/clubs/'+country+'/'+clubId+'/'+id+(['fixtures','records'].includes(id)&&context.size?'?'+context:'');
  link.textContent=labels[locale][names.indexOf(id)];
  link.classList.toggle('is-active',active);
  if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 const overview=document.querySelector('.club-first-paint-overview'),other=document.querySelector('.club-first-paint-other');
 overview.hidden=view!=='overview';other.hidden=view!=='history';
 const records=document.querySelector('.club-first-paint-records');
 if(records){
  records.hidden=view!=='records';
  records.setAttribute('aria-hidden',String(view!=='records'));
  const scope=['verified','all-time'].includes(params.get('scope'))?'verified':'season';
  records.dataset.recordPeriod=scope;
  for(const node of records.querySelectorAll('[data-record-label]')){
   const key=node.dataset.recordLabel;
   node.textContent=recordLabels[locale][scope==='verified'?(recordScopes[key]||key):key];
  }
  for(const button of records.querySelectorAll('[data-record-scope]')){
   button.setAttribute('aria-pressed',String(button.dataset.recordScope===scope));
   button.disabled=true;
  }
 }
 const roster=document.querySelector('.club-first-paint-roster');
 if(roster){
  roster.hidden=view!=='roster';
  const keys={
   technical:['passing','technique','dribbling','shooting','crossing','tackling','marking','heading'],
   mental:['vision','positioning','decisions','composure'],
   physical:['speed','strength','stamina','agility'],
   goalkeeping:['gk_reflexes','gk_handling','gk_positioning','gk_aerial']
  };
  const allAttrs=['speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial'];
  const names={
   en:'Speed|Strength|Stamina|Agility|Passing|Technique|Dribbling|Shooting|Crossing|Tackling|Marking|Heading|Vision|Positioning|Decisions|Composure|Reflexes|Handling|Positioning|Aerial',
   it:'Velocità|Forza|Resistenza|Agilità|Passaggio|Tecnica|Dribbling|Tiro|Cross|Contrasto|Marcatura|Colpo di testa|Visione|Posizionamento|Decisioni|Freddezza|Riflessi|Presa|Posizionamento|Uscite alte',
   de:'Tempo|Stärke|Ausdauer|Beweglichkeit|Passen|Technik|Dribbling|Schuss|Flanken|Zweikampf|Deckung|Kopfball|Übersicht|Stellungsspiel|Entscheidungen|Ruhe|Reflexe|Fangen|Stellungsspiel|Luftraum',
   es:'Velocidad|Fuerza|Resistencia|Agilidad|Pases|Técnica|Regate|Tiro|Centros|Entradas|Marcaje|Cabeceo|Visión|Colocación|Decisiones|Serenidad|Reflejos|Blocaje|Colocación|Juego aéreo',
   fr:'Vitesse|Force|Endurance|Agilité|Passes|Technique|Dribble|Tir|Centres|Tacles|Marquage|Jeu de tête|Vision|Placement|Décisions|Sang-froid|Réflexes|Prise de balle|Placement|Jeu aérien'
  };
  const words={
   en:{title:'Roster',tabs:['Info'],groups:['Technical','Mental','Physical','Goalkeeper'],cols:['','Player','Positions','Age','Height','Foot'],nationality:'Nationality'},
   de:{title:'Kader',tabs:['Info'],groups:['Technisch','Mental','Physisch','Torwart'],cols:['','Spieler','Positionen','Alter','Größe','Fuß'],nationality:'Nationalität'},
   es:{title:'Plantilla',tabs:['Info'],groups:['Técnicos','Mentales','Físicos','Portero'],cols:['','Jugador','Posiciones','Edad','Altura','Pie'],nationality:'Nacionalidad'},
   fr:{title:'Effectif',tabs:['Info'],groups:['Techniques','Mentaux','Physiques','Gardien'],cols:['','Joueur','Postes','Âge','Taille','Pied'],nationality:'Nationalité'},
   it:{title:'Rosa',tabs:['Info'],groups:['Tecnici','Mentali','Fisici','Portiere'],cols:['','Giocatore','Posizioni','Età','Altezza','Piede'],nationality:'Nazionalità'}
  };
  const renderPendingRoster=()=>{
  const params=new URLSearchParams(location.search);
  roster.querySelector('[data-club-roster-control]')?.remove();
  const w=words[locale],requested=params.get('view');
  const group=Object.hasOwn(keys,params.get('group'))?params.get('group'):'technical';
  const mode=requested==='attributes'||requested==='stats'||requested==='contracts'?requested:'overview';
   const contractWords=({en:['Contracts','Expires','Salary / season','Season','Agent','AI','Human agent'],it:['Contratti','Scadenza','Stipendio / stag.','Stagione','Agente','IA','Agente umano'],de:['Verträge','Ablauf','Gehalt / Saison','Saison','Agent','KI','Menschlicher Agent'],es:['Contratos','Vence','Salario / temp.','Temporada','Agente','IA','Agente humano'],fr:['Contrats','Expiration','Salaire / saison','Saison','Agent','IA','Agent humain']})[locale];
  const wordsForRoster=rosterLabels[locale];
  roster.dataset.rosterMode=mode;
  roster.querySelector('.club-roster-count-width').textContent='99 '+({en:'players',it:'giocatori',de:'Spieler',es:'jugadores',fr:'joueurs'})[locale];
  for(const button of roster.querySelectorAll('[data-club-roster-view]')){
   const key=button.dataset.clubRosterView,active=key===(mode==='overview'?'info':mode);
   button.textContent=key==='info'?'Info':key==='stats'?rosterTabs[locale][1]:key==='contracts'?contractWords[0]:wordsForRoster[0];
   const query=new URLSearchParams(params);
   query.set('view',key);if(key!=='stats')query.delete('competition');
   const targetGroup=mode==='attributes'?group:'technical';
   if(key==='attributes')query.set('group',targetGroup);else query.delete('group');
   const allowed=['nationality','name','positions',...(key==='attributes'?keys[targetGroup]:key==='stats'?statKeys:key==='contracts'?['age','expiresSeason','currentSeasonalSalaryArc','agent']:['age','height','foot','market_value_arc'])];
   if(!allowed.includes(query.get('sort'))){query.delete('sort');query.delete('order');}
   button.href=location.pathname+'?'+query;
   button.classList.toggle('is-active',active);
   button.setAttribute('aria-selected',String(active));
   button.tabIndex=active?0:-1;
  }
  if(mode==='attributes'||mode==='stats'){
   const isGroup=mode==='attributes',id=isGroup?'group':'competition';
   const picker=document.createElement('template');picker.innerHTML=menuMarkup[id];
   const control=picker.content.firstElementChild,trigger=control.querySelector('button');
   const fixtureWords=JSON.parse(document.querySelector('.club-fixtures').dataset.labels)[locale];
   const label=isGroup?wordsForRoster[0]:fixtureWords.competition;
   const requested=params.get('competition');
   const value=isGroup?w.groups[Object.keys(keys).indexOf(group)]:requested==='domestic'?wordsForRoster[statKeys.length+1]:requested==='international'?wordsForRoster[statKeys.length+2]:fixtureWords.all;
   trigger.setAttribute('aria-label',label);control.querySelector('[role=listbox]').setAttribute('aria-label',label);
   trigger.querySelector('span').textContent=value;
   const selected=isGroup?group:['domestic','international'].includes(requested)?requested:'all';
   trigger.value=selected;
   const menu=control.querySelector('[role=listbox]');
   const options=isGroup?Object.keys(keys).map((key,i)=>[key,w.groups[i]]):[['all',fixtureWords.all],['domestic',wordsForRoster[statKeys.length+1]],['international',wordsForRoster[statKeys.length+2]]];
   menu.replaceChildren(...options.map(([key,text],i)=>{
    const option=document.createElement('div');option.className='language-option';option.id='club-roster-'+id+'-'+i;
    option.setAttribute('role','option');option.setAttribute('aria-selected',String(key===selected));option.dataset.menuValue=key;option.textContent=text;return option;
   }));
   roster.querySelector('.club-roster-count').before(control);
  }
  roster.querySelector('.club-roster-tabs').setAttribute('aria-label',w.title);
  const table=roster.querySelector('table');
  table.dataset.playersTableMode=mode;table.dataset.rosterGroup=group;table.setAttribute('aria-label',w.title);
  const fields=mode==='attributes'?[w.cols[0],w.cols[1],w.cols[2],...keys[group].map(key=>names[locale].split('|')[allAttrs.indexOf(key)])]:mode==='stats'?[...w.cols.slice(0,3),...wordsForRoster.slice(1,1+statKeys.length)]:mode==='contracts'?[...w.cols.slice(0,4),contractWords[1],contractWords[2],contractWords[4]]: [...w.cols,({en:'Market value',it:'Valore di mercato',de:'Marktwert',es:'Valor de mercado',fr:'Valeur marchande'})[locale]];
  const columnSorts=mode==='attributes'?['nationality','name','positions',...keys[group]]:mode==='stats'?['nationality','name','positions',...statKeys]:mode==='contracts'?['nationality','name','positions','age','expiresSeason','currentSeasonalSalaryArc','agent']:['nationality','name','positions','age','height','foot','market_value_arc'];
  const sort=columnSorts.includes(params.get('sort'))?params.get('sort'):'';
  const order=sort&&['asc','desc'].includes(params.get('order'))?params.get('order'):
   sort?['name','nationality','positions','foot'].includes(sort)?'asc':'desc':'';
  const colgroup=table.querySelector('colgroup');
  const colNodes=fields.map((_,index)=>{
   const col=document.createElement('col');
   if(index===0)col.className='app-players-flag-column';
   else if(index===1)col.className='app-players-name-column';
   else if(index===2)col.className='app-players-view-third-column';
   return col;
  });
  colgroup.replaceChildren(...colNodes);
  const head=table.tHead.rows[0];
  head.replaceChildren(...fields.map((text,index)=>{
   const key=columnSorts[index],active=sort===key;
   const th=document.createElement('th');th.scope='col';
   th.setAttribute('aria-sort',active?(order==='desc'?'descending':'ascending'):'none');
   if(key==='market_value_arc')th.className='app-market-value-col';
   if(index===0){th.className='app-players-flag-col';th.setAttribute('aria-label',w.nationality);}
   const button=document.createElement('button');button.type='button';button.className='app-players-sort-button';
   button.dataset.clubRosterSort=key;
   if(mode==='stats'&&index>=3)button.dataset.rosterStatHelp=statHelp[locale][key];
   const label=document.createElement('span');label.className='app-players-sort-label';
   if(index===0){const hidden=document.createElement('span');hidden.className='sr-only';hidden.textContent=w.nationality;label.append(hidden);}
   else label.append(document.createTextNode(text));
   const chevron=document.createElementNS('http://www.w3.org/2000/svg','svg');
   chevron.classList.add('app-players-sort-chevron');
   chevron.setAttribute('viewBox','0 0 20 20');chevron.setAttribute('width','16');chevron.setAttribute('height','16');chevron.setAttribute('aria-hidden','true');
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');
   for(const [name,value] of Object.entries({d:'m5 7 5 5 5-5',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round'}))path.setAttribute(name,value);
   chevron.append(path);label.append(chevron);button.append(label);th.append(button);
   return th;
  }));
  for(const cell of table.tBodies[0].querySelectorAll('td[colspan]'))cell.colSpan=fields.length;
  // Match the hydrated Roster: expose fades only at scrollable edges.
  const subviewTabs=roster.querySelector('.club-roster-tabs');
  const syncSubviewFade=()=>{
   if(!subviewTabs.clientWidth)return; // Hidden first-paint scaffold: keep CSS right-edge fade until visible.
   const max=Math.max(0,subviewTabs.scrollWidth-subviewTabs.clientWidth);
   subviewTabs.dataset.canScrollLeft=String(max>1&&subviewTabs.scrollLeft>1);
   subviewTabs.dataset.canScrollRight=String(max>1&&subviewTabs.scrollLeft<max-1);
  };
  const activeSubview=subviewTabs.querySelector('[aria-selected="true"]');
  if(activeSubview){
   const bounds=subviewTabs.getBoundingClientRect(),chosen=activeSubview.getBoundingClientRect();
   if(chosen.right>bounds.right)subviewTabs.scrollLeft+=chosen.right-bounds.right;
   else if(chosen.left<bounds.left)subviewTabs.scrollLeft+=chosen.left-bounds.left;
  }
  syncSubviewFade();
  };
  renderPendingRoster();
  if(view==='roster'){
   // Parser-time controls work before the deferred controller or identity fetch.
   // The hydrated controller explicitly aborts this temporary listener set.
   const events=new AbortController(),signal=events.signal;
   window.faClubRosterPreboot={dispose:()=>events.abort()};
   const chooseQuery=(query,focus)=>{
    const next=location.pathname+'?'+query+location.hash;
    if(next!==location.pathname+location.search+location.hash){
     history.pushState(null,'',next);renderPendingRoster();
    }
    if(focus)roster.querySelector(focus)?.focus({preventScroll:true});
   };
   const closeMenu=()=>{
    const trigger=roster.querySelector('[data-club-roster-control] button'),menu=roster.querySelector('[data-club-roster-control] [role=listbox]');
    if(menu){menu.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');for(const item of menu.children)delete item.dataset.active;}
   };
   const highlight=(trigger,menu,index)=>{
    const options=[...menu.children];if(!options.length)return;
    options.forEach(item=>delete item.dataset.active);
    const active=options[(index+options.length)%options.length];active.dataset.active='true';trigger.setAttribute('aria-activedescendant',active.id);
   };
   const openMenu=(trigger,menu)=>{
    menu.hidden=false;trigger.setAttribute('aria-expanded','true');
    highlight(trigger,menu,Math.max(0,[...menu.children].findIndex(item=>item.dataset.menuValue===trigger.value)));
   };
   const chooseOption=option=>{
    const query=new URLSearchParams(location.search),id=option.closest('[data-club-roster-control]').dataset.clubRosterControl,value=option.dataset.menuValue;
    if(id==='group'){
     query.set('group',value);
     if(!['nationality','name','positions',...keys[value]].includes(query.get('sort'))){query.delete('sort');query.delete('order');}
    }else if(value==='all')query.delete('competition');else query.set('competition',value);
    closeMenu();chooseQuery(query,'[data-club-roster-control] button');
   };
   roster.addEventListener('click',event=>{
    const tab=event.target.closest('[data-club-roster-view]');
    if(tab){
     if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.defaultPrevented)return;
     event.preventDefault();event.stopPropagation();
     chooseQuery(new URLSearchParams(tab.search),'[data-club-roster-view="'+tab.dataset.clubRosterView+'"]');return;
    }
    const option=event.target.closest('[data-menu-value]');
    if(option){event.preventDefault();chooseOption(option);return;}
    const trigger=event.target.closest('[data-club-roster-control] button');
    if(trigger){const menu=trigger.nextElementSibling;if(menu.hidden)openMenu(trigger,menu);else closeMenu();return;}
    const sort=event.target.closest('[data-club-roster-sort]');
    if(sort){
     const query=new URLSearchParams(location.search),key=sort.dataset.clubRosterSort;
     if(query.get('sort')!==key){query.set('sort',key);query.set('order','desc');}
     else if(query.get('order')==='desc')query.set('order','asc');else{query.delete('sort');query.delete('order');}
     chooseQuery(query,'[data-club-roster-sort="'+key+'"]');
    }
   },{signal});
   roster.addEventListener('keydown',event=>{
    const tab=event.target.closest('[data-club-roster-view]');
    if(tab){
     const options=[...roster.querySelectorAll('[data-club-roster-view]')],i=options.indexOf(tab);
     const next={ArrowRight:(i+1)%options.length,ArrowLeft:(i+options.length-1)%options.length,Home:0,End:options.length-1}[event.key];
     if(next!==undefined){event.preventDefault();options[next].click();}
     return;
    }
    const trigger=event.target.closest('[data-club-roster-control] button');if(!trigger)return;
    const menu=trigger.nextElementSibling,options=[...menu.children],i=options.findIndex(item=>item.dataset.active==='true');
    if(event.key==='Escape'||event.key==='Tab'){closeMenu();return;}
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
     event.preventDefault();if(menu.hidden)openMenu(trigger,menu);else highlight(trigger,menu,event.key==='Home'?0:event.key==='End'?options.length-1:i+(event.key==='ArrowDown'?1:-1));
    }else if(event.key==='Enter'||event.key===' '){
     event.preventDefault();if(menu.hidden)openMenu(trigger,menu);else if(options[i])chooseOption(options[i]);
    }
   },{signal});
   document.addEventListener('pointerdown',event=>{if(!event.target.closest('[data-club-roster-control]'))closeMenu();},{signal});
   window.addEventListener('popstate',()=>{if(roster.isConnected&&location.pathname.match(/\/roster\/?$/))renderPendingRoster();},{signal});
  }
 }
 const fixtures=document.querySelector('.club-fixtures');fixtures.hidden=view!=='fixtures';
 const fixtureLabels=JSON.parse(fixtures.dataset.labels)[locale];
 fixtures.setAttribute('aria-label',fixtureLabels.competition);
 for(const node of fixtures.querySelectorAll('[data-club-fixture-text]'))node.textContent=fixtureLabels[node.dataset.clubFixtureText];
 const requested=params.get('season'),valid=/^[1-9]\d{0,8}$/.test(requested||'');
 let initial=valid?Number(requested):null;
 // Render an explicit URL season before canonical world hydration. Protected
 // DEV also reads its already-established season from the Standings session.
 if(window.faDevPreviewMode===true&&window.faDebugEnabled!==false){
  try{
   const raw=sessionStorage.getItem('football-conductor:standings-dev-season');
   const candidate=raw===null||raw.trim()===''?1:Number(raw);
   const limit=Number.isInteger(candidate)&&candidate>=0&&candidate<=4?Math.max(1,candidate):1;
   initial=params.has('season')?(valid?Math.min(limit,initial):1):limit;
  }catch{}
 }
 for(const control of fixtures.querySelectorAll('[data-club-fixture-control]')){const id=control.dataset.clubFixtureControl,label=fixtureLabels[id];control.querySelector('button').setAttribute('aria-label',label);control.querySelector('[role=listbox]').setAttribute('aria-label',label);const value=control.querySelector('[data-club-fixture-value]');value.textContent=id==='season'?fixtureLabels.season+(initial===null?' ':' '+initial):fixtureLabels.all;}
 other.setAttribute('aria-hidden',String(view!=='history'));
 if(view==='overview'){overview.removeAttribute('aria-hidden');overview.setAttribute('aria-busy','true');}
 const keyScroll='football-conductor:club-tabs-scroll:/clubs/'+country+'/'+clubId,legacyScroll=keyScroll.replace('football-conductor:','football-architect:');
 let restoredTabScroll=false,initialTabOffset=null;
 try{const valid=raw=>raw!==null&&raw.trim()!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;let raw=sessionStorage.getItem(keyScroll);if(!valid(raw)){const legacy=sessionStorage.getItem(legacyScroll);if(valid(legacy)){raw=legacy;try{sessionStorage.setItem(keyScroll,legacy);sessionStorage.removeItem(legacyScroll)}catch{}}}const offset=Number(raw);if(valid(raw)){
  tabs.scrollLeft=offset;initialTabOffset=offset;restoredTabScroll=true;
 }}catch{}
 // Browser native restoration can run after first paint and before pageshow,
 // sometimes resetting nested horizontal scroll to zero. Replay the original
 // stored value once more without reading any interim zero from storage.
 window.addEventListener('pageshow',()=>{if(initialTabOffset!==null)tabs.scrollLeft=initialTabOffset},{once:true});
 const chosen=tabs.querySelector('[aria-current="page"]');
 // Preserve a user's manually scrolled View strip on reload, even when
 // the selected tab would otherwise be auto-revealed by the first-paint script.
 if(chosen&&!restoredTabScroll){
  const bounds=tabs.getBoundingClientRect(),selected=chosen.getBoundingClientRect();
  if(selected.right>bounds.right)tabs.scrollLeft+=selected.right-bounds.right;
  else if(selected.left<bounds.left)tabs.scrollLeft+=selected.left-bounds.left;
 }
 const max=Math.max(0,tabs.scrollWidth-tabs.clientWidth);
 tabs.dataset.canScrollLeft=String(max>1&&tabs.scrollLeft>1);
 tabs.dataset.canScrollRight=String(max>1&&tabs.scrollLeft<max-1);
 const headings={
  en:['Club identity','Kits','Competitions'],de:['Vereinsidentität','Trikots','Wettbewerbe'],
  es:['Identidad del club','Equipaciones','Competiciones'],fr:['Identité du club','Tenues','Compétitions'],
  it:['Identità del club','Divise','Competizioni']
 };
 for(const heading of overview.querySelectorAll('[data-club-first-paint-title]')){
  const index=['identity','kits','competitions'].indexOf(heading.dataset.clubFirstPaintTitle);
  if(index>=0)heading.textContent=headings[locale][index];
 }
 const factKeys=['nameLabel','country','city','abbr','colorsLabel','nickname','stadium','rivalriesLabel','descriptionLabel','statusLabel','nextMatchLabel','kitsPending'];
 const factLabels={
  en:['Name','Country','City','Abbreviation','Colors','Nickname','Stadium','Rivalries','Description','Status','Next match','Kits not yet available'],
  de:['Name','Land','Stadt','Kürzel','Farben','Spitzname','Stadion','Rivalitäten','Beschreibung','Status','Nächstes Spiel','Noch keine Trikots verfügbar'],
  es:['Nombre','País','Ciudad','Abreviatura','Colores','Apodo','Estadio','Rivalidades','Descripción','Estado','Próximo partido','Equipaciones aún no disponibles'],
  fr:['Nom','Pays','Ville','Abréviation','Couleurs','Surnom','Stade','Rivalités','Description','Statut','Prochain match','Maillots pas encore disponibles'],
  it:['Nome','Paese','Città','Abbreviazione','Colori','Soprannome','Stadio','Rivalità','Descrizione','Stato','Prossima partita','Divise non ancora disponibili']
 };
 for(const label of overview.querySelectorAll('[data-club-first-paint-label]')){
  const index=factKeys.indexOf(label.dataset.clubFirstPaintLabel);
  if(index>=0)label.textContent=factLabels[locale][index];
 }
 const historyLabels={
  en:["Season","Competition","Result","MP","W","D","L","GF","GA","GD","Pts"],
  de:["Saison","Wettbewerb","Ergebnis","Sp","S","U","N","T+","T−","TD","Pkt"],
  es:["Temporada","Competición","Resultado","PJ","G","E","P","GF","GC","DG","Pts"],
  fr:["Saison","Compétition","Résultat","MJ","V","N","D","BP","BC","DB","Pts"],
  it:["Stagione","Competizione","Risultato","PG","V","N","P","GF","GS","DR","Pt"]
 };
 const historyKeys=["season","competition","result","played","won","drawn","lost","gf","ga","gd","points"];
 for(const label of other.querySelectorAll('[data-club-history-label]')){
  const index=historyKeys.indexOf(label.dataset.clubHistoryLabel);
  if(index>=0){
   label.textContent=historyLabels[locale][index];
   if(index<3)label.setAttribute('aria-label',historyLabels[locale][index]);
  }
 }
 header.removeAttribute('aria-hidden');
 const fallback={en:'Club',de:'Verein',es:'Club',fr:'Club',it:'Club'};
  const titleFallback=document.querySelector('[data-club-title-fallback]');
  if(titleFallback)titleFallback.textContent=fallback[locale];
  document.title=fallback[locale]+' — Football Conductor';
 document.documentElement.dataset.clubShellReady='true';
}
function buildClubShell(firstPaintScript){
 const recordsShell=recordsUI.render({selected:{countryId:'IT',clubId:1,base:'/clubs/it/1'}})
  .replace('<section class="club-records"', '<section hidden class="club-records club-first-paint-records"');
 const rosterShell=clubModel.renderRoster('IT-1','en',clubModel.copies.en,null)
  .replace('<section class="club-roster"', '<section hidden class="club-roster club-first-paint-roster"')
  .replaceAll('/clubs/it/1/roster?', '?');
 return '<section id="app-divisions" class="app-view app-world-view" aria-labelledby="club-title">'+
  '<div id="club-page" aria-live="polite">'+
  '<header class="club-header club-first-paint-header" aria-hidden="true"><span class="app-world-club-crest-placeholder club-crest fa-crest-loading"></span><div>'+
  '<h1 id="club-title" class="app-page-title"><span class="sr-only" data-club-title-fallback>Club</span><span class="club-fp-bar club-fp-header-name" aria-hidden="true"></span></h1>'+
  '<p class="club-location"><span class="club-first-paint-flag" aria-hidden="true"></span><span data-club-first-paint-location><span class="club-fp-bar club-fp-header-location" aria-hidden="true"></span></span></p>'+
  '</div></header>'+
  '<nav class="app-competition-tabs club-tabs" aria-label="Club pages">'+
  ['overview','roster','fixtures','records','history'].map(view=>'<a class="app-competition-tab" data-club-first-paint-tab="'+view+'">'+view[0].toUpperCase()+view.slice(1)+'</a>').join('')+
  '</nav>'+
  '<div class="club-overview-layout club-first-paint-overview" aria-hidden="true"><div class="club-overview-main"><section class="app-panel club-identity club-first-paint-panel" aria-busy="true"><h2 data-club-first-paint-title="identity">Club identity</h2><dl class="club-facts"><div><dt data-club-first-paint-label="nameLabel">Name</dt><dd data-club-first-paint-value="nameLabel"><span class="club-fp-bar" style="--club-fp-width:62%" aria-hidden="true"></span></dd></div><div><dt data-club-first-paint-label="country">Country</dt><dd data-club-first-paint-value="country"><span class="club-fp-bar" style="--club-fp-width:52%" aria-hidden="true"></span></dd></div><div><dt data-club-first-paint-label="city">City</dt><dd data-club-first-paint-value="city"><span class="club-fp-bar" style="--club-fp-width:42%" aria-hidden="true"></span></dd></div><div><dt data-club-first-paint-label="abbr">Abbreviation</dt><dd><span class="club-fp-bar club-fp-abbr" aria-hidden="true"></span></dd></div><div><dt data-club-first-paint-label="colorsLabel">Colors</dt><dd><span class="club-colors club-fp-colors" aria-hidden="true"><span class="club-color-value"><span class="club-color club-fp-color-swatch" aria-hidden="true"></span><span class="club-fp-bar club-fp-hex" aria-hidden="true"></span></span><span class="club-color-value"><span class="club-color club-fp-color-swatch" aria-hidden="true"></span><span class="club-fp-bar club-fp-hex" aria-hidden="true"></span></span></span></dd></div><div><dt data-club-first-paint-label="nickname">Nickname</dt><dd><span class="club-fp-bar" style="--club-fp-width:65%"></span></dd></div><div><dt data-club-first-paint-label="stadium">Stadium</dt><dd><span class="club-fp-bar" style="--club-fp-width:84%"></span></dd></div><div class="club-fact-rivalries"><dt data-club-first-paint-label="rivalriesLabel">Rivalries</dt><dd><span class="club-fp-bar" style="--club-fp-width:83%"></span></dd></div><div class="club-fact-description"><dt data-club-first-paint-label="descriptionLabel">Description</dt><dd><span class="club-fp-bar" style="--club-fp-width:90%"></span></dd></div></dl></section></div><aside class="app-panel club-kits club-first-paint-panel"><h2 data-club-first-paint-title="kits">Kits</h2><p data-club-first-paint-label="kitsPending">Kits not yet available</p></aside><section class="app-panel club-competition club-first-paint-panel" aria-busy="true"><h2 data-club-first-paint-title="competitions">Competitions</h2><div class="club-competition-list club-fp-competition" aria-busy="true"><div class="club-competition-layout club-competition-entry"><div class="club-competition-identity"><span class="club-competition-logo club-fp-competition-logo" aria-hidden="true"></span><div class="club-competition-copy"><strong class="club-competition-name"><span class="club-fp-bar club-fp-competition-name" aria-hidden="true"></span></strong><span class="club-competition-tier"><span class="club-fp-bar club-fp-competition-tier" aria-hidden="true"></span></span></div></div><div class="club-competition-summary"><dl class="club-competition-metrics"><div><dt data-club-first-paint-label="statusLabel">Status</dt><dd><span class="club-fp-bar club-fp-competition-position" aria-hidden="true"></span></dd></div></dl><div class="club-competition-next"><span class="club-competition-label" data-club-first-paint-label="nextMatchLabel">Next match</span><div class="club-competition-next-content"><span class="club-fp-bar club-fp-competition-fixture" aria-hidden="true"></span><span class="club-fp-bar club-fp-competition-round" aria-hidden="true"></span></div></div></div></div></div></section></div>'+
  rosterShell+
  recordsShell+
  '<section class="club-history club-first-paint-panel club-first-paint-other" aria-hidden="true" aria-busy="true" hidden><div class="club-history-table-wrap"><table class="club-history-table" aria-label="History"><colgroup><col class="club-history-col-season"><col class="club-history-col-name"><col class="club-history-col-position"><col class="club-history-col-number"><col class="club-history-col-number"><col class="club-history-col-number"><col class="club-history-col-number"><col class="club-history-col-number"><col class="club-history-col-number"><col class="club-history-col-number"><col class="club-history-col-number"></colgroup><thead><tr><th scope="col" class="club-history-season-col" data-club-history-label="season" aria-label="Season">Season</th><th scope="col" class="club-history-name-col" data-club-history-label="competition" aria-label="Competition">Competition</th><th scope="col" class="club-history-position-col" data-club-history-label="result" aria-label="Result">Result</th><th scope="col" class="club-history-number-col" data-club-history-label="played">MP</th><th scope="col" class="club-history-number-col" data-club-history-label="won">W</th><th scope="col" class="club-history-number-col" data-club-history-label="drawn">D</th><th scope="col" class="club-history-number-col" data-club-history-label="lost">L</th><th scope="col" class="club-history-number-col" data-club-history-label="gf">GF</th><th scope="col" class="club-history-number-col" data-club-history-label="ga">GA</th><th scope="col" class="club-history-number-col" data-club-history-label="gd">GD</th><th scope="col" class="club-history-number-col" data-club-history-label="points">Pts</th></tr></thead><tbody><tr class="club-history-season-row club-history-row-loading" aria-hidden="true"><th scope="row" class="club-history-season-value"><span class="club-history-expand club-history-skeleton-label"><span class="club-history-chevron-space" aria-hidden="true"></span><span class="club-fp-bar" aria-hidden="true"></span></span></th><td class="club-history-total-label"><span class="club-history-total-value"><span class="club-fp-bar" aria-hidden="true"></span></span></td><td></td><td class="club-history-skeleton-stat" data-club-history-skeleton="played"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="30" aria-hidden="true"></span></span></td><td class="club-history-skeleton-stat" data-club-history-skeleton="won"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="18" aria-hidden="true"></span></span></td><td class="club-history-skeleton-stat" data-club-history-skeleton="drawn"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="10" aria-hidden="true"></span></span></td><td class="club-history-skeleton-stat" data-club-history-skeleton="lost"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="12" aria-hidden="true"></span></span></td><td class="club-history-skeleton-stat" data-club-history-skeleton="gf"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="104" aria-hidden="true"></span></span></td><td class="club-history-skeleton-stat" data-club-history-skeleton="ga"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="104" aria-hidden="true"></span></span></td><td class="club-history-skeleton-stat" data-club-history-skeleton="gd"><span class="club-history-stat-value"><span class="club-fp-bar" data-skeleton-sample="+52" aria-hidden="true"></span></span></td><td></td></tr></tbody></table></div></section>'+
  fixtureUI.render().replace('<section class="club-fixtures"', `<section hidden data-labels='${JSON.stringify(fixtureUI.copy).replaceAll("'", "&#39;")}' class="club-fixtures"`)+
  '<script data-fa-club-first-paint>'+firstPaintScript+'</script></div>'+
  '<noscript><p>JavaScript is required to display club pages.</p></noscript></section>';
}

/** Build-time, read-only identity projection for Club Roster/Fixtures/Stats/History.
 * Club Overview retains full translations, biographies and rivalries.
 */
export function projectClubIdentityManifest(manifest){
 if(manifest?.schemaVersion!==1||!Array.isArray(manifest.clubs)||manifest.clubs.length!==320||
    !Array.isArray(manifest.divisions)||manifest.divisions.length!==16||
    !manifest.countryFlags||typeof manifest.countryFlags!=='object'||
    !manifest.clubCrests||typeof manifest.clubCrests!=='object')throw Error('Invalid canonical club source');
 const keys=['countryId','clubId','city','primaryName','fullName','compactName','abbr','divisionId'];
 const seen=new Set();
 const clubs=manifest.clubs.map(club=>{
  const id=club.countryId+'-'+club.clubId;
  if(seen.has(id)||typeof club.countryId!=='string'||!Number.isInteger(club.clubId)||
     !['city','primaryName','fullName','compactName','abbr'].every(k=>typeof club[k]==='string')||
     !(club.divisionId===null||typeof club.divisionId==='string'))throw Error('Invalid club projection '+id);
  seen.add(id);
  return Object.fromEntries(keys.map(k=>[k,club[k]]));
 });
 return {schemaVersion:1,projection:'club-identity-v1',approved:manifest.approved,
  clubCrests:manifest.clubCrests,countryFlags:manifest.countryFlags,
  divisions:manifest.divisions,clubs};
}


/** Generated immutable profile for one Club Overview, excluding sporting state. */
export function projectClubOverviewProfile(manifest,clubKey){
 if(manifest?.schemaVersion!==1||!Array.isArray(manifest.clubs)||manifest.clubs.length!==320||
    !Array.isArray(manifest.rivalries)||typeof clubKey!=='string'||!/^(?:IT|ENG|ES|DE|FR|PT|NL|BR)-(?:[1-9]|[1-3][0-9]|40)$/.test(clubKey))
  throw Error('Invalid Club Overview projection source');
 const club=manifest.clubs.find(c=>c.countryId+'-'+c.clubId===clubKey);
 if(!club||!['en','de','es','fr','it'].every(lang=>typeof club.descriptions?.[lang]==='string'))
  throw Error('Missing canonical club profile '+clubKey);
 const rivalries=manifest.rivalries.filter(r=>r.clubAId===clubKey||r.clubBId===clubKey);
 return {schemaVersion:1,projection:'club-overview-v1',clubKey,club,rivalries};
}

export function clubOutputs({template,replacements,clubs,divisions,allocations,countryFlags}){
 const catalog=loadWorldCatalog();
 const rivalries=catalog.rivalries;
 const manifest={schemaVersion:1,approved:allocations.approved,clubCrests:clubCrestAssets().catalog,countryFlags,rivalries,
  divisions:divisions.map(({id,name,tier,countryId,countryName})=>({id,name,tier,countryId,countryName})),
  clubs:[...clubs].sort((a,b)=>a.countryId.localeCompare(b.countryId,'en')||a.clubId-b.clubId).map(c=>{
   const localized=catalog.getDescriptions(c.countryId+'-'+c.clubId);
   if(!localized||['en','de','es','fr','it'].some(lang=>!localized[lang]))throw Error('Missing club translations');
   return {...c,descriptions:localized,divisionId:catalog.getDivisionForClub(c.countryId+'-'+c.clubId)};
  })};
 const firstPaintScript='('+bootstrapClubFirstPaint.toString()+')('+[clubModel.rosterLabels,clubModel.rosterTabs,Object.fromEntries(['group','competition'].map(id=>[id,fixtureUI.control(id,'','',[],'club-roster')])),clubModel.rosterSortKeys('stats').slice(3),clubModel.rosterStatHelp,recordsUI.words,Object.fromEntries(recordsUI.seasonKeys.map((key,i)=>[key,recordsUI.careerKeys[i]]))].map(value=>JSON.stringify(value)).join(',')+');';
 const staticContent=buildClubShell(firstPaintScript);
 let html=template;
 for(const [token,value] of Object.entries({...replacements,'@@FA_WORLD_SECTION@@':staticContent}))html=html.replaceAll(token,value);
 html=html.replace('class="fa-shell-link is-active" id="app-nav-divisions"','class="fa-shell-link" id="app-nav-divisions"').replace('data-app-view="divisions" aria-current="page"','data-app-view="divisions"');
 html=html.replace('</head>','  <link rel="stylesheet" href="/assets/club-page.css">\n  <script src="/assets/club-fixtures.js" defer></script>\n  <script src="/assets/competition-history.js" defer></script>\n  <script src="/assets/club-records.js" defer></script>\n  <script src="/assets/market-value-format.js" defer></script>\n  <script src="/assets/club-model.js" defer></script>\n  <script src="/assets/club-page.js" defer></script>\n</head>');
 html=html.replace('<title>Competitions — Football Conductor</title>','<title>Club — Football Conductor</title>');
 html=html.replace('<body class="app-body">','<body class="app-body">\n  <a class="skip-link" href="#main-content">Skip to content</a>');
 return [{path:'clubs/_shared/index.html',content:html},
  {path:'clubs/_shared/manifest.json',content:JSON.stringify(manifest,null,2)+'\n'},
  {path:'clubs/_shared/identity.json',content:JSON.stringify(projectClubIdentityManifest(manifest))+'\n'},
  ...manifest.clubs.map(c=>({
   path:'clubs/_profiles/'+c.countryId+'-'+c.clubId+'.json',
   content:JSON.stringify(projectClubOverviewProfile(manifest,c.countryId+'-'+c.clubId))+'\n'
  }))];
}
