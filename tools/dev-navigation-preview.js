// Served only by the loopback development shell. Fixture state never enters a session.
(()=>{
 const options=['Default','Guest','No club','President','Coach','President + Coach'];
 const translations={
  en:['Navigation preview','Distinct human Coach','Default','Guest','No club','President','Coach'],
  de:['Navigationsvorschau','Separater menschlicher Trainer','Standard','Gast','Kein Verein','Präsident','Trainer'],
  es:['Vista previa de navegación','Otro entrenador humano','Predeterminado','Invitado','Sin club','Presidente','Entrenador'],
  fr:['Aperçu de la navigation','Entraîneur humain distinct','Par défaut','Invité','Sans club','Président','Entraîneur'],
  it:['Anteprima navigazione','Allenatore umano distinto','Predefinito','Ospite','Nessun club','Presidente','Allenatore']
 };
 const labels=()=>translations[document.documentElement.lang]||translations.en;
 const modeLabel=value=>value.split(' + ').map(role=>labels()[translations.en.indexOf(role)]).join(' + ');
 const key='fa:dev:navigation-preview';
 let mode='Default',distinct=false;
 try{const saved=JSON.parse(sessionStorage.getItem(key));const restored=({'No roles':'No club',Agent:'No club','President + Agent':'President','Coach + Agent':'Coach','President + Coach + Agent':'President + Coach'})[saved?.mode]||saved?.mode;if(options.includes(restored)){mode=restored;distinct=restored==='President'&&saved.distinct===true}}catch{}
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
   const club=(president||coach)?{name:'Subalpina Torino',path:'/clubs/it/3',crest:'/assets/clubs/IT/3/crest.svg',primaryColor:'#FFFFFF',secondaryColor:'#003953'}:null;
   return {signedIn:mode!=='Guest',president,coach,club};
  },
  controls:[
   {id:'navigation-preview',type:'select',get label(){return labels()[0]},optionLabel:modeLabel,options,value:()=>mode,onChange:value=>change(value,distinct),stringValue:true},
   {id:'navigation-distinct-coach',type:'switch',get label(){return labels()[1]},visible:()=>mode==='President',checked:()=>distinct,onChange:value=>change(mode,value)}
  ]
 };
})();
