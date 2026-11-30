(()=>{
'use strict';
const ui=window.faAccountUI;if(!ui||ui.redirecting)return;
const translations={
en:["Profile","Change password","Current password","New password","Change password","Sign out","Please sign in.","Password updated. Sign in again.","Action unsuccessful.","Sign in"],
it:["Profilo","Cambia password","Password attuale","Nuova password","Cambia password","Esci","Accedi per continuare.","Password cambiata. Accedi nuovamente.","Operazione non riuscita.","Accedi"],
de:["Profil","Passwort ändern","Aktuelles Passwort","Neues Passwort","Passwort ändern","Abmelden","Bitte anmelden.","Passwort geändert. Bitte erneut anmelden.","Vorgang fehlgeschlagen.","Anmelden"],
es:["Perfil","Cambiar contraseña","Contraseña actual","Nueva contraseña","Cambiar contraseña","Cerrar sesión","Inicia sesión.","Contraseña cambiada. Vuelve a iniciar sesión.","La operación ha fallado.","Acceder"],
fr:["Profil","Modifier le mot de passe","Mot de passe actuel","Nouveau mot de passe","Modifier le mot de passe","Se déconnecter","Veuillez vous connecter.","Mot de passe modifié. Reconnectez-vous.","Opération impossible.","Se connecter"]};
const profileLabels={
 en:['Username','Email'],it:['Nome utente','Email'],
 de:['Benutzername','E-Mail'],es:['Nombre de usuario','Correo electrónico'],
 fr:['Nom d’utilisateur','E-mail']
};
const settingsLabels={
 en:['Security','Edit','Country','City','Save','Change email','New email','Send confirmation links','Not specified','Profile updated.','If the address is available, confirm the links sent to both addresses.','This username is unavailable or the profile could not be saved.','Enter your current password again.','Contact an administrator to change an operator account email.'],
 it:['Sicurezza','Modifica','Paese','Città','Salva','Cambia email','Nuova email','Invia link di conferma','Non specificato','Profilo aggiornato.','Se l’indirizzo è disponibile, conferma i link inviati a entrambi gli indirizzi.','Il nome utente non è disponibile oppure il profilo non è stato salvato.','Inserisci di nuovo la password attuale.','Contatta un amministratore per cambiare l’email di un account operatore.'],
 de:['Sicherheit','Bearbeiten','Land','Stadt','Speichern','E-Mail ändern','Neue E-Mail','Bestätigungslinks senden','Keine Angabe','Profil aktualisiert.','Wenn die Adresse verfügbar ist, bestätige die Links an beide Adressen.','Der Benutzername ist nicht verfügbar oder das Profil konnte nicht gespeichert werden.','Gib dein aktuelles Passwort erneut ein.','Wende dich für die E-Mail-Änderung eines Betreiberkontos an einen Administrator.'],
 es:['Seguridad','Editar','País','Ciudad','Guardar','Cambiar correo','Nuevo correo','Enviar enlaces de confirmación','Sin especificar','Perfil actualizado.','Si la dirección está disponible, confirma los enlaces enviados a ambas direcciones.','El nombre de usuario no está disponible o el perfil no se pudo guardar.','Vuelve a introducir tu contraseña actual.','Contacta con un administrador para cambiar el correo de una cuenta de operador.'],
 fr:['Sécurité','Modifier','Pays','Ville','Enregistrer','Modifier l’e-mail','Nouvel e-mail','Envoyer les liens de confirmation','Non précisé','Profil mis à jour.','Si l’adresse est disponible, confirmez les liens envoyés aux deux adresses.','Le nom d’utilisateur est indisponible ou le profil n’a pas pu être enregistré.','Saisissez à nouveau votre mot de passe actuel.','Contactez un administrateur pour modifier l’e-mail d’un compte opérateur.']
};
const editForm=document.getElementById('edit-profile-form'),countrySelect=editForm.elements.nationality;
const countryControl=document.getElementById('profile-nationality-control');
const countryTrigger=document.getElementById('profile-nationality-trigger');
const countryMenu=document.getElementById('profile-nationality-menu');
const pencils=[...document.querySelectorAll('[data-profile-edit]')];
const saveProfile=document.getElementById('save-profile-button'),cancelProfile=document.getElementById('cancel-profile-button');
const cancelLabels={en:'Cancel',it:'Annulla',de:'Abbrechen',es:'Cancelar',fr:'Annuler'};
let activePencil;
function closeEditor(restoreFocus){
 if(!activePencil)return;
 const pencil=activePencil;
 activePencil=null;
 pencil.setAttribute('aria-expanded','false');
 if(!countryMenu.hidden)countryTrigger.click();
 editForm.hidden=true;
 if(restoreFocus)pencil.focus();
}
pencils.forEach(pencil=>pencil.addEventListener('click',()=>{
 if(saveProfile.disabled)return;
 if(activePencil===pencil){closeEditor(true);return;}
 closeEditor(false);
 populateProfileForm();
 activePencil=pencil;
 const name=pencil.dataset.profileEdit;
 for(const field of ['username','city']){
  editForm.elements[field].hidden=field!==name;
  editForm.elements[field].disabled=field!==name;
 }
 countryControl.hidden=name!=='nationality';
 countrySelect.disabled=countryControl.hidden;
 ui.refreshMenus();
 pencil.closest('td').append(editForm);
 pencil.setAttribute('aria-expanded','true');
 editForm.hidden=false;
 (name==='nationality'?countryTrigger:editForm.elements[name]).focus();
}));
cancelProfile.addEventListener('click',()=>{if(!saveProfile.disabled)closeEditor(true)});
editForm.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!event.defaultPrevented&&!saveProfile.disabled){event.preventDefault();closeEditor(true);}
});
let codes=[],profile,settings=settingsLabels[ui.language];
function renderCountries(locale){
 const selected=countrySelect.value||(!codes.length?profile?.nationality:'')||'';
 const names=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames([locale],{type:'region'}):null;
 const options=codes.map(code=>[code,names?.of(code)||code]).sort((a,b)=>a[1].localeCompare(b[1],locale));
 countrySelect.replaceChildren(new Option(settings[8],''));
 for(const [code,name] of options)countrySelect.add(new Option(name,code));
 countrySelect.value=selected;
 ui.refreshMenus();
}
function populateProfileForm(){
 editForm.elements.username.value=profile?.username||'';
 editForm.elements.city.value=profile?.city||'';
 countrySelect.value=profile?.nationality||'';
 ui.refreshMenus();
}
let t=translations[ui.language];
const ids={title:0,'current-label':2,'new-label':3,'change-button':4,'logout-button':5};
const passwordLabels={
 en:['Password','Password hidden'],it:['Password','Password nascosta'],de:['Passwort','Passwort verborgen'],
 es:['Contraseña','Contraseña oculta'],fr:['Mot de passe','Mot de passe masqué']
};
function renderProfile(locale){
 const username=profile?.username;
 document.getElementById('username-value').textContent=username||settings[8];
 const nationality=profile?.nationality;
 const region=typeof nationality==='string'&&/^[A-Z]{2}$/.test(nationality)?nationality:'';
 const country=region&&typeof Intl.DisplayNames==='function'
  ?new Intl.DisplayNames([locale],{type:'region'}).of(region):region;
 document.getElementById('nationality-value').textContent=country||settings[8];
 document.getElementById('city-value').textContent=profile?.city||settings[8];
}
ui.bind(value=>{
 const next=translations[value],nextSettings=settingsLabels[value];
 ui.translateStatus(t,next);ui.translateStatus(settings,nextSettings);t=next;settings=nextSettings;
 Object.entries(ids).forEach(([id,i])=>document.getElementById(id).textContent=t[i]);
 ['username-label','profile-title'].forEach((id,i)=>document.getElementById(id).textContent=profileLabels[value][i]);
 const settingsIds={'security-tab':0,'profile-edit-label':1,'nationality-label':2,'city-label':3,'save-profile-button':4,'new-email-label':6,'change-email-button':7};
 Object.entries(settingsIds).forEach(([id,i])=>document.getElementById(id).textContent=settings[i]);
 document.getElementById('security-email-label').textContent=profileLabels[value][1];
 document.getElementById('security-password-label').textContent=passwordLabels[value][0];
 document.getElementById('security-password-hidden').textContent=passwordLabels[value][1];
 document.getElementById('change-title').setAttribute('aria-label',t[1]);
 document.getElementById('change-email-title').setAttribute('aria-label',settings[5]);
 // Career tab translations are maintained separately below.
 cancelProfile.textContent=cancelLabels[value];
 document.getElementById('email-password-label').textContent=t[2];
 if(profile)renderProfile(value);
 renderCountries(value);
 document.querySelector('#login-link a').textContent=t[9];document.title=t[0]+' — Football Architect';
});
const status=document.getElementById('status'),protectedPanel=document.getElementById('protected'),login=document.getElementById('login-link');
let csrf='';
const post=async(path,body)=>{const r=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf,'Accept-Language':ui.language},body:JSON.stringify(body)});const result=await r.json().catch(()=>null);if(!r.ok)throw {status:r.status,code:result?.error?.code};return result};
function redirectToLogin(){
 try{
  window.sessionStorage.removeItem('fa:admin:permissions:v1');
   window.sessionStorage.removeItem('fa:admin:nav-visible:v1');
  window.sessionStorage.setItem('fa:player:anonymous:v1','1');
  window.sessionStorage.setItem('fa:player:skip-login-session-probe:v1','1');
 }catch{/* storage disabled */}
 window.faLoginReturn.remember();location.replace('/account/login')
}
function unauthenticated(message){csrf='';protectedPanel.hidden=true;login.hidden=false;ui.feedback(status,message);}
async function init(){try{
 const r=await fetch('/api/player/session',{credentials:'same-origin',cache:'no-store'});if(r.status===401){redirectToLogin();return;}if(!r.ok){unauthenticated(t[8]);return;}
 const value=await r.json();if(!value?.authenticated||typeof value.csrfToken!=='string'||!value.actor||typeof value.actor.email!=='string'){redirectToLogin();return;}
 csrf=value.csrfToken;
 document.getElementById('identity').textContent=value.actor.email;
 document.getElementById('security-email-value').textContent=value.actor.email;
 profile=value.profile??{};
 renderProfile(ui.language);populateProfileForm();
 protectedPanel.setAttribute('aria-busy','false');protectedPanel.inert=false;
 void loadCareer();
}catch{unauthenticated(t[8])}}
async function execute(button,fn){if(button.disabled)return;button.disabled=true;ui.feedback(status,'');try{await fn()}catch(error){if(error?.status===401){redirectToLogin();return;}ui.feedback(status,({profile_unavailable:settings[11],invalid_credentials:settings[12],admin_transfer_required:settings[13]})[error?.code]||t[8]);}finally{button.disabled=false}}
document.getElementById('change-form').addEventListener('submit',e=>{e.preventDefault();const form=e.currentTarget;execute(form.querySelector('[type="submit"]'),async()=>{const fd=new FormData(form);await post('/api/player/account/change-password',{currentPassword:String(fd.get('currentPassword')),newPassword:String(fd.get('newPassword'))});form.reset();unauthenticated(t[7]);redirectToLogin()})});
document.getElementById('logout-button').addEventListener('click',e=>execute(e.currentTarget,async()=>{await post('/api/player/logout',{});unauthenticated(t[6]);redirectToLogin()}));
const tabs=[...document.querySelectorAll('[data-profile-view]')];
const securityToggle=document.getElementById('security-tab'),securityPanel=document.getElementById('security-panel');
function setSecurity(open){
 if(!open&&securityBusy())return;
 if(!open)securityPencils.forEach(pencil=>closeSecurityEditor(pencil,false));
 securityPanel.hidden=!open;securityToggle.setAttribute('aria-expanded',String(open));
}
securityToggle.addEventListener('click',()=>{if(!securityBusy()){if(securityPanel.hidden&&!saveProfile.disabled)closeEditor(false);setSecurity(securityPanel.hidden)}});
function selectTab(selected,writeUrl=false){
 if(selected.dataset.profileView!=='overview'){
  if(!saveProfile.disabled)closeEditor(false);
  setSecurity(false);
 }
 for(const tab of tabs){
  const active=tab===selected;
  tab.classList.toggle('is-active',active);
  tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
  document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;
 }
 if(writeUrl){const url=new URL(location.href);url.searchParams.set('view',selected.dataset.profileView);if(url.href!==location.href)history.pushState(null,'',url);}
 ui.feedback(status,'');
}
function restoreTab(){const view=new URL(location.href).searchParams.get('view');selectTab(tabs.find(tab=>tab.dataset.profileView===view)||tabs[0]);}
tabs.forEach((tab,i)=>{
 tab.addEventListener('click',()=>selectTab(tab,true));
 tab.addEventListener('keydown',event=>{
  const next={ArrowLeft:tabs[(i+tabs.length-1)%tabs.length],ArrowRight:tabs[(i+1)%tabs.length],Home:tabs[0],End:tabs[tabs.length-1]}[event.key];
  if(!next)return;
  event.preventDefault();selectTab(next,true);next.focus();
 });
});
window.addEventListener('popstate',restoreTab);
document.querySelectorAll('[data-profile-open]').forEach(button=>button.addEventListener('click',()=>{
 const tab=tabs.find(tab=>tab.dataset.profileView===button.dataset.profileOpen);selectTab(tab,true);tab.focus();
}));
fetch('/data/country-codes.json',{cache:'force-cache'}).then(response=>response.ok?response.json():null).then(value=>{
 if(!Array.isArray(value)||!value.every(code=>typeof code==='string'&&/^[A-Z]{2}$/.test(code)))return;
 codes=value;renderCountries(ui.language);
 countrySelect.value=profile?.nationality||'';
 document.querySelector('[data-profile-edit="nationality"]').disabled=false;
}).catch(()=>{/* Preserve the saved country if the list is unavailable. */});
editForm.addEventListener('submit',event=>{
 event.preventDefault();
 if(!activePencil)return;
 execute(saveProfile,async()=>{
  const name=activePencil.dataset.profileEdit;
  const result=await post('/api/player/account/profile',{[name]:editForm.elements[name].value});
  profile=result.profile;renderProfile(ui.language);populateProfileForm();
  closeEditor(!document.getElementById('profile-panel').hidden);ui.feedback(status,settings[9],'success');
 });
});
const securityPencils=[...document.querySelectorAll('#security-panel .app-profile-pencil')];
const securityForm=pencil=>document.getElementById(pencil.getAttribute('aria-controls'));
const securityBusy=()=>securityPencils.some(pencil=>securityForm(pencil).querySelector('[type="submit"]').disabled);
function closeSecurityEditor(pencil,restoreFocus){
 const form=securityForm(pencil);
 if(form.hidden)return;
 form.reset();form.hidden=true;
 pencil.setAttribute('aria-expanded','false');
 if(restoreFocus)pencil.focus();
}
securityPencils.forEach(pencil=>{
 const form=securityForm(pencil);
 pencil.addEventListener('click',()=>{
  if(securityBusy())return;
  if(!form.hidden){closeSecurityEditor(pencil,true);return;}
  securityPencils.forEach(button=>closeSecurityEditor(button,false));
  ui.feedback(status,'');
  form.hidden=false;pencil.setAttribute('aria-expanded','true');
  form.querySelector('input').focus();
 });
 form.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!form.querySelector('[type="submit"]').disabled){
   event.preventDefault();closeSecurityEditor(pencil,true);
  }
 });
});
const emailForm=document.getElementById('change-email-form');
emailForm.addEventListener('submit',event=>{
 event.preventDefault();
 execute(emailForm.querySelector('[type="submit"]'),async()=>{
  await post('/api/player/account/change-email',Object.fromEntries(new FormData(emailForm)));
  closeSecurityEditor(document.getElementById('change-email-title'),!document.getElementById('security-panel').hidden);
  ui.feedback(status,settings[10],'success');
 });
});

