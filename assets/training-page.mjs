/** D13-I04/I05 Group and Individual views. No POST or browser persistence until shared I06 Save
 * and assisted conflict handling. The server alone determines permission. */
import {PERMANENT_GROUPS,trainingSubview,createTrainingDraft,groupDraftDirty,editGroupDraft,trainingGroupRows,individualChoices,editIndividualDraft,individualKey,trainingIndividualRows,nextIndividualSort} from './training-group-model.mjs';
import './routes-registry.js';
const host=document.getElementById('training-page');
const locale=()=>['en','de','es','fr','it'].includes(document.documentElement.lang)?document.documentElement.lang:'en';
const keys=['title','group','individual','next','readonly','loading','nationality','player','positions','age','newGroup','rename','delete','move','empty','unavailable','denied','auth','reconcile','reload','groups','unsaved','discard','confirm','name','cancel','invalid','pending','notScheduled','frozen','season','day','applies','individualPending','program','general','department','technical','mental_tactical','physical','goalkeeping'];
const values={
 en:['Training','Group','Individual','Next training session:','Read only','Loading training…','Nationality','Player','Positions','Age','New group','Rename','Delete','Move','No players','Training unavailable.','Access denied.','Sign in to access Training.','Training configuration requires reconciliation.','Reload','groups','Unsaved changes — Save interface is not yet available.','Discard','Discard unsaved changes?','Group name','Cancel','Invalid group change.','Pending next season','Not scheduled','Frozen','Season','Day','Changes apply from','Individual Training is not yet available in this draft.','Program','General','Department','Technical','Mental / tactical','Physical','Goalkeeping'],
 it:['Allenamento','Gruppo','Individuale','Prossima sessione di allenamento:','Sola lettura','Caricamento allenamento…','Nazionalità','Giocatore','Posizioni','Età','Nuovo gruppo','Rinomina','Elimina','Sposta','Nessun giocatore','Allenamento non disponibile.','Accesso negato.','Accedi per visualizzare gli allenamenti.','La configurazione richiede la riconciliazione.','Ricarica','gruppi','Modifiche non salvate — salvataggio non ancora disponibile.','Annulla modifiche','Annullare le modifiche non salvate?','Nome del gruppo','Annulla','Modifica del gruppo non valida.','In attesa della prossima stagione','Non programmata','Congelata','Stagione','Giorno','Modifiche applicabili da','Allenamento individuale non ancora disponibile in questa bozza.','Programma','Generale','Reparto','Tecnico','Mentale / tattico','Fisico','Portieri'],
 de:['Training','Gruppe','Individuell','Nächste Trainingseinheit:','Nur lesen','Training wird geladen…','Nationalität','Spieler','Positionen','Alter','Neue Gruppe','Umbenennen','Löschen','Verschieben','Keine Spieler','Training nicht verfügbar.','Zugriff verweigert.','Melde dich für das Training an.','Trainingskonfiguration muss abgeglichen werden.','Neu laden','Gruppen','Ungespeicherte Änderungen — Speichern noch nicht verfügbar.','Verwerfen','Ungespeicherte Änderungen verwerfen?','Gruppenname','Abbrechen','Ungültige Gruppenänderung.','Nächste Saison ausstehend','Nicht geplant','Gesperrt','Saison','Tag','Änderungen gelten ab','Einzeltraining in diesem Entwurf noch nicht verfügbar.','Programm','Allgemein','Mannschaftsteil','Technik','Mental / taktisch','Physis','Torwart'],
 es:['Entrenamiento','Grupo','Individual','Próxima sesión de entrenamiento:','Solo lectura','Cargando entrenamiento…','Nacionalidad','Jugador','Posiciones','Edad','Nuevo grupo','Renombrar','Eliminar','Mover','Sin jugadores','Entrenamiento no disponible.','Acceso denegado.','Inicia sesión para acceder al entrenamiento.','La configuración requiere reconciliación.','Recargar','grupos','Cambios sin guardar — guardado aún no disponible.','Descartar','¿Descartar cambios sin guardar?','Nombre del grupo','Cancelar','Cambio de grupo no válido.','Pendiente de la próxima temporada','No programada','Bloqueada','Temporada','Día','Cambios aplicables desde','Entrenamiento individual aún no disponible en este borrador.','Programa','General','Departamento','Técnico','Mental / táctico','Físico','Portería'],
 fr:['Entraînement','Groupe','Individuel','Prochaine séance :','Lecture seule','Chargement de l’entraînement…','Nationalité','Joueur','Postes','Âge','Nouveau groupe','Renommer','Supprimer','Déplacer','Aucun joueur','Entraînement indisponible.','Accès refusé.','Connectez-vous pour accéder à l’entraînement.','La configuration nécessite une réconciliation.','Recharger','groupes','Modifications non enregistrées — sauvegarde pas encore disponible.','Annuler les modifications','Annuler les modifications non enregistrées ?','Nom du groupe','Annuler','Modification de groupe invalide.','En attente de la prochaine saison','Non programmée','Verrouillée','Saison','Jour','Modifications applicables à partir de','Entraînement individuel pas encore disponible dans ce brouillon.','Programme','Général','Secteur','Technique','Mental / tactique','Physique','Gardien']
};
const labels={en:['Goalkeepers','Defenders','Midfielders','Forwards'],it:['Portieri','Difensori','Centrocampisti','Attaccanti'],de:['Torhüter','Verteidiger','Mittelfeldspieler','Stürmer'],es:['Porteros','Defensas','Centrocampistas','Delanteros'],fr:['Gardiens','Défenseurs','Milieux','Attaquants']};
const w=key=>values[locale()][keys.indexOf(key)]??key;
const individualWords={en:['Individual Training','All','Position','Focus','Mental','No matching players'],it:['Allenamento individuale','Tutti','Posizione','Focus','Mentale','Nessun giocatore corrispondente'],de:['Einzeltraining','Alle','Position','Fokus','Mental','Keine passenden Spieler'],es:['Entrenamiento individual','Todos','Posición','Enfoque','Mental','No hay jugadores coincidentes'],fr:['Entraînement individuel','Tous','Poste','Cible','Mental','Aucun joueur correspondant']};
const attributeKeys=['speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial'];
const attributeWords={
 en:'Speed|Strength|Stamina|Agility|Passing|Technique|Dribbling|Shooting|Crossing|Tackling|Marking|Heading|Vision|Positioning|Decisions|Composure|Reflexes|Handling|Goalkeeping positioning|Aerial',
 it:'Velocità|Forza|Resistenza|Agilità|Passaggio|Tecnica|Dribbling|Tiro|Cross|Contrasto|Marcatura|Colpo di testa|Visione|Posizionamento|Decisioni|Freddezza|Riflessi|Presa|Posizionamento portiere|Uscite alte',
 de:'Tempo|Stärke|Ausdauer|Beweglichkeit|Passen|Technik|Dribbling|Schuss|Flanken|Zweikampf|Deckung|Kopfball|Übersicht|Stellungsspiel|Entscheidungen|Ruhe|Reflexe|Fangen|Torwart-Stellungsspiel|Luftraum',
 es:'Velocidad|Fuerza|Resistencia|Agilidad|Pases|Técnica|Regate|Tiro|Centros|Entradas|Marcaje|Cabeceo|Visión|Colocación|Decisiones|Serenidad|Reflejos|Blocaje|Colocación del portero|Juego aéreo',
 fr:'Vitesse|Force|Endurance|Agilité|Passes|Technique|Dribble|Tir|Centres|Tacles|Marquage|Jeu de tête|Vision|Placement|Décisions|Sang-froid|Réflexes|Prise de balle|Placement du gardien|Jeu aérien'
};
const iw=i=>individualWords[locale()][i];
const attrLabel=key=>attributeWords[locale()].split('|')[attributeKeys.indexOf(key)]??key;
const targetLabel=(p,target)=>target.mode==='Position'?iw(2)+' - '+target.position:attrLabel(target.attribute)+' ('+p.attributes[target.attribute]+')';
const groupName=g=>g.permanent?labels[locale()][PERMANENT_GROUPS.indexOf(g.id)]:g.name;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(text,action)=>{const n=el('button','training-control',text);n.type='button';n.onclick=action;return n};
const select=label=>{const n=el('select','training-control');n.setAttribute('aria-label',label);return n};
const option=(value,text)=>{const n=el('option','',text);n.value=value;return n};
if(host)mount();
function mount(){
 const route=window.faRoutesRegistry?.parseRoute(location.pathname);
 const grid=host.querySelector('[data-training-grid]'),status=host.querySelector('[data-training-status]'),toolbar=host.querySelector('[data-training-toolbar]'),sessionLabel=host.querySelector('[data-training-session]'),readOnly=host.querySelector('[data-training-readonly]'),individual=host.querySelector('[data-training-individual]'),draftStatus=host.querySelector('[data-training-draft-status]');
 const clubKey=route?.kind==='club-training'?route.base.split('/').slice(-2).join('-').toUpperCase():null;
 let snapshot=null,base=null,draft=null,controller=null,ticket=0,phase='loading',editor=null,drag=null,suspended=false;
 let filter='all',sort=null,order='desc',individualLifetime=null;
 const dirty=()=>!!base&&!!draft&&groupDraftDirty(base,draft);
 const editable=()=>!suspended&&phase==='ready'&&snapshot?.authority?.canEdit===true;
 function clearPrivate(){individualLifetime?.abort();individualLifetime=null;snapshot=null;base=null;draft=null;editor=null;drag=null;grid.replaceChildren();toolbar.replaceChildren();draftStatus.replaceChildren();draftStatus.hidden=true;individual.replaceChildren();readOnly.hidden=true;sessionLabel.textContent='—';window.fcClubTrainingNavigation?.clear()}
 function localized(){
  for(const node of host.querySelectorAll('[data-training-label]'))if(node!==status)node.textContent=w(node.dataset.trainingLabel);
  for(const node of host.querySelectorAll('[data-individual-heading]'))node.textContent=iw(0);
  for(const node of host.querySelectorAll('[data-training-group-label]'))node.textContent=labels[locale()][PERMANENT_GROUPS.indexOf(node.dataset.trainingGroupLabel)];
 }
 function updateTabs(){
  let view=trainingSubview(location.search);const params=new URLSearchParams(location.search);
  if(params.has('view')&&(!['group','individual'].includes(params.get('view'))||params.getAll('view').length!==1)){params.set('view','group');history.replaceState(history.state,'',location.pathname+'?'+params);view='group'}
  for(const link of host.querySelectorAll('[data-training-view]')){
   const p=new URLSearchParams(location.search);p.set('view',link.dataset.trainingView);link.href=location.pathname+'?'+p;
   const active=view===link.dataset.trainingView;link.classList.toggle('is-active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  grid.hidden=view!=='group';toolbar.hidden=view!=='group';individual.hidden=view!=='individual';
  return view;
 }
 function sessionText(s){
  if(!s)return '—';
  const date=d=>d?w('season')+' '+d.season+' · '+w('day')+' '+d.day:'—';
  if(s.status==='unavailable')return w('unavailable');
  if(s.status==='not_scheduled')return w('notScheduled');
  if(s.status==='pending_next_season')return w('pending');
  if(s.status==='frozen')return date(s.nextSession)+' · '+w('frozen')+' · '+w('applies')+' '+(s.changesApplyFrom?date(s.changesApplyFrom):w('pending'));
  return date(s.nextSession);
 }
 function apply(action){
  try{draft=editGroupDraft(draft,action,snapshot.catalog.programs,editable());editor=null;render();
   if(action.type==='move')grid.querySelector('[data-player-id="'+action.playerId+'"] select')?.focus({preventScroll:true});
  }catch{status.textContent=w('invalid')}
 }
 function render(){
  localized();const view=updateTabs();
  if(phase==='loading'){status.textContent=w('loading');return}
  individualLifetime?.abort();individualLifetime=null;
  grid.setAttribute('aria-busy','false');grid.replaceChildren();toolbar.replaceChildren();individual.replaceChildren();individual.setAttribute('aria-busy','false');
  status.textContent=phase==='ready'?'':w(phase);
  if(phase!=='ready'){if(phase!=='denied'&&phase!=='auth')status.append(' ',button(w('reload'),()=>void load()));else if(phase==='auth'){const a=el('a','app-link',w('auth'));a.href='/account/login';status.replaceChildren(a)}return}
  sessionLabel.textContent=sessionText(snapshot.session);readOnly.hidden=snapshot.authority.canEdit===true;
  if(view==='individual')renderIndividual();
  toolbar.append(el('span','training-group-count',draft.groups.length+' / 8 '+w('groups')));
  if(editable()&&draft.groups.length<8)toolbar.append(button(w('newGroup'),()=>{editor={type:'create',groupId:'custom-'+crypto.randomUUID(),name:''};render();host.querySelector('[data-training-name-input]')?.focus()}));
  if(editor?.type==='create'&&editable())toolbar.append(nameEditor(editor));
  if(view==='group')for(const entry of trainingGroupRows(draft,snapshot.roster,locale()))grid.append(groupCard(entry));
  draftStatus.hidden=!dirty();draftStatus.replaceChildren();
  if(dirty())draftStatus.append(w('unsaved')+' ',button(w('discard'),()=>{if(confirm(w('confirm')))void load()}));
 }
 function renderIndividual(){
  individualLifetime=new AbortController();const signal=individualLifetime.signal;
  const controls=el('div','training-individual-toolbar'),picker=select(iw(0));picker.dataset.trainingIndividualFilter='';
  for(const [key,label] of [['all',iw(1)],['Position',iw(2)],['Focus',iw(3)]])picker.append(option(key,label));
  picker.value=filter;picker.onchange=()=>{filter=picker.value;render();individual.querySelector('[data-training-individual-filter]')?.focus({preventScroll:true})};
  controls.append(picker);individual.append(controls);
  const table=el('table','training-table training-individual-table');table.setAttribute('aria-label',iw(0));
  const head=el('thead'),header=el('tr');
  for(const [key,label,cls] of [['nationality',w('nationality'),'training-flag-col'],['name',w('player'),''],['positions',w('positions'),'training-positions-col'],['age',w('age'),'training-age-col'],['individual',iw(0),'training-target-col']]){
   const th=el('th',cls);th.scope='col';
   if(key==='individual'){th.textContent=label}else{
    th.setAttribute('aria-sort',sort===key?(order==='desc'?'descending':'ascending'):'none');
    const control=button(key==='nationality'?'⚑':label,()=>{({sort,order}=nextIndividualSort(sort,order,key));render();individual.querySelector('[data-individual-sort="'+key+'"]')?.focus({preventScroll:true})});
    control.className='training-sort';control.dataset.individualSort=key;control.setAttribute('aria-label',label);
    if(sort===key)control.append(el('span','training-sort-indicator',order==='desc'?' ↓':' ↑'));th.append(control);
   }header.append(th);
  }
  head.append(header);const tbody=el('tbody');
  for(const {player:p,individual:target} of trainingIndividualRows(draft,snapshot.roster,filter,sort??'positions',order)){
   const row=el('tr');row.dataset.individualPlayer=String(p.id);
   const flagCell=el('td','training-flag-col'),flagCode=window.fcPlayersNationality?.flags?.[p.nationality];
   if(flagCode){const img=el('img');img.src='/assets/flags/'+flagCode+'.svg';img.alt=window.fcPlayersNationality.name(p.nationality);img.title=img.alt;flagCell.append(img)}else flagCell.textContent=p.nationality;
   const playerCell=el('td'),link=el('a','',p.displayName);link.href='/players/'+p.id;playerCell.append(link);
   const targetCell=el('td','training-target-col');
   if(editable()&&typeof window.fcBindCompetitionMenu==='function'){
    const wrapper=el('div','language-control training-individual-control'),trigger=el('button','language-trigger training-individual-trigger'),menu=el('div','language-menu training-individual-menu');
    trigger.type='button';trigger.dataset.individualTrigger=String(p.id);trigger.id='training-individual-trigger-'+p.id;trigger.value=individualKey(target);
    trigger.setAttribute('role','combobox');trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label',iw(0)+' · '+p.displayName);
    menu.id='training-individual-menu-'+p.id;menu.hidden=true;menu.setAttribute('role','listbox');menu.setAttribute('aria-labelledby',trigger.id);trigger.setAttribute('aria-controls',menu.id);
    trigger.append(el('span','training-target-label',targetLabel(p,target)),el('span','training-target-chevron','⌄'));
    const enabled=[];
    for(const group of individualChoices(p)){
     const section=el('div','training-choice-group'),label=group.category==='position'?iw(2):group.category==='mental'?iw(4):w(group.category);
     section.setAttribute('role','group');section.setAttribute('aria-label',label);const heading=el('div','training-choice-heading',label);heading.setAttribute('aria-hidden','true');section.append(heading);
     for(const choice of group.options){
      const label=choice.target.mode==='Position'?choice.target.position:targetLabel(p,choice.target);
      const item=el('div','language-option',label);item.id=menu.id+'-'+choice.key.replace(':','-');item.dataset.menuValue=choice.key;item.setAttribute('role','option');item.setAttribute('aria-selected',String(choice.key===trigger.value));
      if(choice.disabled)item.setAttribute('aria-disabled','true');else enabled.push(item);
      section.append(item);
     }menu.append(section);
    }
    wrapper.append(trigger,menu);targetCell.append(wrapper);
    window.fcBindCompetitionMenu(trigger,menu,enabled,key=>{
     try{draft=editIndividualDraft(draft,p,key,editable());render();queueMicrotask(()=>individual.querySelector('[data-individual-trigger="'+p.id+'"]')?.focus({preventScroll:true}))}catch{status.textContent=w('invalid')}
    },wrapper,{signal,fitViewport:true,boundary:document.querySelector('.fc-shell-content-scroll')});
   }else targetCell.textContent=targetLabel(p,target);
   row.append(flagCell,playerCell,el('td','training-positions-col',[p.primaryPosition,...p.secondaryPositions].join(', ')),el('td','training-age-col',String(p.age)),targetCell);tbody.append(row);
  }
  if(!tbody.children.length){const row=el('tr'),td=el('td','training-empty',iw(5));td.colSpan=5;row.append(td);tbody.append(row)}
  table.append(head,tbody);individual.append(table);
 }
 function nameEditor(info){
  const form=el('form','training-name-editor'),input=el('input','training-control');input.dataset.trainingNameInput='';input.value=info.name;input.required=true;input.setAttribute('aria-label',w('name'));
  const submit=el('button','training-control',info.type==='create'?w('newGroup'):w('rename'));submit.type='submit';
  form.append(input,submit,button(w('cancel'),()=>{editor=null;render()}));form.onsubmit=e=>{e.preventDefault();apply({...info,name:input.value})};
  form.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();editor=null;render()}});return form;
 }
 function programHelp(selected,group){
  const wrapper=el('div','training-help'),popup=el('div','training-help-popup',selected?.targetType==='natural_position'?w('positions'):(selected?.attributes||[]).join(', '));
  popup.hidden=true;popup.id='training-program-help-'+group.id;popup.setAttribute('role','tooltip');
  const control=button('ⓘ',()=>{popup.hidden=!popup.hidden;control.setAttribute('aria-expanded',String(!popup.hidden))});
  control.setAttribute('aria-label',w('program')+' · '+groupName(group));control.setAttribute('aria-expanded','false');control.setAttribute('aria-controls',popup.id);
  wrapper.addEventListener('keydown',e=>{if(e.key==='Escape'){popup.hidden=true;control.setAttribute('aria-expanded','false');control.focus()}});
  wrapper.append(control,popup);return wrapper;
 }
 function groupCard({group,players}){
  const card=el('section','training-group');card.dataset.trainingGroup=group.id;
  const head=el('div','training-group-head');head.append(el('h2','',groupName(group)),el('span','training-group-count',String(players.length)));
  if(editable()&&!group.permanent&&!players.length)head.append(button(w('rename'),()=>{editor={type:'rename',groupId:group.id,name:group.name};render();host.querySelector('[data-training-name-input]')?.focus()}),button(w('delete'),()=>apply({type:'delete',groupId:group.id})));
  card.append(head);
  if(editor?.type==='rename'&&editor.groupId===group.id&&editable())card.append(nameEditor(editor));
  const program=el('div','training-program'),selected=snapshot.catalog.programs.find(p=>p.id===group.program);
  if(editable()){
   const control=select(w('program')+' · '+groupName(group));
   for(const category of ['general','department','technical','mental_tactical','physical','goalkeeping']){
    const opt=el('optgroup');opt.label=w(category);
    for(const p of snapshot.catalog.programs.filter(p=>p.category===category))opt.append(option(p.id,p.id));
    if(opt.children.length)control.append(opt);
   }
   control.value=group.program;control.onchange=()=>apply({type:'program',groupId:group.id,program:control.value});program.append(control);
  }else program.append(el('span','training-program-value',group.program));
  program.append(programHelp(selected,group));card.append(program);
  const table=el('table','training-table');table.setAttribute('aria-label',groupName(group));const tr=el('tr');
  const cols=[['training-grip-col','move'],['training-flag-col','nationality'],['','player'],['training-positions-col','positions'],['training-age-col','age'],['training-move-col','move']];
  for(const [cls,key] of cols){
   const th=el('th',cls);th.scope='col';
   if(cls==='training-flag-col'||cls==='training-grip-col')th.append(el('span','sr-only',w(key)));
   else if(cls!=='training-move-col'||editable())th.textContent=w(key);
   tr.append(th);
  }
  const thead=el('thead');thead.append(tr);const tbody=el('tbody');
  for(const p of players){
   const row=el('tr');row.dataset.playerId=String(p.id);const gripCell=el('td','training-grip-col');
   if(editable()){
    const grip=el('span','training-grip','⠿');grip.setAttribute('aria-hidden','true');grip.draggable=true;grip.addEventListener('dragstart',e=>{drag=p.id;e.dataTransfer.setData('text/plain',String(p.id));e.dataTransfer.effectAllowed='move'});grip.addEventListener('dragend',clearDrag);
    grip.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;drag=p.id;grip.setPointerCapture(e.pointerId)});
    grip.addEventListener('pointermove',e=>{if(drag!==p.id||e.pointerType==='mouse')return;const pane=document.querySelector('.fc-shell-content-scroll');if(pane){const box=pane.getBoundingClientRect();if(e.clientY<box.top+40)pane.scrollBy(0,-16);else if(e.clientY>box.bottom-40)pane.scrollBy(0,16)}highlight(document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-training-group]'))});
    grip.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')return;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-training-group]');const id=drag;clearDrag();if(target&&id!==null)apply({type:'move',playerId:id,groupId:target.dataset.trainingGroup})});grip.addEventListener('pointercancel',clearDrag);gripCell.append(grip);
   }
   const flagCell=el('td','training-flag-col'),flagCode=window.fcPlayersNationality?.flags?.[p.nationality];
   if(flagCode){const img=el('img');img.src='/assets/flags/'+flagCode+'.svg';img.alt=window.fcPlayersNationality.name(p.nationality);img.title=img.alt;flagCell.append(img)}else flagCell.textContent=p.nationality;
   const playerCell=el('td'),a=el('a','',p.displayName);a.href='/players/'+p.id;playerCell.append(a);
   row.append(gripCell,flagCell,playerCell,el('td','training-positions-col',[p.primaryPosition,...p.secondaryPositions].join(', ')),el('td','training-age-col',String(p.age)));
   const moveCell=el('td','training-move-col');
   if(editable()){
    const move=select(w('move')+' '+p.displayName);move.append(option('',w('move')));
    for(const g of draft.groups)if(g.id!==group.id)move.append(option(g.id,groupName(g)));
    move.onchange=()=>{if(move.value)apply({type:'move',playerId:p.id,groupId:move.value})};moveCell.append(move);
   }row.append(moveCell);tbody.append(row);
  }
  if(!players.length){const row=el('tr'),td=el('td','training-empty',w('empty'));td.colSpan=cols.length;row.append(td);tbody.append(row)}
  table.append(thead,tbody);card.append(table);
  if(editable()){
   card.addEventListener('dragover',e=>{if(drag!==null){e.preventDefault();highlight(card)}});
   card.addEventListener('drop',e=>{if(drag===null)return;e.preventDefault();const id=drag;clearDrag();apply({type:'move',playerId:id,groupId:group.id})});
  }return card;
 }
 function highlight(target){for(const node of grid.querySelectorAll('[data-training-group]'))node.classList.toggle('is-drop-target',node===target)}
 function clearDrag(){drag=null;highlight(null)}
 async function load(){
  const mine=++ticket;controller?.abort();controller=new AbortController();const signal=controller.signal;
  if(phase!=='loading')clearPrivate();phase='loading';grid.setAttribute('aria-busy','true');individual.setAttribute('aria-busy','true');render();
  if(!clubKey){phase='unavailable';render();return}
  try{
   const response=await fetch('/api/player/clubs/'+clubKey+'/training',{credentials:'same-origin',cache:'no-store',signal});
   if(mine!==ticket||suspended)return;
   if(!response.ok){phase=response.status===401?'auth':response.status===403?'denied':'unavailable';clearPrivate();render();return}
   const value=await response.json();if(mine!==ticket||suspended)return;
   if(value?.clubKey!==clubKey||value.authority?.canRead!==true||!Array.isArray(value.roster)||value.roster.some(p=>!Array.isArray(p.secondaryPositions)||typeof p.nationality!=='string'||!Number.isSafeInteger(p.age)))throw Error('invalid authorization');
   window.fcClubTrainingNavigation?.accept(value);
   if(value.configuration?.status==='reconciliation_required'){phase='reconcile';clearPrivate();window.fcClubTrainingNavigation?.accept(value);render();return}
   const nextBase=createTrainingDraft(value);
   const eligible=new Map(value.roster.map(p=>[p.id,individualChoices(p).flatMap(g=>g.options)]));
   if(nextBase.assignments.some(a=>!eligible.get(a.playerId)?.some(o=>o.key===individualKey(a.individual)&&!o.disabled)))throw Error('invalid committed target');
   base=nextBase;draft=createTrainingDraft(value);snapshot=value;phase='ready';render();
  }catch{if(mine===ticket&&!suspended){clearPrivate();phase='unavailable';render()}}
 }
 host.querySelector('[data-training-tabs]').addEventListener('click',e=>{
  const link=e.target.closest('[data-training-view]');if(!link||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;e.preventDefault();if(link.href!==location.href)history.pushState(history.state,'',link.href);editor=null;render();
 });
 host.addEventListener('click',e=>{for(const popup of host.querySelectorAll('.training-help-popup:not([hidden])'))if(!popup.parentElement.contains(e.target)){popup.hidden=true;popup.previousElementSibling.setAttribute('aria-expanded','false')}});
 window.addEventListener('popstate',()=>{editor=null;render()});
 window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
 window.addEventListener('pagehide',()=>{suspended=true;ticket++;controller?.abort();clearPrivate();phase='loading'});
 window.addEventListener('pageshow',e=>{if(e.persisted){suspended=false;void load()}});
 window.addEventListener('fc:inbox-session-invalidated',()=>{ticket++;controller?.abort();clearPrivate();if(!suspended)void load()});
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 localized();updateTabs();void load();
}
