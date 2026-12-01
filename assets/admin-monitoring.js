// Operational snapshot only; no polling and no domain commands.
(()=>{
 const doc=document,host=doc.querySelector('#app-admin');
 if(!host)return;
 const root=host.querySelector('[data-admin-monitoring]');
 const copies={"en":{"monitoring":"Monitoring","monitoringDescription":"Inspect current services and world processing","checking":"Checking access…","refresh":"Refresh","services":"Services","environment":"Environment","pool":"Database pool","api":"Worker / API","db":"Database access","world":"World","season":"Season","day":"Day","phase":"Phase","revision":"Revision","published":"Calendar published","sportingDays":"Sporting days processed","sportingLast":"Last sporting record","processing":"Processing","mode":"Calendar mode","completed":"Completed events","remaining":"Remaining events","next":"Next event","nextDay":"Scheduled day","nextReady":"Next event ready","blocked":"Calendar blocked","lastEvent":"Last completed event","lastAt":"Completed at","telemetry":"Telemetry","errors":"API error history","uptime":"Uptime","resources":"Resource usage","cron":"Scheduled Worker executions","unavailable":"Unavailable","checked":"Last checked","denied":"Access denied.","expired":"Sign in again.","failed":"Could not load monitoring data.","changed":"World changed. Refresh to continue.","local":"DEV (local Worker)","preview":"Preview","production":"Production","dev-preview":"DEV / Preview","unmarked":"Unmarked","unknown":"Unknown","received":"Response received","read_verified":"Read verified","yes":"Yes","no":"No","none":"None","notRecorded":"Not recorded","notApplicable":"Not applicable","unstarted":"Unstarted","preparing":"Preparing","active":"Active","closed":"Closed","season-zero":"Season 0","legacy":"Legacy","administrative":"Administrative","sporting":"Sporting","back":"Back to Admin","confirm-domestic-entrants":"Confirm domestic entrants","confirm-international-entrants":"Confirm international entrants","generate-domestic-calendar":"Generate domestic calendar","draw-international":"International draw","generate-international-calendar":"Generate international calendar","archive-season":"Archive season","close-season":"Close season","prepare-next-season":"Prepare next season","settle-rewards":"Settle rewards"},"it":{"monitoring":"Monitoraggio","monitoringDescription":"Controlla i servizi correnti e l’elaborazione del mondo","checking":"Verifica accesso…","refresh":"Aggiorna","services":"Servizi","environment":"Ambiente","pool":"Pool database","api":"Worker / API","db":"Accesso al database","world":"Mondo","season":"Stagione","day":"Giorno","phase":"Fase","revision":"Revisione","published":"Calendario pubblicato","sportingDays":"Giornate sportive elaborate","sportingLast":"Ultima giornata registrata","processing":"Elaborazione","mode":"Modalità calendario","completed":"Eventi completati","remaining":"Eventi rimanenti","next":"Prossimo evento","nextDay":"Giorno previsto","nextReady":"Prossimo evento pronto","blocked":"Calendario bloccato","lastEvent":"Ultimo evento completato","lastAt":"Completato il","telemetry":"Telemetria","errors":"Storico errori API","uptime":"Tempo di attività","resources":"Uso risorse","cron":"Esecuzioni Worker pianificate","unavailable":"Non disponibile","checked":"Ultimo controllo","denied":"Accesso negato.","expired":"Accedi nuovamente.","failed":"Impossibile caricare i dati.","changed":"Il mondo è cambiato. Aggiorna per continuare.","local":"DEV (Worker locale)","preview":"Preview","production":"Production","dev-preview":"DEV / Preview","unmarked":"Non identificato","unknown":"Sconosciuto","received":"Risposta ricevuta","read_verified":"Lettura verificata","yes":"Sì","no":"No","none":"Nessuno","notRecorded":"Non registrato","notApplicable":"Non applicabile","unstarted":"Non iniziata","preparing":"Preparazione","active":"Attiva","closed":"Chiusa","season-zero":"Stagione 0","legacy":"Precedente","administrative":"Amministrativa","sporting":"Sportiva","back":"Torna ad Admin","confirm-domestic-entrants":"Conferma partecipanti nazionali","confirm-international-entrants":"Conferma partecipanti internazionali","generate-domestic-calendar":"Genera calendario nazionale","draw-international":"Sorteggio internazionale","generate-international-calendar":"Genera calendario internazionale","archive-season":"Archivia stagione","close-season":"Chiudi stagione","prepare-next-season":"Prepara prossima stagione","settle-rewards":"Liquida premi"},"de":{"monitoring":"Monitoring","monitoringDescription":"Aktuelle Dienste und Weltverarbeitung prüfen","checking":"Zugriff wird geprüft…","refresh":"Aktualisieren","services":"Dienste","environment":"Umgebung","pool":"Datenbank-Pool","api":"Worker / API","db":"Datenbankzugriff","world":"Welt","season":"Saison","day":"Tag","phase":"Phase","revision":"Revision","published":"Kalender veröffentlicht","sportingDays":"Verarbeitete Spieltage","sportingLast":"Letzter erfasster Spieltag","processing":"Verarbeitung","mode":"Kalendermodus","completed":"Abgeschlossene Ereignisse","remaining":"Verbleibende Ereignisse","next":"Nächstes Ereignis","nextDay":"Geplanter Tag","nextReady":"Nächstes Ereignis bereit","blocked":"Kalender blockiert","lastEvent":"Letztes abgeschlossenes Ereignis","lastAt":"Abgeschlossen am","telemetry":"Telemetrie","errors":"API-Fehlerverlauf","uptime":"Betriebszeit","resources":"Ressourcennutzung","cron":"Geplante Worker-Ausführungen","unavailable":"Nicht verfügbar","checked":"Letzte Prüfung","denied":"Zugriff verweigert.","expired":"Erneut anmelden.","failed":"Monitoring-Daten konnten nicht geladen werden.","changed":"Welt geändert. Bitte aktualisieren.","local":"DEV (lokaler Worker)","preview":"Preview","production":"Production","dev-preview":"DEV / Preview","unmarked":"Nicht markiert","unknown":"Unbekannt","received":"Antwort erhalten","read_verified":"Lesen bestätigt","yes":"Ja","no":"Nein","none":"Keines","notRecorded":"Nicht erfasst","notApplicable":"Nicht zutreffend","unstarted":"Nicht begonnen","preparing":"Vorbereitung","active":"Aktiv","closed":"Abgeschlossen","season-zero":"Saison 0","legacy":"Altbestand","administrative":"Administrativ","sporting":"Sportlich","back":"Zurück zu Admin","confirm-domestic-entrants":"Nationale Teilnehmer bestätigen","confirm-international-entrants":"Internationale Teilnehmer bestätigen","generate-domestic-calendar":"Nationalen Kalender erstellen","draw-international":"Internationale Auslosung","generate-international-calendar":"Internationalen Kalender erstellen","archive-season":"Saison archivieren","close-season":"Saison abschließen","prepare-next-season":"Nächste Saison vorbereiten","settle-rewards":"Prämien abrechnen"},"es":{"monitoring":"Monitorización","monitoringDescription":"Consultar servicios actuales y procesamiento del mundo","checking":"Comprobando acceso…","refresh":"Actualizar","services":"Servicios","environment":"Entorno","pool":"Grupo de base de datos","api":"Worker / API","db":"Acceso a base de datos","world":"Mundo","season":"Temporada","day":"Día","phase":"Fase","revision":"Revisión","published":"Calendario publicado","sportingDays":"Jornadas deportivas procesadas","sportingLast":"Última jornada registrada","processing":"Procesamiento","mode":"Modo del calendario","completed":"Eventos completados","remaining":"Eventos restantes","next":"Próximo evento","nextDay":"Día programado","nextReady":"Próximo evento listo","blocked":"Calendario bloqueado","lastEvent":"Último evento completado","lastAt":"Completado el","telemetry":"Telemetría","errors":"Historial de errores API","uptime":"Tiempo de actividad","resources":"Uso de recursos","cron":"Ejecuciones programadas del Worker","unavailable":"No disponible","checked":"Última comprobación","denied":"Acceso denegado.","expired":"Inicia sesión de nuevo.","failed":"No se pudieron cargar los datos.","changed":"El mundo ha cambiado. Actualiza para continuar.","local":"DEV (Worker local)","preview":"Preview","production":"Production","dev-preview":"DEV / Preview","unmarked":"Sin identificar","unknown":"Desconocido","received":"Respuesta recibida","read_verified":"Lectura verificada","yes":"Sí","no":"No","none":"Ninguno","notRecorded":"No registrado","notApplicable":"No aplicable","unstarted":"Sin iniciar","preparing":"Preparación","active":"Activa","closed":"Cerrada","season-zero":"Temporada 0","legacy":"Anterior","administrative":"Administrativo","sporting":"Deportivo","back":"Volver a Admin","confirm-domestic-entrants":"Confirmar participantes nacionales","confirm-international-entrants":"Confirmar participantes internacionales","generate-domestic-calendar":"Generar calendario nacional","draw-international":"Sorteo internacional","generate-international-calendar":"Generar calendario internacional","archive-season":"Archivar temporada","close-season":"Cerrar temporada","prepare-next-season":"Preparar próxima temporada","settle-rewards":"Liquidar premios"},"fr":{"monitoring":"Surveillance","monitoringDescription":"Consulter les services actuels et le traitement du monde","checking":"Vérification de l’accès…","refresh":"Actualiser","services":"Services","environment":"Environnement","pool":"Groupe de base de données","api":"Worker / API","db":"Accès à la base de données","world":"Monde","season":"Saison","day":"Jour","phase":"Phase","revision":"Révision","published":"Calendrier publié","sportingDays":"Journées sportives traitées","sportingLast":"Dernière journée enregistrée","processing":"Traitement","mode":"Mode du calendrier","completed":"Événements terminés","remaining":"Événements restants","next":"Prochain événement","nextDay":"Jour prévu","nextReady":"Prochain événement prêt","blocked":"Calendrier bloqué","lastEvent":"Dernier événement terminé","lastAt":"Terminé le","telemetry":"Télémétrie","errors":"Historique des erreurs API","uptime":"Temps de fonctionnement","resources":"Utilisation des ressources","cron":"Exécutions Worker planifiées","unavailable":"Indisponible","checked":"Dernière vérification","denied":"Accès refusé.","expired":"Reconnectez-vous.","failed":"Impossible de charger les données.","changed":"Le monde a changé. Actualisez pour continuer.","local":"DEV (Worker local)","preview":"Preview","production":"Production","dev-preview":"DEV / Preview","unmarked":"Non identifié","unknown":"Inconnu","received":"Réponse reçue","read_verified":"Lecture vérifiée","yes":"Oui","no":"Non","none":"Aucun","notRecorded":"Non enregistré","notApplicable":"Sans objet","unstarted":"Non commencée","preparing":"Préparation","active":"Active","closed":"Clôturée","season-zero":"Saison 0","legacy":"Ancien mode","administrative":"Administratif","sporting":"Sportif","back":"Retour à Admin","confirm-domestic-entrants":"Confirmer les participants nationaux","confirm-international-entrants":"Confirmer les participants internationaux","generate-domestic-calendar":"Générer le calendrier national","draw-international":"Tirage international","generate-international-calendar":"Générer le calendrier international","archive-season":"Archiver la saison","close-season":"Clôturer la saison","prepare-next-season":"Préparer la saison suivante","settle-rewards":"Régler les primes"}};
 const locale=()=>Object.hasOwn(copies,doc.documentElement.lang)?doc.documentElement.lang:'en';
 const t=k=>Object.hasOwn(copies[locale()],k)?copies[locale()][k]:copies[locale()].unknown;
 const translate=()=>{host.querySelectorAll('[data-monitoring-copy]').forEach(n=>{n.textContent=t(n.dataset.monitoringCopy)});if(root)host.querySelector('[data-admin-back]')?.setAttribute('aria-label',t('back'))};
 translate();
 if(!root){new MutationObserver(translate).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});return;}
 const button=root.querySelector('[data-monitoring-refresh]'),status=root.querySelector('[data-monitoring-status]');
 const values=Array.from(root.querySelectorAll('[data-monitoring-value]'));
 // Persist only the last request start, never protected response data.
 const interval=5000,key='fa:admin:monitoring:last-attempt:v1';
 let snapshot=null,state='checking',busy=false,active=null,epoch=0,lastAttempt=0,initialTimer=null,unlockTimer=null;
 const remaining=()=>{
  const now=Date.now();let stored=0;
  try{stored=Number(window.sessionStorage.getItem(key))||0}catch{/* storage disabled */}
  const last=Math.max(lastAttempt,Number.isSafeInteger(stored)&&stored<=now?stored:0);
  return last>0&&last<=now?Math.max(0,interval-(now-last)):0;
 };
 const recordAttempt=()=>{
  lastAttempt=Date.now();
  try{window.sessionStorage.setItem(key,String(lastAttempt))}catch{/* in-memory fallback */}
 };
 const cancelTimers=()=>{
  if(initialTimer!==null)window.clearTimeout(initialTimer);
  if(unlockTimer!==null)window.clearTimeout(unlockTimer);
  initialTimer=unlockTimer=null;
 };
 const num=v=>Number.isSafeInteger(v)&&v>=0?new Intl.NumberFormat(locale()).format(v):t('unknown');
 const date=v=>Number.isSafeInteger(v)&&v>0?new Intl.DateTimeFormat(locale(),{dateStyle:'short',timeStyle:'short'}).format(new Date(v*1000)):t('notRecorded');
 const yesno=v=>v===true?t('yes'):v===false?t('no'):t('unknown');
 const render=()=>{
  translate();
  const s=snapshot;
  status.textContent=state==='checked'&&s?t('checked')+': '+date(s.checkedAt):t(state);
  const w=s?.world,p=s?.processing,service=s?.services,n=p?.nextEvent,l=p?.lastCompleted;
  const data=s?{environment:t(service.environment),pool:t(service.databasePool),api:t(service.apiResponse),db:t(service.databaseAccess),
   season:num(w.seasonNumber),day:num(w.day),phase:t(w.phase),revision:num(w.revision),
   published:yesno(w.calendarPublished),sportingDays:w.calendarPublished?num(w.sportingDaysProcessed):t('notApplicable'),
   sportingLast:w.calendarPublished?date(w.lastSportingRecordedAt):t('notApplicable'),
   mode:t(p.mode),completed:num(p.completed),remaining:num(p.remaining),next:n?t(n.kind):t('none'),
   nextDay:n?num(n.day):t('notApplicable'),nextReady:n?yesno(n.ready):t('notApplicable'),blocked:yesno(p.blocked),
   lastEvent:l?t(l.kind):t('none'),lastAt:l?date(l.completedAt):t('notRecorded')}:{};
  for(const node of values){const v=data[node.dataset.monitoringValue]??'—';node.textContent=v;node.title=v;}
  root.setAttribute('aria-busy',String(busy));button.disabled=busy||remaining()>0;
 };
 const access=value=>{host.dataset.adminAccess=value;host.hidden=false;
  if(value==='granted'||value==='denied'){window.faAdminAccess=value==='granted';window.dispatchEvent(new CustomEvent('fa:admin-access',{detail:value==='granted'}));}};
 async function refresh(){
  if(busy||remaining()>0)return;
  recordAttempt();
  const ticket=++epoch,controller=new AbortController();active=controller;busy=true;snapshot=null;state='checking';render();
  if(unlockTimer!==null)window.clearTimeout(unlockTimer);
  unlockTimer=window.setTimeout(()=>{unlockTimer=null;render()},interval);
  const timeout=window.setTimeout(()=>controller.abort(),8000);
  try{
   const response=await fetch('/api/admin/monitoring',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(ticket!==epoch)return;
   if(!response.ok){const error=Error('monitoring');error.status=response.status;throw error;}
   const data=await response.json();
   if(ticket!==epoch)return;
   if(!Number.isSafeInteger(data?.checkedAt)||!data.world||!data.processing||data.services?.apiResponse!=='received'||data.services?.databaseAccess!=='read_verified')throw Error('invalid_monitoring_response');
   snapshot=data;state='checked';access('granted');
  }catch(e){if(ticket!==epoch)return;snapshot=null;
   state=e.status===401?'expired':e.status===403?'denied':e.status===409?'changed':'failed';
   access(e.status===401||e.status===403?'denied':'unavailable');
  }finally{window.clearTimeout(timeout);if(ticket===epoch){busy=false;active=null;render();}}
 }
 // A navigation or reload needs one fresh authorized read. Delay it if a
 // request recently started; repeated reloads do not reset the stored deadline.
 function initialRead(){
  const delay=remaining();
  if(!delay){busy=false;void refresh();return;}
  busy=true;render();
  initialTimer=window.setTimeout(()=>{initialTimer=null;initialRead()},delay);
 }
 button.addEventListener('click',()=>void refresh());
 new MutationObserver(render).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('pagehide',()=>{++epoch;cancelTimers();active?.abort();active=null;snapshot=null;busy=false;state='checking';host.hidden=true;host.dataset.adminAccess='pending';render();});
 window.addEventListener('pageshow',event=>{if(event.persisted){host.hidden=false;initialRead();}});
 initialRead();
})();
