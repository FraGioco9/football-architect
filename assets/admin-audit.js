/* #589: protected, read-only audit UI. Keep records in memory only. */
(()=>{
'use strict';
const doc=document,host=doc.querySelector('#app-admin'),root=host?.querySelector('[data-admin-audit]');
const keys=['audit','description','checking','refresh','date','category','operation','outcome','id','allCategories','allOperations','calendar','world','players','economy','permissions','licenses','from','to','apply','previous','next','note','close','completed','empty','denied','failed','stale','invalid','ready'];
const words={
 en:['Audit','Inspect recorded administrative operations','Checking access…','Refresh','Date & time (UTC)','Category','Operation','Outcome','ID','All categories','All operations','Calendar','World','Players','Economy','Permissions','Licenses','From (UTC)','To (UTC)','Apply','Previous','Next','Recorded operations only. Missing or failed attempts may not be recorded.','Close','Completed','No matching operations.','Access denied.','Unable to load audit.','History changed. Refresh to continue.','Invalid filters.','Recorded operations'],
 it:['Audit','Consulta le operazioni amministrative registrate','Verifica accesso…','Aggiorna','Data e ora (UTC)','Categoria','Operazione','Esito','ID','Tutte le categorie','Tutte le operazioni','Calendario','Mondo','Giocatori','Economia','Permessi','Licenze','Dal (UTC)','Al (UTC)','Applica','Precedente','Successiva','Solo operazioni registrate. I tentativi mancanti o falliti potrebbero non essere registrati.','Chiudi','Completata','Nessuna operazione corrispondente.','Accesso negato.','Impossibile caricare lo storico.','Lo storico è cambiato. Aggiorna per continuare.','Filtri non validi.','Operazioni registrate'],
 de:['Audit','Erfasste Verwaltungsvorgänge einsehen','Zugriff wird geprüft…','Aktualisieren','Datum und Uhrzeit (UTC)','Kategorie','Vorgang','Ergebnis','ID','Alle Kategorien','Alle Vorgänge','Kalender','Welt','Spieler','Wirtschaft','Berechtigungen','Lizenzen','Von (UTC)','Bis (UTC)','Anwenden','Zurück','Weiter','Nur erfasste Vorgänge. Fehlende oder fehlgeschlagene Versuche sind möglicherweise nicht erfasst.','Schließen','Abgeschlossen','Keine passenden Vorgänge.','Zugriff verweigert.','Audit konnte nicht geladen werden.','Verlauf geändert. Bitte aktualisieren.','Ungültige Filter.','Erfasste Vorgänge'],
 es:['Auditoría','Consultar operaciones administrativas registradas','Comprobando acceso…','Actualizar','Fecha y hora (UTC)','Categoría','Operación','Resultado','ID','Todas las categorías','Todas las operaciones','Calendario','Mundo','Jugadores','Economía','Permisos','Licencias','Desde (UTC)','Hasta (UTC)','Aplicar','Anterior','Siguiente','Solo operaciones registradas. Puede que no se registren los intentos fallidos o ausentes.','Cerrar','Completada','No hay operaciones coincidentes.','Acceso denegado.','No se pudo cargar la auditoría.','El historial ha cambiado. Actualiza para continuar.','Filtros no válidos.','Operaciones registradas'],
 fr:['Audit','Consulter les opérations administratives enregistrées','Vérification de l’accès…','Actualiser','Date et heure (UTC)','Catégorie','Opération','Résultat','ID','Toutes les catégories','Toutes les opérations','Calendrier','Monde','Joueurs','Économie','Autorisations','Licences','Du (UTC)','Au (UTC)','Appliquer','Précédent','Suivant','Opérations enregistrées uniquement. Les tentatives absentes ou échouées peuvent ne pas être enregistrées.','Fermer','Terminée','Aucune opération correspondante.','Accès refusé.','Impossible de charger l’audit.','Historique modifié. Actualisez pour continuer.','Filtres invalides.','Opérations enregistrées']
};
const catalog=[
 ['calendar','reschedule-admin-event-v1',"Event rescheduling","Riprogrammazione evento","Ereignisverschiebung","Reprogramación de evento","Replanification d’événement"],
 ['calendar','initialize-admin-events-v2',"Calendar initialization","Inizializzazione calendario","Kalenderinitialisierung","Inicialización del calendario","Initialisation du calendrier"],
 ['calendar','confirm-admin-event-v1',"Event confirmation","Conferma evento","Ereignisbestätigung","Confirmación de evento","Confirmation d’événement"],
 ['calendar','stage-domestic-calendar-v1',"Domestic calendar preparation","Preparazione calendario nazionale","Vorbereitung des nationalen Kalenders","Preparación del calendario nacional","Préparation du calendrier national"],
 ['calendar','publish-international-calendar-v1',"International calendar publication","Pubblicazione calendario internazionale","Veröffentlichung des internationalen Kalenders","Publicación del calendario internacional","Publication du calendrier international"],
 ['calendar','execute-international-draw-v1','International draw','Sorteggio internazionale','Internationale Auslosung','Sorteo internacional','Tirage international'],
 ['calendar','start-admin-calendar-v1',"Calendar start","Avvio calendario","Kalenderstart","Inicio del calendario","Démarrage du calendrier"],
 ['calendar','advance-admin-calendar-v1',"Calendar advancement","Avanzamento calendario","Kalenderfortschritt","Avance del calendario","Avancement du calendrier"],
 ['calendar','start-season-v1',"Season start","Avvio stagione","Saisonstart","Inicio de temporada","Début de saison"],
 ['calendar','advance-season-v1',"Season advancement","Avanzamento stagione","Saisonfortschritt","Avance de temporada","Avancement de saison"],
 ['world','prepare-season-v1',"Season preparation","Preparazione stagione","Saisonvorbereitung","Preparación de temporada","Préparation de saison"],
 ['world','confirm-season-zero-entrants-v1',"Entrant confirmation","Conferma partecipanti","Teilnehmerbestätigung","Confirmación de participantes","Confirmation des participants"],
 ['world','approve-season-two-v1',"Season two approval","Approvazione seconda stagione","Genehmigung der zweiten Saison","Aprobación de la segunda temporada","Approbation de la deuxième saison"],
 ['world','prepare-season-two-v2',"Season two preparation","Preparazione seconda stagione","Vorbereitung der zweiten Saison","Preparación de la segunda temporada","Préparation de la deuxième saison"],
 ['world','approve-qualified-season-v1',"Qualified season approval","Approvazione stagione qualificata","Genehmigung der qualifizierten Saison","Aprobación de temporada clasificada","Approbation de la saison qualifiée"],
 ['world','prepare-qualified-season-v1',"Qualified season preparation","Preparazione stagione qualificata","Vorbereitung der qualifizierten Saison","Preparación de temporada clasificada","Préparation de la saison qualifiée"],
 ['world','archive-season-v2',"Season archiving","Archiviazione stagione","Saisonarchivierung","Archivo de temporada","Archivage de saison"],
 ['world','close-season-v2',"Season closure","Chiusura stagione","Saisonabschluss","Cierre de temporada","Clôture de saison"],
 ['world','reset-world-v1',"World reset","Reset del mondo","Weltreset","Restablecimiento del mundo","Réinitialisation du monde"],
 ['world','publish-opening-world-v1',"Opening world publication","Pubblicazione mondo iniziale","Veröffentlichung der Startwelt","Publicación del mundo inicial","Publication du monde initial"],
 ['world','prepare-opening-world',"Opening world preparation","Preparazione mondo iniziale","Vorbereitung der Startwelt","Preparación del mundo inicial","Préparation du monde initial"],
 ['world','populate-opening-batch',"Opening world batch","Lotto mondo iniziale","Startwelt-Batch","Lote del mundo inicial","Lot du monde initial"],
 ['players','sign-initial-ai-contract-v1',"Initial contract signing","Firma contratto iniziale","Startvertragsabschluss","Firma del contrato inicial","Signature du contrat initial"],
 ['players','sign-opening-slot-v1',"Opening contract signing","Firma contratto di apertura","Eröffnungsvertragsabschluss","Firma del contrato de apertura","Signature du contrat d’ouverture"],
 ['players','generate-players',"Player generation","Generazione giocatori","Spielergenerierung","Generación de jugadores","Génération de joueurs"],
 ['permissions','admin-permission-grant',"Admin permission grant","Concessione permessi Admin","Admin-Berechtigungsvergabe","Concesión de permisos Admin","Attribution des autorisations Admin"],
 ['permissions','admin-permission-revoke',"Admin permission revocation","Revoca permessi Admin","Entzug der Admin-Berechtigungen","Revocación de permisos Admin","Révocation des autorisations Admin"],
 ['licenses','club-license-assign',"License assignment","Assegnazione licenza","Lizenzzuweisung","Asignación de licencia","Attribution de licence"],
 ['licenses','club-license-replace',"License replacement","Sostituzione licenza","Lizenzwechsel","Sustitución de licencia","Remplacement de licence"],
 ['licenses','club-license-revoke',"License revocation","Revoca licenza","Lizenzentzug","Revocación de licencia","Révocation de licence"],
 ['economy','complete-reward-calendar-v1',"Reward calendar completion","Completamento calendario premi","Abschluss des Prämienkalenders","Finalización del calendario de premios","Clôture du calendrier des primes"],
 ['economy','reserve-reward-budget',"Reward budget reservation","Riserva budget premi","Prämienbudgetreservierung","Reserva del presupuesto de premios","Réservation du budget des primes"],
];
const purposeLabels=[
 ['GENESIS_RESERVE','Genesis reserve','Riserva iniziale','Startreserve','Reserva inicial','Réserve initiale'],
 ['ISSUE_RESERVE',"Reserve issuance","Emissione riserva","Reserveausgabe","Emisión de reserva","Émission de la réserve"],
 ['CLUB_OPENING','Club opening','Capitale iniziale club','Vereinsstartkapital','Capital inicial del club','Capital initial du club'],
 ['REWARD','Reward','Premio','Prämie','Premio','Prime'],
 ['PAYROLL_HUMAN','Human-agent payroll','Stipendi agente umano','Gehälter menschlicher Agent','Nómina agente humano','Paie agent humain'],
 ['PAYROLL_AI','AI-agent payroll','Stipendi agente IA','Gehälter KI-Agent','Nómina agente IA','Paie agent IA'],
 ['RETIRE_RESERVE',"Reserve retirement","Ritiro riserva","Reserveeinzug","Retirada de reserva","Retrait de la réserve"],
 ['YOUTH_PURCHASE','Youth purchase','Acquisto giovane','Jugendkauf','Compra juvenil','Achat jeune'],
 ['PRIMARY_MANDATE_PURCHASE','Primary mandate','Mandato primario','Primärmandat','Mandato primario','Mandat primaire'],
 ['SPORTING_TRANSFER','Sporting transfer','Trasferimento sportivo','Spielertransfer','Traspaso deportivo','Transfert sportif'],
 ['CAPITAL_PURCHASE','Capital purchase','Acquisto capitale','Kapitalkauf','Compra de capital','Achat de capital'],
 ['ARC_ACQUISITION','Credit acquisition','Acquisizione crediti','Guthabenerwerb','Adquisición de créditos','Acquisition de crédits'],
 ['MANDATE_TRADE','Mandate trade','Scambio mandato','Mandatshandel','Intercambio de mandato','Échange de mandat'],
 ['record-economic-policy',"Economic policy record","Registrazione politica economica","Erfassung der Wirtschaftsrichtlinie","Registro de política económica","Enregistrement de la politique économique"],
 ['REVERSAL','Reversal','Storno','Storno','Reversión','Contrepassation']
];
for(const p of purposeLabels)catalog.push(['economy',...p]);
const lang=()=>['en','it','de','es','fr'].includes(doc.documentElement.lang)?doc.documentElement.lang:'en';
const resetLabels={en:'Reset filters',it:'Azzera filtri',de:'Filter zurücksetzen',es:'Restablecer filtros',fr:'Réinitialiser les filtres'};
const tr=k=>k==='resetFilters'?resetLabels[lang()]:(words[lang()][keys.indexOf(k)]||k);
const locales={en:'en-GB',it:'it-IT',de:'de-DE',es:'es-ES',fr:'fr-FR'};
const paginationWords={en:['Page','of','Audit pages'],it:['Pagina','di','Pagine audit'],de:['Seite','von','Audit-Seiten'],es:['Página','de','Páginas de auditoría'],fr:['Page','sur','Pages d’audit']};
const op=k=>{const row=catalog.find(x=>x[1]===k);return row?row[2+['en','it','de','es','fr'].indexOf(lang())]:k};
const translate=()=>{doc.querySelectorAll('[data-audit-copy]').forEach(n=>{n.textContent=tr(n.dataset.auditCopy)});host?.querySelector('[data-admin-back]')?.setAttribute('aria-label',({en:'Back to Admin',it:'Torna ad Admin',de:'Zurück zu Admin',es:'Volver a Administración',fr:'Retour à Admin'})[lang()]);};
translate();
if(!root){new MutationObserver(translate).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});return}
const q=s=>root.querySelector(s),form=q('[data-audit-filters]'),body=q('[data-audit-rows]'),status=q('[data-audit-status]'),prev=q('[data-audit-prev]'),next=q('[data-audit-next]'),refresh=q('[data-audit-refresh]'),dialog=q('[data-audit-dialog]'),fullId=q('[data-audit-full-id]');
const fields=['category','operation','from','to','id'];
const skeleton=body.innerHTML,pageSize=Number(root.dataset.auditPageSize);
let data=[],finance=false,authorized=false,stack=[null],nextCursor=null,total=null,request=null,ticket=0,state='checking',busy=false,active=new URLSearchParams(location.search);
const field=k=>form.elements.namedItem(k);
const mountDropdown=window.fcAdminDropdowns?.(window,'admin-audit');
// Replace static, identically styled placeholders synchronously: no native select flash.
const dropdowns=mountDropdown?['category','operation'].map((key,index)=>{
 const select=field(key),placeholder=select.nextElementSibling;
 const update=mountDropdown(select,false,index);
 if(placeholder?.hasAttribute('data-audit-dropdown-placeholder'))placeholder.remove();
 return update;
}):[];
const table=q('.audit-table');
function syncScrollHints(){table.dataset.canScrollLeft=String(table.scrollLeft>1);table.dataset.canScrollRight=String(table.scrollLeft+table.clientWidth<table.scrollWidth-1)}
table.addEventListener('scroll',syncScrollHints,{passive:true});
if(window.ResizeObserver){const observer=new ResizeObserver(syncScrollHints);observer.observe(table);observer.observe(table.querySelector('table'))}
syncScrollHints();
const syncDropdowns=()=>dropdowns.forEach(update=>update());
const setStatus=k=>{state=k;status.textContent=tr(k);status.removeAttribute('data-audit-copy')};
const option=(value,label)=>{const n=doc.createElement('option');n.value=value;n.textContent=label;return n};
function options(selected=field('operation').value,cat=field('category').value){
 const f=field('operation');f.replaceChildren(option('',tr('allOperations')));
 for(const row of catalog)if((finance||row[0]!=='economy')&&(!cat||row[0]===cat))f.append(option(row[1],op(row[1])));
 f.value=selected;if(f.selectedIndex<0)f.value='';syncDropdowns();
}
function categories(selected=field('category').value){
 const f=field('category');f.replaceChildren(option('',tr('allCategories')));
 for(const k of ['calendar','world','players','permissions','licenses',...(finance?['economy']:[])])f.append(option(k,tr(k)));
 f.value=selected;if(f.selectedIndex<0)f.value='';syncDropdowns();
}
function syncForm(){categories(active.get('category')||'');options(active.get('operation')||'');for(const k of ['from','to','id'])field(k).value=active.get(k)||'';syncDropdowns()}
function translateForm(){const draft=Object.fromEntries(fields.map(k=>[k,field(k).value]));categories(draft.category);options(draft.operation);syncDropdowns()}
function sync(){syncScrollHints();root.setAttribute('aria-busy',String(busy));prev.disabled=busy||stack.length<=1;next.disabled=busy||!nextCursor;refresh.disabled=busy;for(const k of fields)field(k).disabled=busy||!authorized;q('[data-audit-apply]').disabled=busy||!authorized;q('[data-audit-reset]').disabled=busy||!authorized;syncDropdowns();const page=q('[data-audit-page]'),[pageWord,ofWord,navLabel]=paginationWords[lang()];q('[data-audit-pagination]').setAttribute('aria-label',navLabel);if(total===null){if(!page.querySelector('.app-skeleton-bar')){const bar=doc.createElement('span');bar.className='app-skeleton-bar';page.replaceChildren(bar)}}else page.textContent=pageWord+' '+stack.length+' '+ofWord+' '+Math.max(1,Math.ceil(total/pageSize))}
function clear(){data=[];nextCursor=null;total=null;body.replaceChildren();if(dialog.open)dialog.close();fullId.textContent=''}
function render(){
 body.replaceChildren();
 if(!data.length&&state!=='ready'&&state!=='checking'){
  const row=doc.createElement('tr'),cell=doc.createElement('td');row.className='audit-empty';cell.colSpan=5;cell.textContent=tr(state);row.append(cell);body.append(row);return;
 }
 const date=new Intl.DateTimeFormat(locales[lang()],{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
 const time=new Intl.DateTimeFormat(locales[lang()],{timeStyle:'medium',timeZone:'UTC'});
 for(const item of data){
  const row=doc.createElement('tr'),dateCell=doc.createElement('td'),instant=new Date(item.occurredAt*1000),day=doc.createElement('span'),clock=doc.createElement('span');
  day.textContent=date.format(instant);clock.textContent=time.format(instant);clock.className='audit-time';dateCell.append(day,clock);row.append(dateCell);
  const categoryCell=doc.createElement('td');categoryCell.textContent=tr(item.category);row.append(categoryCell);
  const operationCell=doc.createElement('td'),label=doc.createElement('span');label.className='audit-operation';label.textContent=op(item.operation);operationCell.append(label);
  if(['sign-initial-ai-contract-v1','sign-opening-slot-v1'].includes(item.operation)&&item.player&&Number.isSafeInteger(item.player.id)&&item.player.id>0&&typeof item.player.name==='string'&&item.player.name.trim()){
   const link=doc.createElement('a');link.className='audit-player-link';link.href='/players/'+item.player.id;link.textContent=item.player.name;const name=doc.createElement('span');name.className='audit-player-name';name.append(link);operationCell.append(name)
  }
  row.append(operationCell);
  const outcomeCell=doc.createElement('td');outcomeCell.textContent=tr(item.outcome);row.append(outcomeCell);
  const cell=doc.createElement('td'),button=doc.createElement('button');button.type='button';button.dataset.auditId='';button.textContent=item.id;button.setAttribute('aria-label',tr('id')+': '+item.id);
  button.addEventListener('click',()=>{fullId.textContent=item.id;dialog.showModal()});cell.append(button);row.append(cell);body.append(row);
 }
 for(let i=data.length;i<pageSize;i++){const row=doc.createElement('tr');row.className='audit-blank';row.setAttribute('aria-hidden','true');for(let j=0;j<5;j++)row.append(doc.createElement('td'));body.append(row)}
}
function query(cursor){
 const out=new URLSearchParams();
 for(const k of ['category','operation','id'])if(active.get(k))out.set(k,active.get(k));
 for(const k of ['from','to'])if(active.get(k)){
  const v=active.get(k);if(!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('invalid');
  const sec=Date.parse(v+'T00:00:00Z')/1000;if(!Number.isSafeInteger(sec)||sec<=0)throw Error('invalid');
  out.set(k,String(sec+(k==='to'?86399:0)));
 }
 if(cursor)out.set('cursor',cursor);
 return out;
}
async function load(reset=false){
 if(reset)stack=[null];
 request?.abort();request=new AbortController();const current=++ticket;
 const knownTotal=reset?null:total;clear();total=knownTotal;busy=true;body.innerHTML=skeleton;setStatus('checking');sync();
 try{
  let params;try{params=query(stack.at(-1))}catch{if(current===ticket){clear();setStatus('invalid')}return}
  const res=await fetch('/api/admin/audit'+(params.size?'?'+params.toString():''),{credentials:'same-origin',cache:'no-store',signal:request.signal});
  if(current!==ticket)return;
  if(!res.ok){clear();if(res.status===404||res.status>=500){authorized=false;finance=false;syncForm();host.dataset.adminAccess='unavailable'}if(res.status===401||res.status===403){authorized=false;finance=false;syncForm();host.dataset.adminAccess='denied';window.fcAdminAccess=false;window.dispatchEvent(new CustomEvent('fc:admin-access',{detail:false}))}setStatus(res.status===401||res.status===403?'denied':res.status===409?'stale':res.status===422?'invalid':'failed');if(res.status===409)stack=[null];return}
  const result=await res.json();if(current!==ticket)return;
  if(!Array.isArray(result.rows)||result.rows.length>pageSize||!Number.isSafeInteger(result.total)||result.total<result.rows.length||typeof result.finance!=='boolean'||(result.nextCursor!==null&&typeof result.nextCursor!=='string'))throw Error('invalid');
  for(const row of result.rows)if(!Number.isSafeInteger(row.occurredAt)||row.occurredAt<=0||typeof row.id!=='string'||row.outcome!=='completed'||!keys.includes(row.category)||(!result.finance&&row.category==='economy'))throw Error('invalid');
  data=result.rows;finance=result.finance;authorized=true;nextCursor=result.nextCursor;total=result.total;syncForm();
  host.hidden=false;host.dataset.adminAccess='granted';window.fcAdminAccess=true;window.dispatchEvent(new CustomEvent('fc:admin-access',{detail:true}));setStatus(data.length?'ready':'empty');
 }catch(e){if(current===ticket){clear();authorized=false;finance=false;syncForm();host.dataset.adminAccess='unavailable';setStatus('failed')}}
 finally{if(current===ticket){busy=false;render();sync()}}
}
form.addEventListener('submit',e=>{e.preventDefault();if(busy||!authorized)return;const p=new URLSearchParams();for(const k of fields){const value=field(k).value.trim();if(value)p.set(k,value)}active=p;history.pushState(null,'',location.pathname+(p.size?'?'+p.toString():''));void load(true)});
q('[data-audit-reset]').addEventListener('click',()=>{if(busy||!authorized)return;active=new URLSearchParams();syncForm();if(location.search)history.pushState(null,'',location.pathname);void load(true)});
field('category').addEventListener('change',()=>options(''));
refresh.addEventListener('click',()=>void load(true));
prev.addEventListener('click',()=>{if(stack.length>1){stack.pop();void load()}});
next.addEventListener('click',()=>{if(nextCursor){stack.push(nextCursor);void load()}});
q('[data-audit-close]').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{fullId.textContent=''});
window.addEventListener('popstate',()=>{active=new URLSearchParams(location.search);syncForm();void load(true)});
window.addEventListener('pagehide',()=>{++ticket;request?.abort();clear();finance=false;authorized=false;busy=false;syncForm();sync();host.hidden=true;host.dataset.adminAccess='pending'});
window.addEventListener('pageshow',e=>{if(e.persisted){host.hidden=false;void load(true)}});
new MutationObserver(()=>{translate();translateForm();setStatus(state);if(!busy)render();sync()}).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
syncForm();void load(true);
})();