const careerKeys=['overview','jobs','players','history','summary','president','coach','represented','security','player','position','age','club','salary','expires','status','role','start','end','all','allClubs','allStatuses','search','unavailable','jobsUnavailable','empty','historyEmpty','free_agent','under_contract','signed_pending','agent','ongoing','season','day','loading'];
const careerLocales={
 en:['Overview','Jobs','Players','History','Career overview','President','Coach','Represented players','Account security','Player','Pos','Age','Club','Salary / season','Expires','Status','Role','Start','End','All','All clubs','All statuses','Search players','Information unavailable','Job information is not available yet.','No represented players.','No recorded mandates.','Free agent','Under contract','Signed, not yet effective','Agent','Ongoing','Season','Day','Loading…'],
 it:['Panoramica','Incarichi','Giocatori','Storico','Carriera','Presidente','Allenatore','Giocatori rappresentati','Sicurezza account','Giocatore','Pos','Età','Club','Stipendio / stagione','Scadenza','Stato','Ruolo','Inizio','Fine','Tutti','Tutti i club','Tutti gli stati','Cerca giocatori','Informazioni non disponibili','Le informazioni sugli incarichi non sono ancora disponibili.','Nessun giocatore rappresentato.','Nessun mandato registrato.','Svincolato','Sotto contratto','Firmato, non ancora effettivo','Agente','In corso','Stagione','Giorno','Caricamento…'],
 de:['Übersicht','Aufgaben','Spieler','Verlauf','Karriereübersicht','Präsident','Trainer','Vertretene Spieler','Kontosicherheit','Spieler','Pos','Alter','Verein','Gehalt / Saison','Ablauf','Status','Rolle','Beginn','Ende','Alle','Alle Vereine','Alle Status','Spieler suchen','Informationen nicht verfügbar','Aufgabeninformationen noch nicht verfügbar.','Keine vertretenen Spieler.','Keine Mandate erfasst.','Vereinslos','Unter Vertrag','Unterzeichnet, noch nicht wirksam','Agent','Laufend','Saison','Tag','Laden…'],
 es:['Resumen','Cargos','Jugadores','Historial','Resumen de carrera','Presidente','Entrenador','Jugadores representados','Seguridad de la cuenta','Jugador','Pos','Edad','Club','Salario / temporada','Vencimiento','Estado','Rol','Inicio','Fin','Todos','Todos los clubes','Todos los estados','Buscar jugadores','Información no disponible','Los cargos aún no están disponibles.','No hay jugadores representados.','No hay mandatos registrados.','Agente libre','Con contrato','Firmado, aún no vigente','Agente','En curso','Temporada','Día','Cargando…'],
 fr:['Aperçu','Postes','Joueurs','Historique','Aperçu de carrière','Président','Entraîneur','Joueurs représentés','Sécurité du compte','Joueur','Pos','Âge','Club','Salaire / saison','Expiration','Statut','Rôle','Début','Fin','Tous','Tous les clubs','Tous les statuts','Rechercher des joueurs','Informations indisponibles','Les informations sur les postes ne sont pas encore disponibles.','Aucun joueur représenté.','Aucun mandat enregistré.','Joueur libre','Sous contrat','Signé, pas encore effectif','Agent','En cours','Saison','Jour','Chargement…']
};
const noMatches={en:'No players match the filters.',it:'Nessun giocatore corrisponde ai filtri.',de:'Keine Spieler entsprechen den Filtern.',es:'Ningún jugador coincide con los filtros.',fr:'Aucun joueur ne correspond aux filtres.'};
const el=id=>document.getElementById(id);
let career=null,careerState='loading',careerRequest=0,sortKey='player',sortDirection=1,clubNames=new Map(),publishedCrests=new Set(),failedPortraits=new Set(),failedCrests=new Set();
const tr=key=>careerLocales[ui.language][careerKeys.indexOf(key)]||key;
const number=value=>new Intl.NumberFormat(ui.language).format(value);
const clubName=key=>clubNames.get(key)||key;
const currentPlayers=()=>career?.players.items||[];
const search=el('career-search'),clubFilter=el('career-club'),statusFilter=el('career-status'),historyFilter=el('career-history-filter');
function setOptions(select,options){
 const previous=select.value;
 select.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
 if(options.some(([value])=>value===previous))select.value=previous;
}
function appendCell(row,value,href){
 const cell=row.insertCell();
 if(href){const link=document.createElement('a');link.href=href;link.textContent=value;cell.append(link)}
 else cell.textContent=value;
}
function playerHref(id,view){return '/players/'+id+(view?'?view='+view:'')}
function clubHref(key){return '/clubs/'+key.toLowerCase().replace('-','/')+'/overview'}
// Approved portrait metadata is server-owned; never infer approval from an ID or file existence.
function portrait(p){
 const slot=document.createElement('span');slot.className='fa-dev-stats-player-portrait profile-career-portrait';slot.dataset.portraitState='missing';slot.setAttribute('aria-hidden','true');
 if(p.portraitApproved!==true||!Number.isSafeInteger(p.playerId)||p.playerId<1||failedPortraits.has(p.playerId))return slot;
 const image=document.createElement('img');image.alt='';image.loading='lazy';image.decoding='async';slot.dataset.portraitState='loading';
 image.addEventListener('load',()=>{slot.dataset.portraitState='ready'},{once:true});
 image.addEventListener('error',()=>{failedPortraits.add(p.playerId);slot.dataset.portraitState='missing';image.remove()},{once:true});
 slot.append(image);image.src='/assets/players/portraits/'+p.playerId+'.webp';return slot;
}
function crest(key){
 const slot=document.createElement('span');slot.className='app-players-club-mark';slot.setAttribute('aria-hidden','true');
 if(!publishedCrests.has(key)||failedCrests.has(key))return slot;
 const image=document.createElement('img');image.className='app-players-club-crest';image.alt='';image.width=24;image.height=24;image.loading='lazy';image.decoding='async';
 image.addEventListener('error',()=>{failedCrests.add(key);image.remove()},{once:true});
 slot.append(image);image.src='/assets/clubs/'+key.replace('-','/')+'/crest.svg';return slot;
}
function identityCell(row,label,href,mark){
 const cell=row.insertCell(),wrapper=document.createElement('span'),link=document.createElement('a');
 wrapper.className='profile-career-identity';link.href=href;link.textContent=label;link.title=label;wrapper.append(mark,link);cell.append(wrapper);
}
function renderPlayers(){
 const rows=currentPlayers(),body=el('career-player-rows');
 if(careerState==='loading')return;
 body.replaceChildren();
 const query=search.value.trim().toLocaleLowerCase(ui.language);
 const filtered=rows.filter(p=>(!query||p.displayName.toLocaleLowerCase(ui.language).includes(query))&&(!clubFilter.value||(p.contract?.clubKey||'free_agent')===clubFilter.value)&&(!statusFilter.value||p.status===statusFilter.value));
 const key=p=>({player:p.displayName,position:p.position,age:p.age,club:p.contract?clubName(p.contract.clubKey):tr('free_agent'),salary:p.contract?.salaryPerSeasonArc??null,expires:p.contract?.expiresSeason??null,status:tr(p.status)})[sortKey];
 filtered.sort((a,b)=>{const x=key(a),y=key(b);if(x===null||y===null)return x===y?a.playerId-b.playerId:x===null?1:-1;return sortDirection*(typeof x==='number'?x-y:String(x).localeCompare(String(y),ui.language))||a.playerId-b.playerId});
 for(const p of filtered){
  const row=body.insertRow(),c=p.contract;
  identityCell(row,p.displayName,playerHref(p.playerId),portrait(p));appendCell(row,p.position);appendCell(row,number(p.age));
  if(c)identityCell(row,clubName(c.clubKey),clubHref(c.clubKey),crest(c.clubKey));else appendCell(row,tr('free_agent'));
  appendCell(row,c?(window.faMarketValue?.formatCompactArc(c.salaryPerSeasonArc,ui.language)||'—'):'—',c?playerHref(p.playerId,'contract'):null);
  appendCell(row,c?tr('season')+' '+number(c.expiresSeason):'—',c?playerHref(p.playerId,'contract'):null);appendCell(row,tr(p.status));
 }
 el('career-player-count').textContent=careerState==='available'?(filtered.length===rows.length?number(rows.length):number(filtered.length)+' / '+number(rows.length)):'—';
 el('career-players-message').textContent=careerState!=='available'?tr('unavailable'):filtered.length?'':rows.length?noMatches[ui.language]:tr('empty');
 document.querySelectorAll('[data-career-sort]').forEach(button=>{const selected=button.dataset.careerSort===sortKey;button.closest('th').setAttribute('aria-sort',selected?(sortDirection===1?'ascending':'descending'):'none');});
}
function coordinate(tick,end=false){
 if(tick===null)return tr('ongoing');
 const day=end&&tick>0?tick-1:tick;
 return tr('season')+' '+number(Math.floor(day/56)+1)+' · '+tr('day')+' '+number(day%56+1);
}
function renderHistory(){
 if(careerState==='loading')return;
 const body=el('career-history-rows');body.replaceChildren();
 const filter=historyFilter.value;
 const mandates=careerState==='available'&&filter!=='jobs'?career.history.mandates:[];
 for(const m of mandates){const row=body.insertRow();appendCell(row,tr('agent'));identityCell(row,m.displayName,playerHref(m.playerId),portrait(m));appendCell(row,coordinate(m.startTick));appendCell(row,coordinate(m.endTick,true));}
 el('career-history-message').textContent=careerState!=='available'?tr('unavailable'):filter==='players'?(mandates.length?'':tr('historyEmpty')):tr('jobsUnavailable');
}
function renderCareer(){
 for(const tab of tabs)tab.textContent=tr(tab.dataset.profileView);
 securityToggle.textContent=tr('security');
 document.querySelectorAll('[data-career-label]').forEach(node=>node.textContent=tr(node.dataset.careerLabel));
 search.placeholder=tr('search');search.setAttribute('aria-label',tr('search'));
 clubFilter.setAttribute('aria-label',tr('club'));statusFilter.setAttribute('aria-label',tr('status'));historyFilter.setAttribute('aria-label',tr('history'));
 const clubs=[...new Set(currentPlayers().map(p=>p.contract?.clubKey||'free_agent'))].sort();
 setOptions(clubFilter,[['',tr('allClubs')],...clubs.map(key=>[key,key==='free_agent'?tr(key):clubName(key)])]);
 setOptions(statusFilter,[['',tr('allStatuses')],...['under_contract','signed_pending','free_agent'].map(key=>[key,tr(key)])]);
 setOptions(historyFilter,[['all',tr('all')],['jobs',tr('jobs')],['players',tr('players')]]);
 if(careerState==='loading')return;
 for(const id of ['career-president','career-coach','job-president','job-coach'])el(id).textContent=tr('unavailable');
 el('jobs-message').textContent=tr('jobsUnavailable');
 el('career-count').textContent=careerState==='available'?number(career.players.count):tr('unavailable');
 for(const node of [search,clubFilter,statusFilter,historyFilter,...document.querySelectorAll('[data-career-sort]')])node.disabled=careerState!=='available';
 document.querySelectorAll('[data-profile-open]').forEach(button=>button.disabled=false);
 renderPlayers();renderHistory();
}
search.addEventListener('input',renderPlayers);clubFilter.addEventListener('change',renderPlayers);statusFilter.addEventListener('change',renderPlayers);historyFilter.addEventListener('change',renderHistory);
document.querySelectorAll('[data-career-sort]').forEach(button=>button.addEventListener('click',()=>{const key=button.dataset.careerSort;if(sortKey===key)sortDirection*=-1;else{sortKey=key;sortDirection=1}renderPlayers()}));
async function loadCareer(){
 const ticket=++careerRequest;
 try{
  const response=await fetch('/api/player/account/career',{credentials:'same-origin',cache:'no-store'});
  if(ticket!==careerRequest)return;
  if(response.status===401){redirectToLogin();return;}
  if(!response.ok)throw Error('career unavailable');
  const value=await response.json();
  if(ticket!==careerRequest)return;
  if(value?.arcDenomination!=='arc-denomination-v2'||value?.players?.status!=='available'||!Array.isArray(value.players.items)||value.players.count!==value.players.items.length||!Array.isArray(value.history?.mandates))throw Error('invalid career');
  // Resolve canonical club identities before committing the first populated rows.
  if(value.players.items.some(p=>p.contract)){
  try{
   const {publicClubIdentityCatalog}=await import('/assets/match-public-context.mjs');
   const catalog=publicClubIdentityCatalog();
   if(ticket!==careerRequest)return;
   if(!Array.isArray(catalog.clubs)||catalog.clubs.length!==320)throw Error('invalid club catalog');
   clubNames=new Map(catalog.clubs.map(c=>[c.countryId+'-'+c.clubId,c.primaryName]));
   publishedCrests=new Set([...clubNames.keys()].filter(key=>Object.hasOwn(catalog.clubCrests,key)&&catalog.clubCrests[key]==='assets/clubs/'+key.replace('-','/')+'/crest.svg'));
  }catch{/* canonical club key and neutral crest remain the fallback */}
  }
  if(ticket!==careerRequest)return;
  career=value;careerState='available';
 }catch{if(ticket!==careerRequest)return;career=null;careerState='unavailable';}
 renderCareer();
}
ui.bind(renderCareer);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});

init();
})();
