// #855 Account role controls. Mount into the canonical static Account host
// after shell reconciliation (#896/#898). No private storage or auto polling.
const text={
 en:['Club roles','No club role','President','Coach','Effective Coach','Agent','Unavailable','Seasons','Salary per season','Automatic renewal','Yes','No','Invite Coach','Username','Send invitation','Pending invitation','Cancel invitation','Disable automatic renewal','Operation failed. Refresh to check the current status.','Loading…','Refresh','Inactive','Renewal disabled','Expired','No longer valid','Confirm irreversible deactivation?'],
 it:['Incarichi nel club','Nessun incarico','Presidente','Allenatore','Allenatore effettivo','Agente','Non disponibile','Stagioni','Compenso per stagione','Rinnovo automatico','Sì','No','Invita allenatore','Nome utente','Invia invito','Invito in attesa','Annulla invito','Disattiva rinnovo automatico','Operazione non riuscita. Aggiorna per verificare lo stato.','Caricamento…','Aggiorna','Inattivo','Rinnovo disattivato','Scaduto','Non più valido','Confermi la disattivazione irreversibile?'],
 de:['Vereinsrollen','Keine Vereinsrolle','Präsident','Trainer','Amtierender Trainer','Agent','Nicht verfügbar','Saisons','Gehalt pro Saison','Automatische Verlängerung','Ja','Nein','Trainer einladen','Benutzername','Einladung senden','Offene Einladung','Einladung zurückziehen','Automatische Verlängerung deaktivieren','Vorgang fehlgeschlagen. Aktualisiere den Status.','Laden…','Aktualisieren','Inaktiv','Verlängerung deaktiviert','Abgelaufen','Nicht mehr gültig','Unwiderruflich deaktivieren?'],
 es:['Cargos del club','Sin cargo en un club','Presidente','Entrenador','Entrenador en funciones','Agente','No disponible','Temporadas','Salario por temporada','Renovación automática','Sí','No','Invitar entrenador','Nombre de usuario','Enviar invitación','Invitación pendiente','Cancelar invitación','Desactivar renovación automática','La operación ha fallado. Actualiza el estado.','Cargando…','Actualizar','Inactivo','Renovación desactivada','Caducada','Ya no válida','¿Confirmas la desactivación irreversible?'],
 fr:['Fonctions au club','Aucune fonction au club','Président','Entraîneur','Entraîneur en fonction','Agent','Indisponible','Saisons','Salaire par saison','Renouvellement automatique','Oui','Non','Inviter un entraîneur','Nom d’utilisateur','Envoyer l’invitation','Invitation en attente','Annuler l’invitation','Désactiver le renouvellement automatique','Opération impossible. Actualise le statut.','Chargement…','Actualiser','Inactif','Renouvellement désactivé','Expirée','N’est plus valide','Confirmer la désactivation irréversible ?']
};
export function roleAccountControls(model){
 const a=model?.authority;
 if(!a||!Array.isArray(a.capabilities))return {invite:false,cancel:false,optOut:false};
 return {invite:model.canInvite===true&&a.effectivePresident===true&&a.capabilities.includes('coach-appointment'),
  cancel:model.outgoingInvitation?.canCancel===true&&a.effectivePresident===true,
  optOut:model.contract?.canDisableRenewal===true&&(a.formalCoach===true||a.effectivePresident===true)};
}
/** Call on explicit app entry/foreground navigation, never a timer or
 * permissions refresh. Return unavailable distinctly from an empty role. */
