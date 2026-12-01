// Served only by the local development shell (loopback or explicit private LAN opt-in). Fixture state never enters a session.
(()=>{
 const catalogue=window.faDevNavigationCatalogue||[];delete window.faDevNavigationCatalogue;
 const byId=new Map(catalogue.map(club=>[club.id,club]));
 const countries=[...new Set(catalogue.map(club=>club.country))].sort();
 const defaultTeam=byId.has('IT-3')?'IT-3':catalogue[0]?.id;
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
 const key='fc:dev:navigation-preview',legacyKey='fa:dev:navigation-preview';
 let mode='Default',distinct=false,team=defaultTeam;
 const clubMode=()=>mode.includes('President')||mode.includes('Coach');
 const country=()=>byId.get(team)?.country;
 const teamOptions=()=>catalogue.filter(club=>club.country===country()).sort((a,b)=>a.name.localeCompare(b.name)).map(club=>club.id);
 const clubLabels={en:['Country','Team'],de:['Land','Verein'],es:['País','Equipo'],fr:['Pays','Équipe'],it:['Paese','Squadra']};
 const clubLabel=index=>(clubLabels[document.documentElement.lang]||clubLabels.en)[index];
 const countryLabel=value=>value==='ENG'?({en:'England',de:'England',es:'Inglaterra',fr:'Angleterre',it:'Inghilterra'}[document.documentElement.lang]||'England'):new Intl.DisplayNames([document.documentElement.lang||'en'],{type:'region'}).of(value);
 function restore(name){
  try{const saved=JSON.parse(sessionStorage.getItem(name));const aliases={'No roles':'No club',Agent:'No club','President + Agent':'President','Coach + Agent':'Coach','President + Coach + Agent':'President + Coach'};const restored=Object.hasOwn(aliases,saved?.mode)?aliases[saved.mode]:saved?.mode;
   if(!options.includes(restored))return false;
   mode=restored;distinct=restored==='President'&&saved.distinct===true;if(byId.has(saved.team))team=saved.team;return true;
  }catch{return false}
 }
 function persist(){try{if(mode==='Default')sessionStorage.removeItem(key);else sessionStorage.setItem(key,JSON.stringify({mode,distinct,team}));sessionStorage.removeItem(legacyKey)}catch{}}
 if(!restore(key)&&restore(legacyKey))persist();
 function change(next,other,nextTeam=team){
  mode=options.includes(next)?next:'Default';distinct=other===true;if(byId.has(nextTeam))team=nextTeam;
  persist();
  window.dispatchEvent(new Event('fa:navigation-change'));
 }
 // Restore the local preview palette before the browser reaches the body.
 const root=document.documentElement;
 const club=clubMode()?byId.get(team):null;
 if(club&&[club.primaryColor,club.secondaryColor].every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))){
  root.setAttribute('data-preview-club-colors','');
  root.style.setProperty('--club-primary',club.primaryColor);
  root.style.setProperty('--club-secondary',club.secondaryColor);
 }
 window.faNavigationPreview={
  reset(){change('Default',false,defaultTeam)},
  current(){
   if(mode==='Default')return null;
   const president=mode.includes('President'),coach=mode.includes('Coach')||(president&&!distinct);
   const club=(president||coach)?byId.get(team)||null:null;
   return {signedIn:mode!=='Guest',president,coach,club};
  },
  controls:[
   {id:'navigation-preview',type:'select',get label(){return labels()[0]},optionLabel:modeLabel,options,value:()=>mode,onChange:value=>change(value,distinct),stringValue:true},
   {id:'navigation-country',type:'select',get label(){return clubLabel(0)},optionLabel:countryLabel,options:countries,value:country,visible:clubMode,onChange:value=>change(mode,distinct,catalogue.find(club=>club.country===value)?.id),stringValue:true},
   {id:'navigation-team',type:'select',get label(){return clubLabel(1)},optionLabel:id=>byId.get(id)?.name||id,options:teamOptions,value:()=>team,visible:clubMode,onChange:value=>change(mode,distinct,value),stringValue:true},
   {id:'navigation-distinct-coach',type:'switch',get label(){return labels()[1]},visible:()=>mode==='President',checked:()=>distinct,onChange:value=>change(mode,value)}
  ]
 };
})();
