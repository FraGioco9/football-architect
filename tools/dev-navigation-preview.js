// Served only by the loopback development shell. Fixture state never enters a session.
(()=>{
 const options=['Default','Guest','No roles','President','Coach','Agent','President + Coach','President + Agent','Coach + Agent','President + Coach + Agent'];
 const translations={
  en:['Navigation preview','Distinct human Coach','Default','Guest','No roles','President','Coach','Agent'],
  de:['Navigationsvorschau','Separater menschlicher Trainer','Standard','Gast','Keine Rollen','Präsident','Trainer','Agent'],
  es:['Vista previa de navegación','Otro entrenador humano','Predeterminado','Invitado','Sin roles','Presidente','Entrenador','Agente'],
  fr:['Aperçu de la navigation','Entraîneur humain distinct','Par défaut','Invité','Aucun rôle','Président','Entraîneur','Agent'],
  it:['Anteprima navigazione','Allenatore umano distinto','Predefinito','Ospite','Nessun ruolo','Presidente','Allenatore','Agente']
 };
 const labels=()=>translations[document.documentElement.lang]||translations.en;
 const modeLabel=value=>value.split(' + ').map(role=>labels()[translations.en.indexOf(role)]).join(' + ');
 const key='fa:dev:navigation-preview';
 let mode='Default',distinct=false;
 try{const saved=JSON.parse(sessionStorage.getItem(key));if(options.includes(saved?.mode)){mode=saved.mode;distinct=saved.distinct===true}}catch{}
 function change(next,other){
  mode=options.includes(next)?next:'Default';distinct=other===true;
  try{if(mode==='Default')sessionStorage.removeItem(key);else sessionStorage.setItem(key,JSON.stringify({mode,distinct}))}catch{}
  window.dispatchEvent(new Event('fa:navigation-change'));
 }
 window.faNavigationPreview={
  reset(){change('Default',false)},
  current(){
   if(mode==='Default')return null;
   const president=mode.includes('President'),coach=mode.includes('Coach')||(president&&!distinct);
   const club=(president||coach)?{name:'Subalpina Torino',path:'/clubs/it/3',crest:'/assets/clubs/IT/3/crest.svg'}:null;
   return {signedIn:mode!=='Guest',president,coach,club};
  },
  controls:[
   {id:'navigation-preview',type:'select',get label(){return labels()[0]},optionLabel:modeLabel,options,value:()=>mode,onChange:value=>change(value,distinct),stringValue:true},
   {id:'navigation-distinct-coach',type:'switch',get label(){return labels()[1]},visible:()=>['President','President + Agent'].includes(mode),checked:()=>distinct,onChange:value=>change(mode,value)}
  ]
 };
})();