export async function recordClubBootstrap(session,fetcher=globalThis.fetch,signal){
 if(session?.clubAuthority?.status!=='available'||session.clubAuthority.formalCoach!==true)return session?.clubAuthority??null;
 const r=await fetcher('/api/player/club-roles/activity',{method:'POST',credentials:'same-origin',cache:'no-store',signal,
  headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:'{}'});
 if(!r.ok)throw Error('Coach activity unavailable');
 return (await r.json()).clubAuthority;
}
export function mountClubRoleAccount(host,{session,language,fetcher=globalThis.fetch,onUnauthorized=()=>{},confirmOptOut=()=>false}){
 const doc=host.ownerDocument,w=()=>text[language()]??text.en;
 let model=null,busy=false,error=false,disposed=false,epoch=0,controller=null;
 const make=(tag,copy,cls)=>{const n=doc.createElement(tag);if(copy!==undefined)n.textContent=copy;if(cls)n.className=cls;return n};
 const request=async(path,body,key)=>{
  const response=await fetcher(path,{credentials:'same-origin',cache:'no-store',signal:controller?.signal,...(body===undefined?{}:{method:'POST',
   headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken,...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(body)})});
  if(!response.ok)throw {status:response.status};return response.json();
 };
 const button=(label,fn)=>{const b=make('button',label,'cta cta-secondary');b.type='button';b.disabled=busy;b.addEventListener('click',fn);return b};
 const money=n=>new Intl.NumberFormat(language()||'en').format(n)+' $CC';
 function render(){
  if(disposed)return;const t=w();host.setAttribute('aria-busy',String(busy));host.replaceChildren(make('h2',t[0]));
  const status=make('p',error?t[18]:busy&&!model?t[19]:'');status.setAttribute('role','status');host.append(status);
  if(!model){if(!busy)host.append(button(t[20],load));return}
  const a=model.authority,c=model.contract,i=model.outgoingInvitation,controls=roleAccountControls(model);
  const roles=[];if(a.formalPresident)roles.push(t[2]);if(a.formalCoach)roles.push(t[3]+(a.coachStatus==='inactive'?' — '+t[21]:''));if(a.effectiveCoach&&!a.formalCoach)roles.push(t[4]);if(model.agentActive)roles.push(t[5]);
  host.append(make('p',a.clubKey?[a.clubKey,...roles].join(' · '):roles.join(' · ')||t[1]));
  const summary=make('dl');
  const term=(k,v)=>summary.append(make('dt',k),make('dd',v));
  if(c){term(t[7],c.startSeason+'–'+c.endSeason);term(t[8],money(c.annualSalaryBase));term(t[9],c.renewalDisabledAt!==null?t[22]:c.autoRenew?t[10]:t[11]);}
  if(i){term(t[15],i.candidateUsername??t[6]);term(t[7],String(i.initialSeasons));term(t[8],money(i.annualSalaryBase));if(i.status!=='pending')term(t[15],i.status==='expired'?t[23]:t[24]);}
  if(c||i)host.append(summary);
  if(controls.optOut)host.append(button(t[17],()=>{if(confirmOptOut(t[25]))void mutate('/api/player/club-roles/contracts/'+c.id+'/disable-renewal',{expectedVersion:c.version})}));
  if(controls.cancel)host.append(button(t[16],()=>void mutate('/api/player/club-roles/invitations/'+i.id+'/cancel',{},globalThis.crypto.randomUUID())));
  if(controls.invite){
   const form=make('form');form.append(make('h3',t[12]));
   const field=(label,input)=>{const l=make('label',label);l.append(input);form.append(l);input.disabled=busy;return input};
   const user=make('input');user.required=true;user.minLength=3;user.maxLength=24;user.pattern='[A-Za-z0-9_]{3,24}';field(t[13],user);
   const seasons=make('input');seasons.type='number';seasons.min='1';seasons.max='3';seasons.step='1';seasons.value='1';seasons.required=true;field(t[7],seasons);
   const salary=make('input');salary.type='number';salary.min='0';salary.max='1000000000000';salary.step='1';salary.value='0';salary.required=true;field(t[8],salary);
   const renew=make('input');renew.type='checkbox';field(t[9],renew);
   const submit=make('button',t[14],'cta cta-primary');submit.type='submit';submit.disabled=busy;form.append(submit);
   form.addEventListener('submit',event=>{event.preventDefault();if(busy)return;void mutate('/api/player/club-roles/invitations',{clubKey:a.clubKey,username:user.value,terms:{initialSeasons:Number(seasons.value),annualSalaryBase:Number(salary.value),autoRenew:renew.checked}},globalThis.crypto.randomUUID())});host.append(form);
  }
  host.append(button(t[20],load));
 }
 async function run(action){
  if(disposed||busy)return;busy=true;error=false;controller?.abort();controller=new AbortController();const ticket=++epoch;render();
  try{await action();const value=await request('/api/player/club-roles');if(ticket!==epoch||disposed)return;model=value}
  catch(e){if(ticket!==epoch||disposed)return;model=null;error=true;if(e?.status===401)onUnauthorized()}
  finally{if(ticket===epoch&&!disposed){busy=false;render()}}
 }
 const load=()=>run(async()=>{});
 const mutate=(path,body,key)=>run(()=>request(path,body,key));
 void load();
 return {refresh:load,render,dispose(){disposed=true;epoch++;controller?.abort();model=null;host.replaceChildren()}};
}
