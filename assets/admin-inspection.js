/* #788/#792: protected inspection and narrow pre-activation sporting reset. */
(()=>{'use strict';
const keys=["reset","economy","economyDescription","resetDescription","refresh","checking","categories","sporting","players","contracts","protected","preview","previewTitle","previewOnly","category","records","confirm","overview","clubs","wallets","rewards","payroll","ledger","reserve","treasuries","walletTotal","netIssued","reconciliation","clubCount","held","available","walletCount","pending","configuredRewards","transactions","denied","failed","uninitialized","active","frozen","core_checked","not_implemented","policy","season","day","preview_only","economic_generation_guard","contract_schema_incomplete","contract_generation_guard","sporting_history_protected","reset_prerequisites","reset_in_progress","population_rebuild_not_implemented","contract_history_protected","economic_history_protected","integrityOK","integrityError","back"],translations={"en":["Reset","Economy","Inspect balances and settlement","Preview world reset","Refresh","Checking access…","Reset categories","Sporting world","Players","Contracts","Accounts, licenses and history protected.","Preview reset","Reset preview","Preview only. No data will be modified.","Category","Records","Confirm reset","Overview","Clubs","Wallets","Rewards","Payroll","Ledger","Platform reserve","Club treasuries","User wallets","Net CC issued","Reconciliation","Provisioned clubs","Held","Available","Wallets","Authoritative data not available yet.","Configured rewards","Transactions","Access denied.","Unable to load data.","Not initialized","Active","Frozen","Core checked","Not implemented","Policy","Season","Day","Preview only","Economy blocks generation reset","Contract schema incomplete","Contract history blocks generation reset","Sporting history protected","Reset prerequisites not met","Reset in progress","Population rebuild not implemented","Contract history protected","Economic history protected","Core integrity OK","Integrity discrepancy","Back to Admin"],"it":["Reset","Economia","Consulta saldi e pagamenti","Anteprima reset del mondo","Aggiorna","Verifica accesso…","Categorie di reset","Mondo sportivo","Giocatori","Contratti","Account, licenze e storico protetti.","Anteprima reset","Anteprima reset","Solo anteprima. Nessun dato sarà modificato.","Categoria","Record","Conferma reset","Panoramica","Club","Wallet","Premi","Stipendi","Registro","Riserva piattaforma","Tesorerie club","Wallet utenti","CC netti emessi","Riconciliazione","Club con conto","Vincolato","Disponibile","Wallet","Dati autorevoli non ancora disponibili.","Premi configurati","Transazioni","Accesso negato.","Impossibile caricare i dati.","Non inizializzato","Attivo","Bloccato","Controllo contabile","Non implementato","Configurazione","Stagione","Giorno","Solo anteprima","L’economia blocca il reset","Schema contratti incompleto","Lo storico contratti blocca il reset","Storico sportivo protetto","Prerequisiti non soddisfatti","Reset in corso","Rigenerazione non implementata","Storico contratti protetto","Storico economico protetto","Integrità contabile OK","Anomalia contabile","Torna ad Admin"],"de":["Reset","Wirtschaft","Salden und Zahlungen prüfen","Welt-Reset prüfen","Aktualisieren","Zugriff wird geprüft…","Reset-Kategorien","Sportwelt","Spieler","Verträge","Konten, Lizenzen und Historie geschützt.","Reset-Vorschau","Reset-Vorschau","Nur Vorschau. Keine Daten werden geändert.","Kategorie","Datensätze","Reset bestätigen","Übersicht","Vereine","Wallets","Prämien","Gehälter","Journal","Plattformreserve","Vereinskassen","Nutzer-Wallets","Netto-CC-Ausgabe","Abgleich","Vereine mit Konto","Gebunden","Verfügbar","Wallets","Verbindliche Daten noch nicht verfügbar.","Konfigurierte Prämien","Transaktionen","Zugriff verweigert.","Daten konnten nicht geladen werden.","Nicht initialisiert","Aktiv","Gesperrt","Kern geprüft","Nicht implementiert","Konfiguration","Saison","Tag","Nur Vorschau","Wirtschaft blockiert Reset","Vertragsschema unvollständig","Vertragshistorie blockiert Reset","Sporthistorie geschützt","Voraussetzungen fehlen","Reset läuft","Neuaufbau nicht implementiert","Vertragshistorie geschützt","Finanzhistorie geschützt","Kernintegrität OK","Integritätsabweichung","Zurück zu Admin"],"es":["Reinicio","Economía","Consultar saldos y pagos","Previsualizar reinicio del mundo","Actualizar","Comprobando acceso…","Categorías de reinicio","Mundo deportivo","Jugadores","Contratos","Cuentas, licencias e historial protegidos.","Previsualizar reinicio","Vista previa","Solo vista previa. No se modificarán datos.","Categoría","Registros","Confirmar reinicio","Resumen","Clubes","Monederos","Premios","Salarios","Libro mayor","Reserva de plataforma","Tesorerías de clubes","Monederos de usuarios","CC netos emitidos","Conciliación","Clubes con cuenta","Retenido","Disponible","Monederos","Datos oficiales aún no disponibles.","Premios configurados","Transacciones","Acceso denegado.","No se pudieron cargar los datos.","Sin inicializar","Activo","Bloqueado","Núcleo comprobado","No implementado","Configuración","Temporada","Día","Solo vista previa","La economía bloquea el reinicio","Esquema de contratos incompleto","El historial contractual bloquea el reinicio","Historial deportivo protegido","Requisitos no cumplidos","Reinicio en curso","Regeneración no implementada","Historial contractual protegido","Historial económico protegido","Integridad contable OK; comprobaciones pendientes","Discrepancia de integridad","Volver a Admin"],"fr":["Réinitialisation","Économie","Consulter les soldes et paiements","Prévisualiser la réinitialisation","Actualiser","Vérification de l’accès…","Catégories","Monde sportif","Joueurs","Contrats","Comptes, licences et historique protégés.","Prévisualiser","Aperçu","Aperçu uniquement. Aucune donnée ne sera modifiée.","Catégorie","Enregistrements","Confirmer","Vue d’ensemble","Clubs","Portefeuilles","Primes","Salaires","Journal","Réserve de la plateforme","Trésoreries des clubs","Portefeuilles utilisateurs","CC nets émis","Rapprochement","Clubs avec compte","Bloqué","Disponible","Portefeuilles","Données officielles pas encore disponibles.","Primes configurées","Transactions","Accès refusé.","Impossible de charger les données.","Non initialisé","Actif","Bloqué","Noyau vérifié","Non implémenté","Configuration","Saison","Jour","Aperçu uniquement","L’économie bloque la réinitialisation","Schéma contractuel incomplet","L’historique des contrats bloque la réinitialisation","Historique sportif protégé","Prérequis non satisfaits","Réinitialisation en cours","Reconstruction non implémentée","Historique contractuel protégé","Historique économique protégé","Intégrité comptable OK","Écart d’intégrité","Retour à Admin"]};
const extraKeys=["club","balance","date","purpose","debit","credit","amount","previous","next","emptyLedger","stale","records"],extra={"en":["Club","Balance","Date","Purpose","Debit","Credit","CC","Previous","Next","No transactions","Data changed. Refresh to continue.","Records in scope (not deletion counts)"],"it":["Club","Saldo","Data","Causale","Addebito","Accredito","CC","Precedente","Successiva","Nessuna transazione","Dati cambiati. Aggiorna per continuare.","Record nella categoria (non da eliminare)"],"de":["Verein","Saldo","Datum","Zweck","Soll","Haben","CC","Zurück","Weiter","Keine Transaktionen","Daten geändert. Bitte aktualisieren.","Datensätze im Bereich (keine Löschzahlen)"],"es":["Club","Saldo","Fecha","Concepto","Débito","Crédito","CC","Anterior","Siguiente","Sin transacciones","Datos modificados. Actualiza para continuar.","Registros de la categoría (no eliminaciones)"],"fr":["Club","Solde","Date","Motif","Débit","Crédit","CC","Précédent","Suivant","Aucune transaction","Données modifiées. Actualisez pour continuer.","Enregistrements de la catégorie (pas de suppressions)"]};
const doc=document,host=doc.querySelector('#app-admin'),root=host?.querySelector('[data-admin-inspection]');
const executionCopy={"en":{"downloadEvidence":"Save retained evidence","saveEvidence":"Save the evidence file before confirming.","resetDone":"World reset to Season 0.","sporting_reset_unavailable":"Sporting reset prerequisites or retained evidence unavailable.","resetPrompt":"This deletes all test sporting history. Players, accounts, licenses and permanent economic data are retained. Save the evidence file first, then type RESET SEASON 0."},"it":{"downloadEvidence":"Salva prova di conservazione","saveEvidence":"Salva il file di verifica prima di confermare.","resetDone":"Mondo riportato alla Stagione 0.","sporting_reset_unavailable":"Prerequisiti del reset o prova di conservazione non disponibili.","resetPrompt":"Elimina tutto lo storico sportivo di test. Giocatori, account, licenze e dati economici permanenti restano. Salva prima il file di verifica, poi digita RESET SEASON 0."},"de":{"downloadEvidence":"Nachweis speichern","saveEvidence":"Nachweisdatei vor der Bestätigung speichern.","resetDone":"Welt auf Saison 0 zurückgesetzt.","sporting_reset_unavailable":"Reset-Voraussetzungen oder Erhaltungsnachweis fehlen.","resetPrompt":"Löscht die gesamte Sport-Testhistorie. Spieler, Konten, Lizenzen und dauerhafte Finanzdaten bleiben erhalten. Zuerst den Nachweis speichern, dann RESET SEASON 0 eingeben."},"es":{"downloadEvidence":"Guardar evidencia","saveEvidence":"Guarda el archivo antes de confirmar.","resetDone":"Mundo restablecido a la temporada 0.","sporting_reset_unavailable":"Requisitos o evidencia de conservación no disponibles.","resetPrompt":"Elimina todo el historial deportivo de prueba. Se conservan jugadores, cuentas, licencias y datos económicos permanentes. Guarda primero la evidencia y escribe RESET SEASON 0."},"fr":{"downloadEvidence":"Enregistrer la preuve","saveEvidence":"Enregistrez le fichier avant de confirmer.","resetDone":"Monde réinitialisé à la saison 0.","sporting_reset_unavailable":"Prérequis ou preuve de conservation indisponibles.","resetPrompt":"Supprime tout l’historique sportif de test. Les joueurs, comptes, licences et données économiques permanentes sont conservés. Enregistrez la preuve puis saisissez RESET SEASON 0."}};
const resetCopy={en:{blockers:'Reset blockers',close:'Close'},it:{blockers:'Blocchi del reset',close:'Chiudi'},de:{blockers:'Reset-Sperren',close:'Schließen'},es:{blockers:'Bloqueos del reinicio',close:'Cerrar'},fr:{blockers:'Blocages de la réinitialisation',close:'Fermer'}};
const monitoringCopy={"en":{"genesisStatus":"Genesis status","plannedGenesis":"Planned initial capital","issuedGenesis":"Initial capital issued","clubCapital":"Club capital credited","fundedClubs":"Funded clubs","plannedFreeReserve":"Planned free reserve","reserveBalance":"Reserve balance","reserveHeld":"Reserve held","reserveAvailable":"Reserve available","forecast":"Forecast (DRAFT)","credited":"Credited","earned":"Recorded earned","paid":"Paid in period","outstanding":"Outstanding now","arrears":"Arrears now","technicalPending":"Technical pending","completedClubs":"Completed clubs","sealedClubs":"Recorded clubs","state":"Status","unavailable":"Unavailable","funded":"Funded","funding":"Funding in progress","prepared":"Prepared","scheduled":"Scheduled","not_scheduled":"Not scheduled","settlement_pending":"Settlement pending","recorded":"Completion recorded","mismatch":"Discrepancy","domain_verified":"Current payday verified","outside_payday":"Outside payday; historical records only","domainReconciliation":"Domain reconciliation","payrollNote":"Earned and outstanding are attributed to the original payday; paid includes arrears settled in the payment period. Incomplete club coverage means partial amounts.","rewardsNote":"Forecast is the configured budget, not money received. Recorded completion is not a fresh reconciliation."},"it":{"genesisStatus":"Stato capitale iniziale","plannedGenesis":"Capitale iniziale previsto","issuedGenesis":"Capitale iniziale emesso","clubCapital":"Capitale accreditato ai club","fundedClubs":"Club finanziati","plannedFreeReserve":"Riserva libera prevista","reserveBalance":"Saldo riserva","reserveHeld":"Riserva vincolata","reserveAvailable":"Riserva disponibile","forecast":"Previsione (DRAFT)","credited":"Accreditati","earned":"Maturati registrati","paid":"Pagati nel periodo","outstanding":"Da pagare oggi","arrears":"Arretrati attuali","technicalPending":"In sospeso tecnico","completedClubs":"Club completati","sealedClubs":"Club registrati","state":"Stato","unavailable":"Non disponibile","funded":"Finanziato","funding":"Finanziamento in corso","prepared":"Preparato","scheduled":"Previsto","not_scheduled":"Non programmato","settlement_pending":"Pagamento in attesa","recorded":"Completamento registrato","mismatch":"Anomalia","domain_verified":"Payday attuale verificato","outside_payday":"Fuori payday; solo storico registrato","domainReconciliation":"Riconciliazione di dominio","payrollNote":"Maturati e debito residuo sono attribuiti al payday originario; i pagati includono arretrati saldati nel periodo. Copertura incompleta dei club = importi parziali.","rewardsNote":"La previsione è il budget configurato, non denaro ricevuto. Il completamento registrato non è una nuova riconciliazione."},"de":{"genesisStatus":"Genesis-Status","plannedGenesis":"Geplantes Startkapital","issuedGenesis":"Ausgegebenes Startkapital","clubCapital":"Vereinskapital gutgeschrieben","fundedClubs":"Finanzierte Vereine","plannedFreeReserve":"Geplante freie Reserve","reserveBalance":"Reservesaldo","reserveHeld":"Gebundene Reserve","reserveAvailable":"Verfügbare Reserve","forecast":"Prognose (DRAFT)","credited":"Gutgeschrieben","earned":"Erfasst verdient","paid":"Im Zeitraum bezahlt","outstanding":"Aktuell offen","arrears":"Aktuelle Rückstände","technicalPending":"Technisch ausstehend","completedClubs":"Abgeschlossene Vereine","sealedClubs":"Erfasste Vereine","state":"Status","unavailable":"Nicht verfügbar","funded":"Finanziert","funding":"Finanzierung läuft","prepared":"Vorbereitet","scheduled":"Geplant","not_scheduled":"Nicht geplant","settlement_pending":"Abrechnung ausstehend","recorded":"Abschluss erfasst","mismatch":"Abweichung","domain_verified":"Aktueller Zahltag geprüft","outside_payday":"Außerhalb Zahltag; nur Historie","domainReconciliation":"Fachlicher Abgleich","payrollNote":"Verdient und offen beziehen sich auf den ursprünglichen Zahltag; bezahlt enthält beglichene Rückstände. Unvollständige Vereinsabdeckung bedeutet Teilbeträge.","rewardsNote":"Prognose ist das geplante Budget, kein Zahlungseingang. Erfasster Abschluss ist kein neuer Abgleich."},"es":{"genesisStatus":"Estado inicial","plannedGenesis":"Capital inicial previsto","issuedGenesis":"Capital inicial emitido","clubCapital":"Capital abonado a clubes","fundedClubs":"Clubes financiados","plannedFreeReserve":"Reserva libre prevista","reserveBalance":"Saldo de reserva","reserveHeld":"Reserva retenida","reserveAvailable":"Reserva disponible","forecast":"Previsión (DRAFT)","credited":"Abonados","earned":"Devengados registrados","paid":"Pagados en el período","outstanding":"Pendiente actual","arrears":"Atrasos actuales","technicalPending":"Pendiente técnico","completedClubs":"Clubes completados","sealedClubs":"Clubes registrados","state":"Estado","unavailable":"No disponible","funded":"Financiado","funding":"Financiación en curso","prepared":"Preparado","scheduled":"Programado","not_scheduled":"No programado","settlement_pending":"Liquidación pendiente","recorded":"Finalización registrada","mismatch":"Discrepancia","domain_verified":"Día de pago verificado","outside_payday":"Fuera del día de pago; solo historial","domainReconciliation":"Conciliación de dominio","payrollNote":"Devengado y pendiente corresponden al día de pago original; pagado incluye atrasos liquidados en el período. Cobertura incompleta = importes parciales.","rewardsNote":"La previsión es el presupuesto configurado, no dinero recibido. La finalización registrada no es una nueva conciliación."},"fr":{"genesisStatus":"État initial","plannedGenesis":"Capital initial prévu","issuedGenesis":"Capital initial émis","clubCapital":"Capital versé aux clubs","fundedClubs":"Clubs financés","plannedFreeReserve":"Réserve libre prévue","reserveBalance":"Solde de réserve","reserveHeld":"Réserve bloquée","reserveAvailable":"Réserve disponible","forecast":"Prévision (DRAFT)","credited":"Crédités","earned":"Acquis enregistrés","paid":"Payés sur la période","outstanding":"Restant à payer","arrears":"Arriérés actuels","technicalPending":"En attente technique","completedClubs":"Clubs terminés","sealedClubs":"Clubs enregistrés","state":"État","unavailable":"Indisponible","funded":"Financé","funding":"Financement en cours","prepared":"Préparé","scheduled":"Programmé","not_scheduled":"Non programmé","settlement_pending":"Règlement en attente","recorded":"Achèvement enregistré","mismatch":"Écart","domain_verified":"Jour de paie vérifié","outside_payday":"Hors jour de paie ; historique seul","domainReconciliation":"Rapprochement métier","payrollNote":"Acquis et restant sont attribués au jour de paie d’origine ; payé inclut les arriérés réglés sur la période. Couverture incomplète = montants partiels.","rewardsNote":"La prévision est le budget configuré, non un encaissement. L’achèvement enregistré n’est pas un nouveau rapprochement."}};
const economyCopy={"en":{"circulation":"$CC in circulation","circulationNote":"Circulation is the combined balance of club treasuries and user wallets; platform reserve is excluded.","stock":"Total stock","accountCount":"Accounts checked","invalidTransactions":"Invalid transactions","invalidBalances":"Invalid balances","invalidHolds":"Invalid holds","nextPayday":"Next payday","payroll_pending":"Payroll pending","overdue":"Overdue","walletNote":"Aggregate balances only; individual wallet identities are not shown.","walletHeld":"Held","walletAvailable":"Available","netIssued":"Net $CC issued"},"it":{"circulation":"$CC in circolazione","circulationNote":"La circolazione è il saldo complessivo di tesorerie dei club e wallet degli utenti; la riserva della piattaforma è esclusa.","stock":"Stock totale","accountCount":"Conti verificati","invalidTransactions":"Transazioni non valide","invalidBalances":"Saldi non validi","invalidHolds":"Vincoli non validi","nextPayday":"Prossimo payday","payroll_pending":"Stipendi in attesa","overdue":"In ritardo","walletNote":"Solo saldi aggregati; le identità dei singoli wallet non sono mostrate.","walletHeld":"Vincolato","walletAvailable":"Disponibile","netIssued":"$CC netti emessi"},"de":{"circulation":"$CC im Umlauf","circulationNote":"Der Umlauf umfasst die Salden der Vereinskassen und Nutzer-Wallets; die Plattformreserve ist ausgeschlossen.","stock":"Gesamtbestand","accountCount":"Geprüfte Konten","invalidTransactions":"Ungültige Transaktionen","invalidBalances":"Ungültige Salden","invalidHolds":"Ungültige Bindungen","nextPayday":"Nächster Zahltag","payroll_pending":"Gehaltszahlung ausstehend","overdue":"Überfällig","walletNote":"Nur Gesamtsalden; einzelne Wallet-Identitäten werden nicht angezeigt.","walletHeld":"Gebunden","walletAvailable":"Verfügbar","netIssued":"Netto-$CC-Ausgabe"},"es":{"circulation":"$CC en circulación","circulationNote":"La circulación es el saldo conjunto de las tesorerías de clubes y los monederos de usuarios; excluye la reserva de la plataforma.","stock":"Existencias totales","accountCount":"Cuentas comprobadas","invalidTransactions":"Transacciones no válidas","invalidBalances":"Saldos no válidos","invalidHolds":"Retenciones no válidas","nextPayday":"Próximo día de pago","payroll_pending":"Salarios pendientes","overdue":"Atrasado","walletNote":"Solo saldos agregados; no se muestran las identidades de los monederos individuales.","walletHeld":"Retenido","walletAvailable":"Disponible","netIssued":"$CC netos emitidos"},"fr":{"circulation":"$CC en circulation","circulationNote":"La circulation est le solde cumulé des trésoreries des clubs et des portefeuilles utilisateurs ; la réserve de la plateforme est exclue.","stock":"Stock total","accountCount":"Comptes vérifiés","invalidTransactions":"Transactions invalides","invalidBalances":"Soldes invalides","invalidHolds":"Blocages invalides","nextPayday":"Prochain jour de paie","payroll_pending":"Salaires en attente","overdue":"En retard","walletNote":"Soldes agrégés uniquement ; les identités des portefeuilles individuels ne sont pas affichées.","walletHeld":"Bloqué","walletAvailable":"Disponible","netIssued":"$CC nets émis"}};
const text=k=>{const economic=(economyCopy[doc.documentElement.lang]||economyCopy.en)[k];if(economic)return economic;const monitored=(monitoringCopy[doc.documentElement.lang]||monitoringCopy.en)[k];if(monitored)return monitored;const copy=(resetCopy[doc.documentElement.lang]||resetCopy.en)[k];if(copy)return copy;const x=extraKeys.indexOf(k);if(x>=0)return (extra[doc.documentElement.lang]||extra.en)[x];const i=keys.indexOf(k);return i<0?k:(translations[doc.documentElement.lang]||translations.en)[i]};
const translate=()=>{doc.querySelectorAll('[data-inspection-copy]').forEach(n=>{n.textContent=text(n.dataset.inspectionCopy)});host?.querySelector('[data-admin-back]')?.setAttribute('aria-label',text('back'));};
for(const lang of Object.keys(resetCopy))Object.assign(resetCopy[lang],executionCopy[lang]);
translate();if(!root){
 // Directory visibility is painted atomically by the shared Admin controller.
 new MutationObserver(translate).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});return
}
const el=q=>root.querySelector(q),all=q=>Array.from(root.querySelectorAll(q)),content=el('[data-inspection-content]'),status=el('[data-inspection-summary]'),mode=root.dataset.adminInspection;
let token=0,allowed=false,busy=false,summary=null,reconciliation=null,preview=null,statusKey='checking',evidenceExported=false;
const pages={clubs:{data:null,history:[]},ledger:{data:null,history:[]}};
let displayedWorld=null;
const paydayControls=new Map();
const paintSummary=()=>{status.dataset.inspectionState=statusKey||'world';status.textContent=statusKey?text(statusKey):displayedWorld?text('season')+' '+displayedWorld.seasonNumber+' · '+text('day')+' '+displayedWorld.day:'—';status.removeAttribute('data-inspection-copy')};
const setStatus=k=>{statusKey=k;paintSummary()};
const number=v=>v===null||v===undefined?'—':new Intl.NumberFormat(doc.documentElement.lang||'en').format(BigInt(v));
// Accounting inspection deliberately retains exact localized values (not compact estimates).
const money=v=>v===null||v===undefined?'—':number(v)+' '+(window.faMarketValue?.PUBLIC_CURRENCY?.symbol??'$CC');
// A missing category is not a recorded balance. Zero wallets contributes
// zero to the aggregate only after club accounts and policy are observable.
function circulatingCc(data,clubs,wallet){
 if(data.status==='uninitialized'||clubs?.balanceCc==null||!wallet)return null;
 if(wallet.balanceCc==null&&wallet.count!==0)return null;
 return BigInt(clubs.balanceCc)+BigInt(wallet.balanceCc??'0');
}
function matchingEconomySnapshots(a,b){
 return typeof a?.checkpoint==='string'&&a.checkpoint===b?.checkpoint&&a.domainCheckpoint===b?.domainCheckpoint;
}
const staleEconomy=()=>Object.assign(Error('stale_economy_snapshot'),{status:409});
const world=w=>{displayedWorld=w;paintSummary()};
const setValue=(key,value)=>all('[data-inspection-value="'+key+'"]').forEach(n=>{n.textContent=value;n.title=value});
const request=async(path,options={})=>{const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});if(!res.ok){if(res.status===401)window.faInboxNavigation?.clear();const e=Error('request');e.status=res.status;throw e}const data=await res.json();window.faInboxNavigation?.accept(data);return data};
const economyRequest=async path=>{
 const data=await request(path+(path.includes('?')?'&':'?')+'denomination=cc2');
 if(data?.ccDenomination!=='cc-denomination-v2')throw Error('invalid_economy_denomination');
 return data;
};
const showAccess=(base,pageAccess)=>{host.dataset.adminAccess=pageAccess?'granted':'denied';host.hidden=!pageAccess;window.faAdminAccess=base;window.dispatchEvent(new CustomEvent('fa:admin-access',{detail:base}))};
const sync=()=>{root.setAttribute('aria-busy',String(busy));paintPaydayControls();all('[data-inspection-prev],[data-inspection-next]').forEach(n=>{if(busy)n.disabled=true});all('[data-inspection-scope]').forEach(n=>n.disabled=!allowed||busy);const b=el('[data-inspection-preview]');if(b)b.disabled=!allowed||busy||!all('[data-inspection-scope]:checked').length;el('[data-inspection-refresh]').disabled=busy;const confirm=el('[data-inspection-copy="confirm"],[data-inspection-copy="downloadEvidence"]');if(confirm){confirm.disabled=!allowed||busy||preview?.executable!==true;const k=preview?.executable&&!evidenceExported?'downloadEvidence':'confirm';confirm.dataset.inspectionCopy=k;confirm.textContent=text(k)}};
function renderList(kind){
 const page=pages[kind],body=el('[data-inspection-list="'+kind+'"]');if(!body)return;
 const prev=el('[data-inspection-prev="'+kind+'"]'),next=el('[data-inspection-next="'+kind+'"]'),caption=el('[data-inspection-page="'+kind+'"]');
 body.replaceChildren();const n=kind==='clubs'?4:5;
 function row(values){const tr=doc.createElement('tr');for(const value of values){const td=doc.createElement('td');td.textContent=value;td.title=value;tr.append(td)}body.append(tr)}
 if(!page.data){for(let i=0;i<5;i++){const tr=doc.createElement('tr');tr.className='inspection-skeleton';tr.setAttribute('aria-hidden','true');for(let j=0;j<n;j++){const td=doc.createElement('td');const bar=doc.createElement('span');bar.className='app-skeleton-bar';td.append(bar);tr.append(td)}body.append(tr)}}
 else if(!page.data.rows.length){const tr=doc.createElement('tr'),td=doc.createElement('td');tr.className='app-players-empty-row';td.colSpan=n;td.textContent=text('emptyLedger');tr.append(td);body.append(tr)}
 else for(const x of page.data.rows){
  if(kind==='clubs')row([x.name,money(x.balanceCc),money(x.heldCc),money(x.availableCc)]);
  else row([new Intl.DateTimeFormat(doc.documentElement.lang||'en',{dateStyle:'short',timeStyle:'short'}).format(new Date(x.occurredAt*1000)),String(x.purpose),String(x.debit??'—'),String(x.credit??'—'),money(x.amountCc)]);
 }
 prev.disabled=!page.data||(kind==='clubs'?page.data.page<=1:page.history.length===0);next.disabled=!page.data||(kind==='clubs'?page.data.page>=page.data.pages:!page.data.nextCursor);
 caption.textContent=!page.data?'—':kind==='clubs'?page.data.page+' / '+page.data.pages:String(page.history.length+1);
}
async function loadList(kind,direction=0){
 if(!allowed||busy)return;const state=pages[kind],old=state.data,oldHistory=state.history.slice(),current=++token;let path='/api/admin/economy/'+kind;
 if(direction&&old){const q=new URLSearchParams();if(kind==='clubs')q.set('page',String(old.page+direction));else{const cursor=direction>0?old.nextCursor:state.history[state.history.length-1];if(cursor)q.set('cursor',cursor);if(direction>0)state.history.push(state.cursor??null);else state.history.pop();state.cursor=cursor}q.set('checkpoint',old.checkpoint);if(kind==='ledger'&&!q.has('cursor'))path+='?checkpoint='+old.checkpoint;else path+='?'+q.toString()}
 const msg=el('[data-inspection-list-status="'+kind+'"]');busy=true;sync();msg.textContent=text('checking');
 try{const data=await economyRequest(path);if(current!==token)return;state.data=data;renderList(kind);msg.textContent=''}
 catch(e){if(current===token){state.data=null;state.history=oldHistory;renderList(kind);msg.textContent=text(e.status===409?'stale':e.status===403||e.status===401?'denied':'failed');if(e.status===403||e.status===401){allowed=false;clear();content.hidden=true;showAccess(e.status!==401,false);setStatus('denied')}}}
 finally{if(current===token){busy=false;sync();renderList(kind);const active=el('[data-inspection-tab][aria-selected="true"]')?.dataset.inspectionTab;if(active!==kind&&['clubs','ledger'].includes(active)&&!pages[active].data)void loadList(active)}}
}
function paintPaydayControls(){
 const start=summary?.rewards?.rows?.[0]?.season;
 const last=Math.max(1,(summary?.world?.seasonNumber??0)-1);
 for(const {bar,prev,next,caption} of paydayControls.values()){
  bar.hidden=last===1;
  prev.textContent=text('previous');next.textContent=text('next');
  caption.textContent=start?text('season')+' '+start+' – '+(start+1):'—';
  prev.disabled=busy||!allowed||!start||start<=1;
  next.disabled=busy||!allowed||!start||start>=last;
 }
}
async function loadPaydayWindow(direction){
 if(!allowed||busy||!summary)return;
 const start=summary.rewards?.rows?.[0]?.season,last=Math.max(1,summary.world.seasonNumber-1);
 if(!Number.isSafeInteger(start))return;
 const target=Math.min(last,Math.max(1,start+direction*2));
 if(target===start)return;
 const current=++token;busy=true;sync();paintPaydayControls();
 try{
  const fresh=await economyRequest('/api/admin/economy/summary?season='+target);
  if(current!==token)return;
  if(!matchingEconomySnapshots(summary,fresh)||fresh.world.generation!==summary.world.generation||fresh.world.revision!==summary.world.revision)throw staleEconomy();
  summary=fresh;renderEconomy();setStatus('');
 }catch(e){if(current===token){
  if(e.status===401||e.status===403){allowed=false;clear();content.hidden=true;showAccess(e.status!==401,false);setStatus('denied')}
  else setStatus(e.status===409?'stale':'failed');
 }}
 finally{if(current===token){busy=false;sync();paintPaydayControls()}}
}
function renderEconomy(){
 if(!summary)return;
 const account=k=>summary.accounts.find(a=>a.kind===k),reserve=account('PLATFORM_RESERVE'),clubs=account('CLUB_TREASURY'),wallet=account('USER_WALLET'),issuance=account('ISSUANCE_CONTROL');
 world(summary.world);el('[data-inspection-policy]').textContent=text(summary.status)+' · '+text('policy')+': '+(summary.policyVersion??'—');
 setValue('circulation',money(circulatingCc(summary,clubs,wallet)));setValue('treasuries',money(clubs?.balanceCc));setValue('walletTotal',money(wallet?.balanceCc));setValue('netIssued',money(issuance?.balanceCc==null?null:-BigInt(issuance.balanceCc)));
 setValue('walletHeld',money(wallet?.heldCc));setValue('walletAvailable',money(wallet?.availableCc));
 const report=reconciliation?.report;
 setValue('stock',money(reconciliation?.status==='uninitialized'?null:report?.stockCc));
 for(const k of ['accountCount','invalidTransactions','invalidBalances','invalidHolds'])setValue(k,number(report?.[k]));
 const payday=summary.nextPayday;
 setValue('nextPayday',payday?text('season')+' '+number(payday.season)+' · '+text('day')+' '+number(payday.day)+' · '+text(payday.status):text('not_scheduled'));
 setValue('genesisStatus',summary.genesis?text(summary.genesis.status):'—');
 setValue('plannedGenesis',money(summary.genesis?.plannedCc));setValue('issuedGenesis',money(summary.genesis?.issuedCc));
 setValue('clubCapital',money(summary.genesis?.clubCapitalCc));setValue('fundedClubs',summary.genesis?.fundedClubs==null?'—':number(summary.genesis.fundedClubs)+' / 320');
 setValue('plannedFreeReserve',money(summary.genesis?.plannedFreeReserveCc));setValue('reserveBalance',money(reserve?.balanceCc));
 setValue('reserveHeld',money(reserve?.heldCc));setValue('reserveAvailable',money(reserve?.availableCc));
 setValue('domainReconciliation',reconciliation?.domainStatus?text(reconciliation.domainStatus):'—');
 for(const kind of ['rewards','payroll']){
  const rows=summary[kind]?.rows||[];
  const cells=all('.inspection-rehearsal-'+kind+' tbody tr');
  for(let i=0;i<cells.length;i++){
   const row=rows[i],slot=Math.floor(i/2)+1,day=i%2?56:28;
   cells[i].cells[0].textContent=row?String(row.season):'—';
   cells[i].cells[1].textContent=row?String(row.day):String(day);
   for(const node of cells[i].querySelectorAll('[data-inspection-value]')){
    const key=node.dataset.inspectionValue.slice((kind+'-'+slot+'-'+day+'-').length);
    const value=row?.[key];
    node.textContent=value==null?'—':key==='status'?text(value):key.endsWith('Clubs')?number(value)+' / 320':money(value);
    node.title=node.textContent;
   }
  }
 }
 paintPaydayControls();
 setValue('clubCount',number(clubs?.count));setValue('walletCount',number(wallet?.count));setValue('held',money(clubs?.heldCc));setValue('available',money(clubs?.availableCc));setValue('transactions',number(summary.transactionCount));
 el('[data-inspection-reconciliation]').textContent=!reconciliation?'—':reconciliation.status==='uninitialized'?text('uninitialized'):text(reconciliation.report.ok?'integrityOK':'integrityError');
}
const tableGroups={sporting:['seasons','season_calendars','season_draws','season_day_outcomes','season_knockout_ties','season_admin_events','season_domestic_stages','season_archives','season_archive_summaries','season_match_slots','season_knockout_match_slots','season_lineup_day_outcomes','season_zero_approvals','season_two_approvals','match_lineup_result_receipts','public_match_numbers'],players:['generated_players','player_portrait_profiles','player_market_values','player_generation_drafts'],contracts:['player_signed_contracts','player_agent_mandates'],economy:['economic_accounts','economic_control','economic_transactions','economic_entries','economic_holds','economic_hold_releases']};
function renderPreview(){
 const blockers=el('[data-inspection-blockers]'),dialog=el('[data-inspection-blockers-dialog]'),button=el('[data-inspection-show-blockers]');blockers.replaceChildren();
 for(const [scope,tables] of Object.entries(tableGroups)){
  const values=tables.map(t=>preview?.counts[t]);el('[data-inspection-count="'+scope+'"]').textContent=preview?.scopes.includes(scope)&&values.every(v=>typeof v==='number')?number(values.reduce((sum,v)=>sum+v,0)):'—';
 }
 for(const key of preview?.blockers||[]){const li=doc.createElement('li');li.textContent=text(key);blockers.append(li)}
 button.disabled=!blockers.children.length;
 if(button.disabled&&dialog.open)dialog.close();
 if(preview)world(preview.world);
}
function clear(){for(const page of Object.values(pages)){page.data=null;page.history=[];page.cursor=null}if(mode==='economy'){for(const kind of ['clubs','ledger']){renderList(kind);el('[data-inspection-list-status="'+kind+'"]').textContent=''}}summary=null;reconciliation=null;preview=null;evidenceExported=false;world(null);paintPaydayControls();all('[data-inspection-value]').forEach(n=>{n.textContent='—';n.removeAttribute('title')});if(mode==='reset')renderPreview();else{el('[data-inspection-policy]').textContent='—';el('[data-inspection-reconciliation]').textContent='—'}}
async function load(){
 const current=++token;let granted=false;busy=true;allowed=false;clear();sync();setStatus('checking');
 try{const permissions=await request('/api/player/permissions');if(current!==token)return;const p=permissions.permissions||[],base=p.includes('admin.access')&&p.includes('admin.world.read');if(!base){showAccess(false,false);content.hidden=true;setStatus('denied');return}
 const grants=await request('/api/admin/inspection/access');if(current!==token)return;
 if(grants[mode]!==true){showAccess(true,false);content.hidden=true;setStatus('denied');return}
 granted=true;showAccess(true,true);content.hidden=false;
 if(mode==='economy'){
  const fresh=await economyRequest('/api/admin/economy/summary');if(current!==token)return;
  const proof=await economyRequest('/api/admin/economy/reconciliation');if(current!==token)return;
  if(!matchingEconomySnapshots(fresh,proof))throw staleEconomy();
  summary=fresh;reconciliation=proof;renderEconomy();
 }
 else {await request('/api/admin/reset/options');const w=await request('/api/admin/world');if(current!==token)return;world(w.world);renderPreview()}
 allowed=true;content.hidden=false;setStatus('');const active=el('[data-inspection-tab][aria-selected="true"]')?.dataset.inspectionTab;if(active&&['clubs','ledger'].includes(active)){busy=false;void loadList(active);}
 }catch(e){if(current===token){clear();const denied=e.status===401||e.status===403;content.hidden=denied||!granted;if(denied)showAccess(e.status!==401,false);else{host.dataset.adminAccess=granted?'granted':'unavailable';host.hidden=false}setStatus(denied?'denied':e.status===409?'stale':'failed')}}
 finally{if(current===token){busy=false;sync()}}
}
async function runPreview(){if(!allowed||busy)return;const current=++token;busy=true;preview=null;evidenceExported=false;renderPreview();sync();setStatus('checking');
 try{const session=await request('/api/admin/session');const scopes=all('[data-inspection-scope]:checked').map(n=>n.value);const data=await request('/api/admin/reset/preview',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({scopes})});if(current!==token)return;preview=data;renderPreview();setStatus('')}
 catch(e){if(current===token){setStatus(e.status===401||e.status===403?'denied':'failed');if(e.status===401||e.status===403){allowed=false;clear();content.hidden=true;showAccess(e.status!==401,false)}}}
 finally{if(current===token){busy=false;sync()}}
}
function exportEvidence(value,name){
 const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
 const a=doc.createElement('a');a.href=url;a.download=name;doc.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function confirmSportingReset(){
 if(!allowed||busy||preview?.executable!==true||!preview.retainedEvidence)return;
 const p=preview;
 if(!evidenceExported){exportEvidence(p.retainedEvidence,'retained-before-reset-'+p.world.generation+'.json');evidenceExported=true;setStatus('saveEvidence');sync();return}
 if(window.prompt(text('resetPrompt')+'\n'+text('players')+': '+p.retainedEvidence.players.length+' · '+p.assignedLicenses+' licenses')!==p.confirmation)return;
 const current=++token;busy=true;sync();setStatus('checking');
 try{
  const session=await request('/api/admin/session');if(current!==token)return;
  const result=await request('/api/admin/world/reset',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken,'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({expectedGeneration:p.world.generation,expectedRevision:p.world.revision,confirmation:p.confirmation,expiresAt:p.expiresAt,previewToken:p.previewToken})});
  if(current!==token)return;
  const w=result.world;if(!result.operationId||w?.seasonNumber!==0||w.day!==0||w.revision!==0||w.phase!=='unstarted'||w.generation===p.world.generation)throw Error('invalid reset receipt');
  exportEvidence({sourceDigest:p.retainedEvidence.digest,...result},'sporting-reset-receipt-'+result.operationId+'.json');
  preview=null;evidenceExported=false;renderPreview();world(w);setStatus('resetDone');window.dispatchEvent(new Event('fa:world-invalidated'));
 }catch(e){if(current===token){preview=null;evidenceExported=false;renderPreview();setStatus(e.status===409?'stale':e.status===401||e.status===403?'denied':'failed');if(e.status===401||e.status===403){allowed=false;clear();content.hidden=true;showAccess(e.status!==401,false)}}}
 finally{if(current===token){busy=false;sync()}}
}
el('[data-inspection-copy="confirm"]')?.addEventListener('click',()=>void confirmSportingReset());
for(const kind of ['clubs','ledger']){el('[data-inspection-prev="'+kind+'"]')?.addEventListener('click',()=>void loadList(kind,-1));el('[data-inspection-next="'+kind+'"]')?.addEventListener('click',()=>void loadList(kind,1))}
// The generated four-row tables remain fixed; reuse their slots for each
// bounded window. Mount existing-style paging controls before loading data.
if(mode==='economy')for(const kind of ['rewards','payroll']){
 const table=el('.inspection-rehearsal-'+kind);if(!table)continue;
 const bar=doc.createElement('div');bar.className='app-players-pagination inspection-pagination';bar.hidden=true;
 const prev=doc.createElement('button'),next=doc.createElement('button'),caption=doc.createElement('span');
 for(const b of [prev,next]){b.type='button';b.className='app-players-page-button';b.disabled=true;}
 prev.textContent=text('previous');next.textContent=text('next');
 caption.className='app-players-page-count';caption.setAttribute('aria-live','polite');caption.textContent='—';
 bar.append(prev,caption,next);table.after(bar);paydayControls.set(kind,{bar,prev,next,caption});
 prev.addEventListener('click',()=>void loadPaydayWindow(-1));next.addEventListener('click',()=>void loadPaydayWindow(1));
}
const tabs=all('[data-inspection-tab]');function activate(tab){for(const b of tabs){const selected=b===tab;b.setAttribute('aria-selected',String(selected));b.classList.toggle('is-active',selected);b.tabIndex=selected?0:-1;doc.getElementById(b.getAttribute('aria-controls')).hidden=!selected}const kind=tab.dataset.inspectionTab;if(allowed&&!busy&&['clubs','ledger'].includes(kind)&&!pages[kind].data)void loadList(kind)}
tabs.forEach((b,i)=>{b.addEventListener('click',()=>activate(b));b.addEventListener('keydown',e=>{const target=e.key==='ArrowRight'?tabs[(i+1)%tabs.length]:e.key==='ArrowLeft'?tabs[(i+tabs.length-1)%tabs.length]:e.key==='Home'?tabs[0]:e.key==='End'?tabs[tabs.length-1]:null;if(target){e.preventDefault();activate(target);target.focus()}})});
all('[data-inspection-scope]').forEach(n=>n.addEventListener('change',()=>{preview=null;evidenceExported=false;renderPreview();sync()}));el('[data-inspection-preview]')?.addEventListener('click',()=>void runPreview());el('[data-inspection-refresh]').addEventListener('click',()=>void load());
el('[data-inspection-show-blockers]')?.addEventListener('click',()=>{if(allowed&&preview?.blockers.length)el('[data-inspection-blockers-dialog]').showModal()});
new MutationObserver(()=>{translate();setStatus(statusKey);if(mode==='economy'){renderEconomy();for(const kind of ['clubs','ledger'])renderList(kind)}else renderPreview()}).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('pagehide',()=>{++token;allowed=false;clear();content.hidden=true;host.hidden=true});
window.addEventListener('pageshow',e=>{if(e.persisted)void load()});
void load();
})();
