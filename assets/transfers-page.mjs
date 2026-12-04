import './market-value-format.js';
import {TRANSFERS_PLAYER_PAGE_SIZE as PAGE_SIZE} from './transfers-discovery.mjs';
import {transfersDiscoveryRequest,projectTransfersDiscovery} from './transfers-discovery.mjs';

// #587: anonymous, read-only player discovery. No transfer actions or market claims.
const mountedTransfers=new WeakMap();
export function mountTransfers(root){
 if(!root)return null;
 const existing=mountedTransfers.get(root);if(existing)return existing;
 const find=id=>root.querySelector('#'+id);
 const form=find('transfers-filters');
 const nameInput=find('transfers-name');
 const positionInput=find('transfers-position');
 const reset=find('transfers-reset');
 const minInput=find('transfers-value-min'),maxInput=find('transfers-value-max');
 const sortButton=find('transfers-value-sort'),sortHead=sortButton.closest('th');
 const valuation=globalThis.fcMarketValue;
 const ccValue=value=>/^(?:0|[1-9][0-9]{0,15})$/.test(value||'')&&Number.isSafeInteger(Number(value))?value:'';
 const range=(lo,hi)=>lo&&hi&&Number(lo)>Number(hi)?['','']:[lo,hi];
 const boundLabels={en:['Min','Max'],it:['Min','Max'],de:['Min.','Max.'],es:['Mín.','Máx.'],fr:['Min.','Max.']};
 const rows=find('transfers-rows');
 const status=find('transfers-status');
 const count=find('transfers-count');
 const region=root.querySelector('[data-transfers-region]');
 const prev=find('transfers-prev');
 const next=find('transfers-next');
 const pageInfo=find('transfers-page-info');
 const supportedPositions=new Set('GK RB CB LB RWB LWB DM CM AM RM LM RW LW ST'.split(' '));
 const namePattern=/^[\p{L}\p{M}0-9 .'’\-]{1,80}$/u;
 const copies={
  en:{title:'Transfers',subtitle:'Explore players in the world. Transfer deals are not available yet.',name:'Player name',namePlaceholder:'Search by name',position:'Position',allPositions:'All positions',search:'Search',reset:'Reset',results:'Players',disclaimer:'Club affiliation is verified public data, not a transfer listing or proof of availability.',player:'Player',age:'Age',nationality:'Nationality',club:'Current club',loading:'Loading players…',empty:'No players match these filters.',none:'No players available.',error:'Unable to load players. Try again.',stale:'The world changed. Search again.',previous:'Previous',next:'Next',free:'Free Agent',count:'{n} players',page:'Page {page} of {total}',pager:'Results pages',region:'Transfer discovery results'},
  it:{title:'Transfers',subtitle:'Esplora i calciatori del mondo. Le trattative non sono ancora disponibili.',name:'Nome calciatore',namePlaceholder:'Cerca per nome',position:'Posizione',allPositions:'Tutte le posizioni',search:'Cerca',reset:'Reimposta',results:'Giocatori',disclaimer:'Il club attuale è un dato pubblico verificato, non un annuncio di trasferimento né una conferma di disponibilità.',player:'Giocatore',age:'Età',nationality:'Nazionalità',club:'Club attuale',loading:'Caricamento giocatori…',empty:'Nessun giocatore corrisponde ai filtri.',none:'Nessun giocatore disponibile.',error:'Impossibile caricare i giocatori. Riprova.',stale:'Il mondo è cambiato. Ripeti la ricerca.',previous:'Precedente',next:'Successiva',free:'Svincolato',count:'{n} giocatori',page:'Pagina {page} di {total}',pager:'Pagine dei risultati',region:'Risultati ricerca Transfers'},
  de:{title:'Transfers',subtitle:'Entdecke Spieler der Welt. Transfers sind derzeit noch nicht möglich.',name:'Spielername',namePlaceholder:'Nach Namen suchen',position:'Position',allPositions:'Alle Positionen',search:'Suchen',reset:'Zurücksetzen',results:'Spieler',disclaimer:'Die Vereinszugehörigkeit ist ein verifizierter öffentlicher Datensatz, kein Transferangebot.',player:'Spieler',age:'Alter',nationality:'Nationalität',club:'Aktueller Verein',loading:'Spieler werden geladen…',empty:'Keine Spieler mit diesen Filtern.',none:'Keine Spieler verfügbar.',error:'Spieler konnten nicht geladen werden. Erneut versuchen.',stale:'Die Spielwelt hat sich geändert. Bitte erneut suchen.',previous:'Zurück',next:'Weiter',free:'Vereinslos',count:'{n} Spieler',page:'Seite {page} von {total}',pager:'Ergebnisseiten',region:'Transfers Suchergebnisse'},
  es:{title:'Transfers',subtitle:'Explora los futbolistas del mundo. Los traspasos aún no están disponibles.',name:'Nombre del jugador',namePlaceholder:'Buscar por nombre',position:'Posición',allPositions:'Todas las posiciones',search:'Buscar',reset:'Restablecer',results:'Jugadores',disclaimer:'La afiliación al club es un dato público verificado, no una oferta de traspaso ni prueba de disponibilidad.',player:'Jugador',age:'Edad',nationality:'Nacionalidad',club:'Club actual',loading:'Cargando jugadores…',empty:'No hay jugadores para estos filtros.',none:'No hay jugadores disponibles.',error:'No se pudieron cargar los jugadores. Inténtalo de nuevo.',stale:'El mundo cambió. Repite la búsqueda.',previous:'Anterior',next:'Siguiente',free:'Agente libre',count:'{n} jugadores',page:'Página {page} de {total}',pager:'Páginas de resultados',region:'Resultados de Transfers'},
  fr:{title:'Transfers',subtitle:'Explorez les joueurs du monde. Les transferts ne sont pas encore disponibles.',name:'Nom du joueur',namePlaceholder:'Rechercher un nom',position:'Poste',allPositions:'Tous les postes',search:'Rechercher',reset:'Réinitialiser',results:'Joueurs',disclaimer:'Le club actuel est une donnée publique vérifiée, pas une annonce de transfert ni une preuve de disponibilité.',player:'Joueur',age:'Âge',nationality:'Nationalité',club:'Club actuel',loading:'Chargement des joueurs…',empty:'Aucun joueur ne correspond aux filtres.',none:'Aucun joueur disponible.',error:'Impossible de charger les joueurs. Réessayez.',stale:'Le monde a changé. Relancez la recherche.',previous:'Précédent',next:'Suivant',free:'Sans club',count:'{n} joueurs',page:'Page {page} sur {total}',pager:'Pages de résultats',region:'Résultats Transfers'}
 };
 const currentLocale=()=>Object.hasOwn(copies,document.documentElement.lang)?document.documentElement.lang:'en';
 const l=()=>copies[currentLocale()];
 // The generated shell carries a legacy loading label; runtime owns status.
 status.removeAttribute('data-transfers-text');
 let state={name:'',position:'',valueMin:'',valueMax:'',sort:'',order:'',offset:0},requestId=0,controller=null,lastPage=null,lastPageKey='',notice='loading',disposed=false;
 // A cross-route history traversal changes location before the outgoing
 // controller is disposed; do not normalize the incoming route or title.
 const active=()=>!disposed&&location.pathname.replace(/\/+$/,'')==='/transfers';
 const listeners=[];
 const listen=(target,type,fn)=>{
  const guarded=event=>{if(active())fn(event)};
  target.addEventListener(type,guarded);
  listeners.push(()=>target.removeEventListener(type,guarded));
 };
 const renderText=()=>{
  if(!active())return;
  const c=l();
  for(const node of root.querySelectorAll('[data-transfers-text]'))node.textContent=c[node.dataset.transfersText]||'';
  for(const node of root.querySelectorAll('[data-transfers-placeholder]'))node.placeholder=c[node.dataset.transfersPlaceholder]||'';
  region.setAttribute('aria-label',c.region);root.querySelector('[data-transfers-pager-label]').setAttribute('aria-label',c.pager);
  const label=valuation.label(currentLocale()),bounds=boundLabels[currentLocale()]||boundLabels.en;
  root.querySelector('[data-transfers-value-min-label]').textContent=label+' ('+bounds[0]+', '+valuation.PUBLIC_CURRENCY.symbol+')';
  root.querySelector('[data-transfers-value-max-label]').textContent=label+' ('+bounds[1]+', '+valuation.PUBLIC_CURRENCY.symbol+')';
  sortButton.querySelector('[data-transfers-value-label]').textContent=label;
  sortHead.setAttribute('aria-sort',state.sort?(state.order==='desc'?'descending':'ascending'):'none');
  document.title=c.title+' — Football Conductor';
  status.textContent=notice==='error'?c.error:notice==='stale'?c.stale:notice==='empty'?(state.name||state.position||state.valueMin||state.valueMax?c.empty:c.none):'';
  if(lastPage){count.textContent=c.count.replace('{n}',new Intl.NumberFormat(currentLocale()).format(lastPage.count));pageInfo.textContent=c.page.replace('{page}',lastPage.page).replace('{total}',lastPage.totalPages);}
 };
 const readLocation=()=>{
  const params=new URLSearchParams(location.search);
  const candidate=params.get('name')||'';
  const name=candidate&&candidate===candidate.trim()&&candidate===candidate.normalize('NFC')&&namePattern.test(candidate)?candidate:'';
  const candidatePosition=params.get('position')||'';
  const position=supportedPositions.has(candidatePosition)?candidatePosition:'';
  const raw=params.get('offset')||'0';
  const offset=/^(?:0|[1-9][0-9]{0,5})$/.test(raw)&&Number(raw)<=499900&&Number(raw)%PAGE_SIZE===0?Number(raw):0;
  const versions=params.getAll('denomination');
  const bound=key=>versions.length===0||(versions.length===1&&versions[0]==='cc2')?ccValue(params.get(key)):'';
  const [valueMin,valueMax]=range(bound('valueMin'),bound('valueMax'));
  const sort=params.get('sort')==='market_value_cc'?'market_value_cc':'';
  const order=sort?(params.get('order')==='asc'?'asc':'desc'):'';
  return {name,position,valueMin,valueMax,sort,order,offset};
 };
 const updateLocation=(method)=>{
  if(!active())return;
  const p=new URLSearchParams();
  const carriedLanguage=new URLSearchParams(location.search).get('lang');
  if(['en','de','es','fr','it'].includes(carriedLanguage))p.set('lang',carriedLanguage);
  if(state.name)p.set('name',state.name);
  if(state.position)p.set('position',state.position);
  if(state.valueMin!=='')p.set('valueMin',state.valueMin);
  if(state.valueMax!=='')p.set('valueMax',state.valueMax);
  if(state.valueMin!==''||state.valueMax!=='')p.set('denomination','cc2');
  if(state.sort){p.set('sort',state.sort);p.set('order',state.order);}
  if(state.offset)p.set('offset',String(state.offset));
  const hash=location.hash||'';
  const nextUrl=location.pathname+(p.size?'?'+p:'')+hash;
  if(location.pathname+location.search+hash!==nextUrl)
   history[method](method==='replaceState'?history.state:null,'',nextUrl);
 };
 const syncForm=()=>{nameInput.value=state.name;positionInput.value=state.position;minInput.value=state.valueMin;maxInput.value=state.valueMax;};
 const setLoading=key=>{
  const retain=!!lastPage&&lastPageKey===key;
  notice='loading';region.setAttribute('aria-busy','true');
  if(!retain){lastPage=null;lastPageKey='';rows.replaceChildren();count.textContent='';pageInfo.textContent='';}
  prev.disabled=true;next.disabled=true;renderText();
 };
 const makeCell=(value,className='')=>{const td=document.createElement('td');if(className)td.className=className;td.textContent=value;return td;};
 const drawRows=page=>{
  const frag=document.createDocumentFragment();
  for(const player of page.players){
   const tr=document.createElement('tr');
   const td=makeCell('');
   const a=document.createElement('a');a.href=player.playerHref;a.textContent=player.name;td.append(a);tr.append(td);
   tr.append(makeCell(player.position));
   tr.append(makeCell(player.age===null?'—':String(player.age)));
   tr.append(makeCell(player.nationality||'—'));
   if(player.clubHref){
    const club=makeCell('');const link=document.createElement('a');link.href=player.clubHref;link.textContent=player.clubName;club.append(link);tr.append(club);
   }else if(player.affiliation==='free-agent'&&player.clubKey===null){
     const club=makeCell('','fc-transfers-muted'),wrap=document.createElement('span');wrap.className='fc-transfers-free-agent';
     const mark=document.createElement('span');mark.className='fc-transfers-free-agent-mark';mark.setAttribute('aria-hidden','true');
     const image=document.createElement('img');image.alt='';image.width=24;image.height=24;image.loading='lazy';image.decoding='async';
     image.addEventListener('error',()=>image.remove(),{once:true});mark.append(image);
     const label=document.createElement('span');label.textContent=l().free;wrap.append(mark,label);club.append(wrap);tr.append(club);
     image.src='/assets/players/free-agent.svg';
    }else tr.append(makeCell('—'));
   tr.append(makeCell(valuation.formatCompactCc(player.market_value_cc,currentLocale()),'fc-transfers-value'));
   frag.append(tr);
  }
  rows.replaceChildren(frag);
 };
 const load=async()=>{
  if(!active())return;
  const ticket=++requestId;
  controller?.abort();controller=new AbortController();
  let url;
  try{url=transfersDiscoveryRequest({...state,denomination:'cc2'});}catch{setLoading('');notice='error';region.setAttribute('aria-busy','false');renderText();return;}
  setLoading(url);
  try{
   const response=await fetch(url,{method:'GET',credentials:'omit',headers:{Accept:'application/json'},signal:controller.signal});
   if(!response.ok){if(response.status===409)throw Error('stale');throw Error('unavailable');}
   const payload=await response.json();
   if(!active()||ticket!==requestId)return;
   const data=projectTransfersDiscovery(payload,{offset:state.offset,denomination:'cc2'});
   if(state.offset>0&&data.page>data.totalPages&&data.players.length===0){state={...state,offset:0};updateLocation('replaceState');void load();return;}
   lastPage=data;lastPageKey=url;drawRows(data);region.setAttribute('aria-busy','false');
   notice=data.players.length?'ready':'empty';
   prev.disabled=state.offset===0;next.disabled=data.page>=data.totalPages||state.offset+PAGE_SIZE>499900;
   renderText();
  }catch(error){
   if(!active()||ticket!==requestId||error?.name==='AbortError')return;
   region.setAttribute('aria-busy','false');lastPage=null;lastPageKey='';rows.replaceChildren();count.textContent='';pageInfo.textContent='';
   notice=error?.message==='stale'?'stale':'error';renderText();
  }
 };
 const navigate=(next,historyMethod='pushState')=>{
  if(!active())return;
  state=next;syncForm();updateLocation(historyMethod);void load();
 };
 listen(form,'submit',event=>{
  event.preventDefault();const candidate=nameInput.value.trim().normalize('NFC');
  if(candidate&& !namePattern.test(candidate)){nameInput.setCustomValidity('Invalid player name');nameInput.reportValidity();return;}
  nameInput.setCustomValidity('');
  const [valueMin,valueMax]=range(ccValue(minInput.value),ccValue(maxInput.value));
  navigate({...state,name:candidate,position:positionInput.value,valueMin,valueMax,offset:0});
 });
 listen(nameInput,'input',()=>nameInput.setCustomValidity(''));
 listen(reset,'click',()=>navigate({name:'',position:'',valueMin:'',valueMax:'',sort:'',order:'',offset:0}));
 listen(sortButton,'click',()=>{
  const order=!state.sort?'desc':state.order==='desc'?'asc':'';
  navigate({...state,sort:order?'market_value_cc':'',order,offset:0});
 });
 listen(prev,'click',()=>{if(!prev.disabled)navigate({...state,offset:state.offset-PAGE_SIZE});});
 listen(next,'click',()=>{if(!next.disabled)navigate({...state,offset:state.offset+PAGE_SIZE});});
 const onPopState=()=>{if(!active())return;state=readLocation();syncForm();updateLocation('replaceState');void load();};
 const observer=new MutationObserver(()=>{if(!active())return;if(lastPage){drawRows(lastPage);}renderText();});
 function dispose(){
  if(disposed)return;
  disposed=true;requestId++;controller?.abort();controller=null;
  observer.disconnect();
  window.removeEventListener('popstate',onPopState);
  while(listeners.length)listeners.pop()();
  mountedTransfers.delete(root);
 }
 mountedTransfers.set(root,dispose);
 try{
  window.addEventListener('popstate',onPopState);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  state=readLocation();syncForm();updateLocation('replaceState');void load();
  return dispose;
 }catch(error){dispose();throw error}
}
if(typeof document!=='undefined'){
 const initialRoot=document.getElementById('app-transfers');
 if(initialRoot){
  mountTransfers(initialRoot);
  void import('./persistent-navigation.mjs').then(api=>api.installPersistentNavigation()).catch(()=>{});
 }
}
