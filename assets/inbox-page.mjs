// #588 private Inbox page. No gameplay mutations and no persistent private cache.
const words={
 en:{coachReplaced:"Coach replaced",coachReplacedBody:"The Coach contract at {club} has ended following a replacement.",coachAppointmentAccepted:"Coach appointment accepted",coachAppointmentAcceptedBody:"The Coach appointment at {club} has been accepted.",coachResigned:"Coach resigned",coachResignedBody:"The Coach at {club} has resigned.",coachDismissed:"Coach dismissed",coachDismissedBody:"The Coach at {club} has been dismissed.",coachInvite:"Coach invitation",coachInviteBody:"You have received a Coach invitation for {club}.",coachDeclined:"Coach invitation declined",coachDeclinedBody:"The Coach invitation for {club} was declined.",offerSeasons:"Seasons",offerSalary:"Salary per season",offerRenew:"Automatic renewal",yes:"Yes",no:"No",offerExpires:"Expires",offerStatus:"Status",decline:"Decline",offerPending:"Pending",offerAccepted:"Accepted",offerDeclined:"Declined",offerCancelled:"Cancelled",offerExpired:"Expired",offerStale:"No longer valid",offerUnavailable:"Unavailable",coachInactive:"Coach inactive",coachInactiveBody:"The Coach for {club} is inactive.",coachReactivated:"Coach active again",coachReactivatedBody:"The Coach for {club} has returned to activity.",coachOptOut:"Automatic renewal disabled",coachOptOutBody:"Automatic renewal for the Coach contract at {club} has been disabled.",coachRenewed:"Coach contract renewed",coachRenewedBody:"The Coach contract at {club} has been extended by one season.",coachContractExpired:"Coach contract expired",coachContractExpiredBody:"The Coach contract at {club} has expired.",coachCategory:"Coach contract",coachCancelled:"Coach invitation cancelled",coachCancelledBody:"The Coach invitation for {club} was cancelled.",coachExpired:"Coach invitation expired",coachExpiredBody:"The Coach invitation for {club} has expired.",title:'Inbox',filter:'Filter messages',all:'All',unread:'Unread',refresh:'Refresh',messages:'Messages',message:'Message',retry:"Try again",back:'Back to messages',signIn:'Sign in',empty:'No messages.',emptyUnread:'No unread messages.',select:'Select a message.',schema:"Inbox is not available in this environment yet.",api:"The Inbox service is not available in this version. Try again after updating.",error:'Unable to load Inbox. Try again.',missing:'Message not available.',auth:'Sign in to view your Inbox.',system:'System',category:'Club licence',assigned:'Club licence assigned',revoked:'Club licence removed',assignedBody:'The club licence for {club} was assigned to your account.',revokedBody:'The club licence for {club} is no longer assigned to your account.',markUnread:'Mark as unread',markRead:'Mark as read',read:'Read',unreadState:'Unread'},
 de:{coachReplaced:"Trainer ersetzt",coachReplacedBody:"Der Trainervertrag bei {club} wurde wegen eines Trainerwechsels beendet.",coachAppointmentAccepted:"Trainervertrag angenommen",coachAppointmentAcceptedBody:"Der Trainervertrag bei {club} wurde angenommen.",coachResigned:"Trainer zurückgetreten",coachResignedBody:"Der Trainer von {club} ist zurückgetreten.",coachDismissed:"Trainer entlassen",coachDismissedBody:"Der Trainer von {club} wurde entlassen.",coachInvite:"Trainereinladung",coachInviteBody:"Du hast eine Trainereinladung für {club} erhalten.",coachDeclined:"Trainereinladung abgelehnt",coachDeclinedBody:"Die Trainereinladung für {club} wurde abgelehnt.",offerSeasons:"Saisons",offerSalary:"Gehalt pro Saison",offerRenew:"Automatische Verlängerung",yes:"Ja",no:"Nein",offerExpires:"Ablauf",offerStatus:"Status",decline:"Ablehnen",offerPending:"Ausstehend",offerAccepted:"Angenommen",offerDeclined:"Abgelehnt",offerCancelled:"Zurückgezogen",offerExpired:"Abgelaufen",offerStale:"Nicht mehr gültig",offerUnavailable:"Nicht verfügbar",coachInactive:"Trainer inaktiv",coachInactiveBody:"Der Trainer von {club} ist inaktiv.",coachReactivated:"Trainer wieder aktiv",coachReactivatedBody:"Der Trainer von {club} ist wieder aktiv.",coachOptOut:"Automatische Verlängerung deaktiviert",coachOptOutBody:"Die automatische Verlängerung des Trainervertrags bei {club} wurde deaktiviert.",coachRenewed:"Trainervertrag verlängert",coachRenewedBody:"Der Trainervertrag bei {club} wurde um eine Saison verlängert.",coachContractExpired:"Trainervertrag abgelaufen",coachContractExpiredBody:"Der Trainervertrag bei {club} ist abgelaufen.",coachCategory:"Trainervertrag",coachCancelled:"Trainereinladung zurückgezogen",coachCancelledBody:"Die Trainereinladung für {club} wurde zurückgezogen.",coachExpired:"Trainereinladung abgelaufen",coachExpiredBody:"Die Trainereinladung für {club} ist abgelaufen.",title:'Posteingang',filter:'Nachrichten filtern',all:'Alle',unread:'Ungelesen',refresh:'Aktualisieren',messages:'Nachrichten',message:'Nachricht',retry:"Erneut versuchen",back:'Zurück zu Nachrichten',signIn:'Anmelden',empty:'Keine Nachrichten.',emptyUnread:'Keine ungelesenen Nachrichten.',select:'Nachricht auswählen.',schema:"Der Posteingang ist in dieser Umgebung noch nicht verfügbar.",api:"Der Posteingangsdienst ist in dieser Version nicht verfügbar.",error:'Posteingang konnte nicht geladen werden. Erneut versuchen.',missing:'Nachricht nicht verfügbar.',auth:'Melde dich an, um deinen Posteingang zu sehen.',system:'System',category:'Vereinslizenz',assigned:'Vereinslizenz zugewiesen',revoked:'Vereinslizenz entzogen',assignedBody:'Die Vereinslizenz für {club} wurde deinem Konto zugewiesen.',revokedBody:'Die Vereinslizenz für {club} ist deinem Konto nicht mehr zugewiesen.',markUnread:'Als ungelesen markieren',markRead:'Als gelesen markieren',read:'Gelesen',unreadState:'Ungelesen'},
 es:{coachReplaced:"Entrenador sustituido",coachReplacedBody:"El contrato de entrenador de {club} ha terminado por una sustitución.",coachAppointmentAccepted:"Nombramiento aceptado",coachAppointmentAcceptedBody:"Se ha aceptado el nombramiento de entrenador de {club}.",coachResigned:"Entrenador dimitido",coachResignedBody:"El entrenador de {club} ha dimitido.",coachDismissed:"Entrenador destituido",coachDismissedBody:"El entrenador de {club} ha sido destituido.",coachInvite:"Invitación de entrenador",coachInviteBody:"Has recibido una invitación de entrenador para {club}.",coachDeclined:"Invitación rechazada",coachDeclinedBody:"La invitación de entrenador para {club} fue rechazada.",offerSeasons:"Temporadas",offerSalary:"Salario por temporada",offerRenew:"Renovación automática",yes:"Sí",no:"No",offerExpires:"Caducidad",offerStatus:"Estado",decline:"Rechazar",offerPending:"Pendiente",offerAccepted:"Aceptada",offerDeclined:"Rechazada",offerCancelled:"Cancelada",offerExpired:"Caducada",offerStale:"Ya no válida",offerUnavailable:"No disponible",coachInactive:"Entrenador inactivo",coachInactiveBody:"El entrenador de {club} está inactivo.",coachReactivated:"Entrenador activo de nuevo",coachReactivatedBody:"El entrenador de {club} ha vuelto a estar activo.",coachOptOut:"Renovación automática desactivada",coachOptOutBody:"Se ha desactivado la renovación automática del contrato de entrenador de {club}.",coachRenewed:"Contrato de entrenador renovado",coachRenewedBody:"El contrato de entrenador de {club} se ha prorrogado una temporada.",coachContractExpired:"Contrato de entrenador vencido",coachContractExpiredBody:"El contrato de entrenador de {club} ha vencido.",coachCategory:"Contrato de entrenador",coachCancelled:"Invitación de entrenador cancelada",coachCancelledBody:"La invitación de entrenador para {club} se canceló.",coachExpired:"Invitación de entrenador caducada",coachExpiredBody:"La invitación de entrenador para {club} ha caducado.",title:'Bandeja de entrada',filter:'Filtrar mensajes',all:'Todos',unread:'No leídos',refresh:'Actualizar',messages:'Mensajes',message:'Mensaje',retry:"Reintentar",back:'Volver a mensajes',signIn:'Iniciar sesión',empty:'No hay mensajes.',emptyUnread:'No hay mensajes sin leer.',select:'Selecciona un mensaje.',schema:"La bandeja de entrada aún no está disponible en este entorno.",api:"El servicio de mensajes no está disponible en esta versión.",error:'No se pudo cargar la bandeja. Inténtalo de nuevo.',missing:'Mensaje no disponible.',auth:'Inicia sesión para ver tu bandeja de entrada.',system:'Sistema',category:'Licencia de club',assigned:'Licencia de club asignada',revoked:'Licencia de club retirada',assignedBody:'La licencia del club {club} se ha asignado a tu cuenta.',revokedBody:'La licencia del club {club} ya no está asignada a tu cuenta.',markUnread:'Marcar como no leído',markRead:'Marcar como leído',read:'Leído',unreadState:'No leído'},
 fr:{coachReplaced:"Entraîneur remplacé",coachReplacedBody:"Le contrat de l’entraîneur de {club} a pris fin à la suite d’un remplacement.",coachAppointmentAccepted:"Nomination acceptée",coachAppointmentAcceptedBody:"La nomination de l’entraîneur de {club} a été acceptée.",coachResigned:"Entraîneur démissionnaire",coachResignedBody:"L’entraîneur de {club} a démissionné.",coachDismissed:"Entraîneur licencié",coachDismissedBody:"L’entraîneur de {club} a été licencié.",coachInvite:"Invitation d’entraîneur",coachInviteBody:"Tu as reçu une invitation d’entraîneur pour {club}.",coachDeclined:"Invitation refusée",coachDeclinedBody:"L’invitation d’entraîneur pour {club} a été refusée.",offerSeasons:"Saisons",offerSalary:"Salaire par saison",offerRenew:"Renouvellement automatique",yes:"Oui",no:"Non",offerExpires:"Expiration",offerStatus:"Statut",decline:"Refuser",offerPending:"En attente",offerAccepted:"Acceptée",offerDeclined:"Refusée",offerCancelled:"Annulée",offerExpired:"Expirée",offerStale:"N’est plus valide",offerUnavailable:"Indisponible",coachInactive:"Entraîneur inactif",coachInactiveBody:"L’entraîneur de {club} est inactif.",coachReactivated:"Entraîneur de nouveau actif",coachReactivatedBody:"L’entraîneur de {club} est de nouveau actif.",coachOptOut:"Renouvellement automatique désactivé",coachOptOutBody:"Le renouvellement automatique du contrat d’entraîneur de {club} a été désactivé.",coachRenewed:"Contrat d’entraîneur renouvelé",coachRenewedBody:"Le contrat d’entraîneur de {club} a été prolongé d’une saison.",coachContractExpired:"Contrat d’entraîneur expiré",coachContractExpiredBody:"Le contrat d’entraîneur de {club} a expiré.",coachCategory:"Contrat d’entraîneur",coachCancelled:"Invitation d’entraîneur annulée",coachCancelledBody:"L’invitation d’entraîneur pour {club} a été annulée.",coachExpired:"Invitation d’entraîneur expirée",coachExpiredBody:"L’invitation d’entraîneur pour {club} a expiré.",title:'Boîte de réception',filter:'Filtrer les messages',all:'Tous',unread:'Non lus',refresh:'Actualiser',messages:'Messages',message:'Message',retry:"Réessayer",back:'Retour aux messages',signIn:'Connexion',empty:'Aucun message.',emptyUnread:'Aucun message non lu.',select:'Sélectionnez un message.',schema:"La boîte de réception n’est pas encore disponible dans cet environnement.",api:"Le service de messagerie n’est pas disponible dans cette version.",error:'Impossible de charger la boîte de réception. Réessayez.',missing:'Message indisponible.',auth:'Connectez-vous pour consulter votre boîte de réception.',system:'Système',category:'Licence de club',assigned:'Licence de club attribuée',revoked:'Licence de club retirée',assignedBody:'La licence du club {club} a été attribuée à votre compte.',revokedBody:'La licence du club {club} n’est plus attribuée à votre compte.',markUnread:'Marquer comme non lu',markRead:'Marquer comme lu',read:'Lu',unreadState:'Non lu'},
 it:{coachReplaced:"Allenatore sostituito",coachReplacedBody:"Il contratto dell’allenatore di {club} è terminato a seguito di una sostituzione.",coachAppointmentAccepted:"Nomina allenatore accettata",coachAppointmentAcceptedBody:"La nomina dell’allenatore di {club} è stata accettata.",coachResigned:"Allenatore dimesso",coachResignedBody:"L’allenatore di {club} si è dimesso.",coachDismissed:"Allenatore esonerato",coachDismissedBody:"L’allenatore di {club} è stato esonerato.",coachInvite:"Invito allenatore",coachInviteBody:"Hai ricevuto un invito da allenatore per {club}.",coachDeclined:"Invito allenatore rifiutato",coachDeclinedBody:"L’invito da allenatore per {club} è stato rifiutato.",offerSeasons:"Stagioni",offerSalary:"Compenso per stagione",offerRenew:"Rinnovo automatico",yes:"Sì",no:"No",offerExpires:"Scadenza",offerStatus:"Stato",decline:"Rifiuta",offerPending:"In attesa",offerAccepted:"Accettato",offerDeclined:"Rifiutato",offerCancelled:"Annullato",offerExpired:"Scaduto",offerStale:"Non più valido",offerUnavailable:"Non disponibile",coachInactive:"Allenatore inattivo",coachInactiveBody:"L’allenatore di {club} è inattivo.",coachReactivated:"Allenatore nuovamente attivo",coachReactivatedBody:"L’allenatore di {club} è tornato attivo.",coachOptOut:"Rinnovo automatico disattivato",coachOptOutBody:"Il rinnovo automatico del contratto dell’allenatore di {club} è stato disattivato.",coachRenewed:"Contratto allenatore rinnovato",coachRenewedBody:"Il contratto dell’allenatore di {club} è stato prolungato di una stagione.",coachContractExpired:"Contratto allenatore scaduto",coachContractExpiredBody:"Il contratto dell’allenatore di {club} è scaduto.",coachCategory:"Contratto allenatore",coachCancelled:"Invito allenatore annullato",coachCancelledBody:"L’invito da allenatore per {club} è stato annullato.",coachExpired:"Invito allenatore scaduto",coachExpiredBody:"L’invito da allenatore per {club} è scaduto.",title:'Posta in arrivo',filter:'Filtra messaggi',all:'Tutti',unread:'Non letti',refresh:'Aggiorna',messages:'Messaggi',message:'Messaggio',retry:"Riprova",back:'Torna ai messaggi',signIn:'Accedi',empty:'Nessun messaggio.',emptyUnread:'Nessun messaggio non letto.',select:'Seleziona un messaggio.',schema:"La posta in arrivo non è ancora disponibile in questo ambiente.",api:"Il servizio Inbox non è disponibile in questa versione.",error:'Impossibile caricare la posta in arrivo. Riprova.',missing:'Messaggio non disponibile.',auth:'Accedi per consultare la posta in arrivo.',system:'Sistema',category:'Licenza club',assigned:'Licenza club assegnata',revoked:'Licenza club rimossa',assignedBody:'La licenza del club {club} è stata assegnata al tuo account.',revokedBody:'La licenza del club {club} non è più assegnata al tuo account.',markUnread:'Segna come non letto',markRead:'Segna come letto',read:'Letto',unreadState:'Non letto'}
};
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function selectedMessage(url){const id=url.searchParams.get('message');return id&&idPattern.test(id)?id:null}
export function messageHref(url,id){const target=new URL(url);if(id)target.searchParams.set('message',id);else target.searchParams.delete('message');return target.pathname+target.search+target.hash}
export function messageText(message,lang){
 const t=words[lang]??words.en;
 if(message?.sender?.kind!=='system'||!(message.kind==='information'||message.kind==='request'&&message.category==='club_coach'&&message.templateKey==='coach.invited'&&idPattern.test(message.payload?.invitationId))||!['club_license','club_coach'].includes(message.category)||!idPattern.test(message.id)||typeof message.payload?.clubKey!=='string'||!/^[A-Z]{2,3}-[1-9][0-9]?$/.test(message.payload.clubKey))throw Error('Unsupported inbox message');
 const key=message.category==='club_license'?(message.templateKey==='license.assigned'?'assigned':message.templateKey==='license.revoked'?'revoked':null):(new Map([['coach.invited','coachInvite'],['coach.invitation_declined','coachDeclined'],['coach.invitation_cancelled','coachCancelled'],['coach.invitation_expired','coachExpired'],['coach.inactive','coachInactive'],['coach.reactivated','coachReactivated'],['coach.renewal_disabled','coachOptOut'],['coach.renewed','coachRenewed'],['coach.contract_expired','coachContractExpired'],['coach.resigned','coachResigned'],['coach.dismissed','coachDismissed'],['coach.appointment_accepted','coachAppointmentAccepted'],['coach.replaced','coachReplaced']]).get(message.templateKey)??null);
 if(!key||(message.templateKey==='coach.invited')!==(message.kind==='request'))throw Error('Unsupported inbox template');
 return {subject:t[key],body:t[key+'Body'].replace('{club}',message.payload.clubKey),sender:t.system,category:message.category==='club_coach'?t.coachCategory:t.category,state:message.readAt===null?t.unreadState:t.read};
}
export function inboxFailureKind(error){
 if(error?.status===401)return 'auth';
 if(error?.code==='inbox_schema_unavailable')return 'schema';
 if(error?.status===404&&error?.path==='/api/player/inbox')return 'api';
 return 'error';
}
export function inboxNotice(phase,detailState,lang){
 const w=words[lang]??words.en;
 return phase==='loading'?'':phase==='ready'?(detailState==='missing'?w.missing:''):(w[phase]??w.error);
}
// Cursor batches never replace previously loaded messages; duplicate IDs are ignored.
export function appendInboxRows(existing,incoming){
 const ids=new Set(existing.map(m=>m.id)),result=existing.slice();
 for(const message of incoming)if(!ids.has(message.id)){ids.add(message.id);result.push(message);}
 return result;
}
export function canLoadInboxMore({cursor,busy,pending,failed,visible,remaining}){
 return !!cursor&&!busy&&!pending&&!failed&&visible&&remaining<=112;
}
const mounted=new WeakMap();
export function mountInbox(root,win=window){
 if(mounted.has(root))return mounted.get(root);
 const doc=root.ownerDocument,by=id=>root.querySelector('#'+id),layout=by('inbox-layout'),list=by('inbox-list'),detail=by('inbox-detail'),filter=by('inbox-filter'),refresh=by('inbox-refresh'),read=by('inbox-read'),back=by('inbox-back'),status=by('inbox-status'),login=by('inbox-login');
 const rowsHost=by('inbox-rows'),more=by('inbox-more'),retryMore=by('inbox-retry-more'),moreSkeleton=more.querySelector('.inbox-more-skeleton');
 const listSkeleton=rowsHost.cloneNode(true),detailSkeleton=detail.cloneNode(true);
 const filterControl=by('inbox-filter-control'),filterTrigger=by('inbox-filter-trigger'),filterMenu=by('inbox-filter-menu'),filterLabel=by('inbox-filter-value');
 const dropdownAbort=new win.AbortController();
 const filterBinding=win.faBindCompetitionMenu(filterTrigger,filterMenu,[...filterMenu.querySelectorAll('[data-menu-value]')],value=>{
  if(filter.disabled||value===filter.value)return;
  filter.value=value;filter.dispatchEvent(new win.Event('change',{bubbles:true}));
 },filterControl,{fitViewport:true,boundary:layout,signal:dropdownAbort.signal});
 function syncFilter(){
  filterBinding.sync(filter.value);
  filterLabel.textContent=filter.selectedOptions[0]?.textContent??'';
  filterTrigger.disabled=filter.disabled;
  if(filter.disabled)filterBinding.close();
 }
 let offer=null;
 let session=null,rows=[],current=null,nextCursor=null,epoch=0,controller=null,moreController=null,moreError=false,consumed=new Set(),frame=0,listScroll=0,disposed=false,suspended=false,busy=false,phase='loading',detailState='select';
 const lang=()=>doc.documentElement.lang,t=()=>words[lang()]??words.en;
 const url=()=>new URL(win.location.href);
 const el=(tag,cls,value)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
 const skeleton=(node,source)=>node.replaceChildren(...Array.from(source.children,x=>x.cloneNode(true)));
 function paintMore(){
  more.hidden=phase!=='ready'||!nextCursor;
  moreSkeleton.hidden=!moreController;
  retryMore.hidden=!moreError||!!moreController;
  list.setAttribute('aria-busy',String(phase==='loading'||!!moreController));
 }
 function cancelMore(){moreController?.abort();moreController=null;if(frame){win.cancelAnimationFrame(frame);frame=0;}paintMore();}
 function resetList(){cancelMore();rows=[];nextCursor=null;moreError=false;consumed.clear();listScroll=0;list.scrollTop=0;skeleton(rowsHost,listSkeleton);paintMore();}
 function clearPrivate(){session=null;current=null;offer=null;resetList();read.hidden=true;login.hidden=true;skeleton(detail,detailSkeleton);layout.setAttribute('aria-busy','true');list.setAttribute('aria-busy','true');layout.toggleAttribute('data-detail',!!selectedMessage(url()));filter.disabled=refresh.disabled=true;back.hidden=!selectedMessage(url());syncFilter();}
 function start(){cancelMore();controller?.abort();controller=new win.AbortController();return {ticket:++epoch,signal:controller.signal}}
 const live=job=>!disposed&&!suspended&&job.ticket===epoch&&!job.signal.aborted;
 async function request(path,job,body,key){
  const res=await win.fetch(path,{credentials:'same-origin',cache:'no-store',signal:job.signal,...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session?.csrfToken??'',...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(body)})});
  if(!res.ok){const data=await res.json().catch(()=>null);throw {status:res.status,code:data?.error?.code,path:path.split('?')[0]}}
  return res.json();
 }
 function count(n){if(Number.isSafeInteger(n)&&n>=0)win.dispatchEvent(new win.CustomEvent('fa:inbox-count',{detail:{unreadCount:n}}))}
 function date(m){return new Intl.DateTimeFormat(lang()||'en',{dateStyle:'medium',timeStyle:'short'}).format(new Date(m.createdAt*1000))}
 function render(){
  const w=t();for(const n of root.querySelectorAll('[data-inbox-text]'))n.textContent=w[n.dataset.inboxText];
  for(const n of root.querySelectorAll('[data-inbox-label]'))n.setAttribute('aria-label',w[n.dataset.inboxLabel]);
  doc.title=w.title+' — Football Conductor';
  if(list.clientHeight>0)listScroll=list.scrollTop;
  const id=selectedMessage(url());layout.toggleAttribute('data-detail',!!id);back.hidden=!id;
  login.href='/account/login'+(lang()==='en'?'':'?lang='+encodeURIComponent(lang()));
  const notice=inboxNotice(phase,detailState,lang());
  status.textContent=notice;
  status.hidden=!notice;
  if(phase==='loading'){syncFilter();paintMore();return;}
  login.hidden=phase!=='auth';layout.setAttribute('aria-busy',String(busy));
  filter.disabled=!session||busy;refresh.disabled=busy;
  syncFilter();paintMore();
  if(phase!=='ready'){rowsHost.replaceChildren();detail.replaceChildren();read.hidden=true;return}
  renderRows(id);
  detail.replaceChildren();read.hidden=true;
  if(current&&id===current.id){
   const content=messageText(current,lang());const meta=el('div','inbox-meta');meta.append(el('span','',content.sender+' · '+content.category),el('time','',date(current)));
   meta.lastElementChild.dateTime=new Date(current.createdAt*1000).toISOString();
   detail.append(el('h2','',content.subject),meta,el('p','',content.body));
   if(offer&&current.payload.invitationId===offer.id){
    const state={pending:'offerPending',accepted:'offerAccepted',declined:'offerDeclined',cancelled:'offerCancelled',expired:'offerExpired',stale:'offerStale',unavailable:'offerUnavailable'};
    const terms=el('dl','inbox-offer');
    for(const [label,value] of [[w.offerSeasons,String(offer.initialSeasons)],[w.offerSalary,new Intl.NumberFormat(lang()||'en').format(offer.annualSalaryBase)+' $CC'],[w.offerRenew,offer.autoRenew?w.yes:w.no],[w.offerExpires,date({createdAt:offer.expiresAt})],[w.offerStatus,w[state[offer.status]]??w.offerUnavailable]])terms.append(el('dt','',label),el('dd','',value));
    detail.append(terms);
    if(offer.actions?.includes('decline')&&offer.status==='pending'){const decline=el('button','',w.decline);decline.type='button';decline.disabled=busy;decline.dataset.coachDecline='true';detail.append(decline);}
   }
   read.hidden=false;read.disabled=busy;read.textContent=current.readAt===null?w.markRead:w.markUnread;
  }else if(detailState==='loading')skeleton(detail,detailSkeleton);
  else detail.append(el('p','inbox-empty',detailState==='missing'?w.missing:w.select));
  if(!busy)scheduleMore();
 }
 function rowNode(m,id){
   const content=messageText(m,lang()),a=el('a','inbox-entry');a.href=messageHref(url(),m.id);a.dataset.unread=String(m.readAt===null);a.dataset.messageId=m.id;
   if(id===m.id)a.setAttribute('aria-current','true');
   a.setAttribute('aria-label',content.subject+', '+content.state+', '+date(m));
   const copy=el('div','inbox-row-copy');copy.append(el('span','inbox-subject',content.subject),el('span','inbox-sender',content.sender));
   const stamp=el('time','inbox-row-time');stamp.dateTime=new Date(m.createdAt*1000).toISOString();
   const instant=new Date(m.createdAt*1000),locale=lang()||'en';
   stamp.append(el('span','',new Intl.DateTimeFormat(locale,{dateStyle:'short'}).format(instant)),el('span','',new Intl.DateTimeFormat(locale,{timeStyle:'short'}).format(instant)));
   a.append(copy,stamp);return a;
 }
 function renderRows(id){
  const focused=doc.activeElement?.dataset?.messageId;
  rowsHost.replaceChildren(...rows.map(m=>rowNode(m,id)));
  if(!rows.length)rowsHost.append(el('p','inbox-empty',filter.value==='unread'?t().emptyUnread:t().empty));
  if(list.clientHeight>0)list.scrollTop=listScroll;
  if(focused)Array.from(rowsHost.children).find(n=>n.dataset.messageId===focused)?.focus({preventScroll:true});
 }
 function scheduleMore(){
  if(frame||disposed||suspended)return;
  frame=win.requestAnimationFrame(()=>{frame=0;void loadMore();});
 }
 async function loadMore(retry=false){
  if(disposed||suspended||phase!=='ready'||!session)return;
  if(!canLoadInboxMore({cursor:nextCursor,busy,pending:!!moreController,failed:moreError&&!retry,visible:list.clientHeight>0,remaining:retry?0:list.scrollHeight-list.clientHeight-list.scrollTop}))return;
  const cursor=nextCursor,requestEpoch=epoch,selectedFilter=filter.value;
  if(consumed.has(cursor)){nextCursor=null;paintMore();return;}
  const extra=new win.AbortController();moreController=extra;moreError=false;paintMore();
  const valid=()=>!disposed&&!suspended&&moreController===extra&&!extra.signal.aborted&&epoch===requestEpoch&&selectedFilter===filter.value;
  try{
   const params=new URLSearchParams({filter:selectedFilter,limit:'25',cursor});
   const data=await request('/api/player/inbox?'+params,{signal:extra.signal});
   if(!valid())return;
   if(!Array.isArray(data.messages))throw Error('Invalid inbox list');
   for(const message of data.messages)messageText(message,lang());
   const previousLength=rows.length,scrollBeforeAppend=list.scrollTop;
   rows=appendInboxRows(rows,data.messages.filter(m=>selectedFilter!=='unread'||m.readAt===null));
   consumed.add(cursor);
   const candidate=data.nextCursor??null;
   nextCursor=candidate&&!consumed.has(candidate)?candidate:null;
   if(!previousLength&&rows.length)rowsHost.replaceChildren();
   for(const m of rows.slice(previousLength))rowsHost.append(rowNode(m,selectedMessage(url())));
   count(data.unreadCount);
   if(list.clientHeight>0){list.scrollTop=scrollBeforeAppend;listScroll=list.scrollTop;}
  }catch(error){
   if(!valid())return;
   if(error?.status===401||error?.status===403){const job=start();failure(error,job);return;}
   moreError=true;
  }finally{
   if(valid()){moreController=null;paintMore();if(!moreError)scheduleMore();}
  }
 }
 function failure(error,job){
  if(!live(job))return;
  clearPrivate();phase=inboxFailureKind(error);busy=false;render();
  if(phase==='auth')win.dispatchEvent(new win.CustomEvent('fa:inbox-count',{detail:{unreadCount:null}}));
 }
 function applyMessage(message){messageText(message,lang());current=message;rows=rows.map(m=>m.id===message.id?message:m);if(filter.value==='unread'&&message.readAt!==null)rows=rows.filter(m=>m.id!==message.id)}
 async function open(id,job,mark=true){
  current=null;offer=null;detailState=id?'loading':'select';render();if(!id)return;
  try{
   const data=await request('/api/player/inbox/'+id,job);if(!live(job))return;
   applyMessage(data.message);if(current.kind==='request'&&current.templateKey==='coach.invited'){
    const value=await request('/api/player/club-roles/invitations/'+current.payload.invitationId,job);if(!live(job))return;
    if(value.id!==current.payload.invitationId||value.clubKey!==current.payload.clubKey||!Number.isSafeInteger(value.initialSeasons)||!Number.isSafeInteger(value.annualSalaryBase)||!Number.isSafeInteger(value.expiresAt)||typeof value.autoRenew!=='boolean'||!Array.isArray(value.actions))throw Error('Invalid Coach invitation');
    offer=value;
   }detailState='ready';render();
   if(mark&&current.readAt===null){
    const changed=await request('/api/player/inbox/'+id+'/read',job,{read:true});if(!live(job))return;
    applyMessage(changed.message);count(changed.unreadCount);
   }
  }catch(error){if(!live(job))return;if(error?.status===404){current=null;detailState='missing'}else throw error}
 }
 async function load({authenticate=false,mark=true}={}){
  const job=start();busy=true;phase='loading';if(authenticate)clearPrivate();else{resetList();skeleton(detail,detailSkeleton);layout.setAttribute('aria-busy','true');filter.disabled=refresh.disabled=true;read.hidden=true}
  render();
  try{
   if(authenticate||!session){const value=await request('/api/player/session',job);if(!live(job))return;if(!value?.authenticated||typeof value.csrfToken!=='string')throw {status:401};session=value;win.faInboxNavigation?.accept(value)}
   const params=new URLSearchParams({filter:filter.value,limit:'25'});
   const data=await request('/api/player/inbox?'+params,job);if(!live(job))return;
   if(!Array.isArray(data.messages))throw Error('Invalid inbox list');
   for(const m of data.messages)messageText(m,lang());
   rows=appendInboxRows([],data.messages);nextCursor=data.nextCursor??null;phase='ready';count(data.unreadCount);
   await open(selectedMessage(url()),job,mark);if(!live(job))return;busy=false;render();
  }catch(error){failure(error,job)}
 }
 async function navigate(id,push=true){
  if(push)win.history.pushState(null,'',messageHref(url(),id));
  if(!session||phase!=='ready'||busy){await load();return}
  const job=start();busy=true;
  try{await open(id,job);if(!live(job))return;busy=false;render();if(id&&current)detail.querySelector('h2')?.setAttribute('tabindex','-1');if(id&&current)detail.querySelector('h2')?.focus({preventScroll:true});}
  catch(error){failure(error,job)}
 }
 const listeners=[];const on=(node,event,handler)=>{node.addEventListener(event,handler);listeners.push(()=>node.removeEventListener(event,handler))};
 on(list,'click',event=>{const a=event.target.closest('a[data-message-id]');if(!a||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();void navigate(a.dataset.messageId)});
 on(back,'click',()=>{void navigate(null);filterTrigger.focus({preventScroll:true})});
 on(login,'click',()=>win.faLoginReturn?.remember());
 on(filter,'change',()=>{void load({mark:false})});
 on(refresh,'click',()=>{void load({authenticate:!session,mark:false})});
 on(list,'scroll',()=>{if(list.clientHeight>0){listScroll=list.scrollTop;scheduleMore();}});
 on(retryMore,'click',()=>{void loadMore(true)});
 on(win,'resize',scheduleMore);
 on(detail,'click',async event=>{
  if(!event.target?.closest?.('[data-coach-decline]')||busy||!session||!offer||!offer.actions.includes('decline'))return;
  const job=start(),id=offer.id;busy=true;render();
  try{await request('/api/player/club-roles/invitations/'+id+'/decline',job,{},win.crypto.randomUUID());if(!live(job))return;await load({mark:false});}catch(error){if(!live(job))return;await load({mark:false});}
 });
 on(read,'click',async()=>{if(!current||busy||!session)return;const job=start(),id=current.id,want=current.readAt===null;busy=true;render();try{const changed=await request('/api/player/inbox/'+id+'/read',job,{read:want});if(!live(job))return;applyMessage(changed.message);count(changed.unreadCount);if(filter.value==='unread'&&!want){void load({mark:false});return}busy=false;render()}catch(error){failure(error,job)}});
 on(win,'popstate',()=>{void navigate(selectedMessage(url()),false)});
 on(win,'fa:inbox-session-invalidated',()=>{controller?.abort();epoch++;clearPrivate();if(!suspended){void load({authenticate:true,mark:false})}});
 on(win,'pagehide',()=>{suspended=true;controller?.abort();epoch++;phase='loading';clearPrivate();status.textContent='';status.hidden=true});
 on(win,'pageshow',event=>{if(event.persisted){suspended=false;void load({authenticate:true,mark:false})}});
 const observer=new win.MutationObserver(render);observer.observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
 const dispose=()=>{disposed=true;filterBinding.close();dropdownAbort.abort();controller?.abort();epoch++;observer.disconnect();listeners.forEach(f=>f());clearPrivate();mounted.delete(root)};
 mounted.set(root,dispose);void load({authenticate:true});return dispose;
}
if(typeof document!=='undefined'){const root=document.querySelector('[data-inbox-page]');if(root)mountInbox(root)}
