/** #858: current public username only. No private account/session fetch. */
(()=>{
 const host=document.querySelector('[data-user-profile]');if(!host)return;
 const heading=document.getElementById('user-profile-name'),status=document.getElementById('user-profile-status');
 const copies={
  en:['Profile','Profile not found','Profile unavailable'],
  it:['Profilo','Profilo non trovato','Profilo non disponibile'],
  de:['Profil','Profil nicht gefunden','Profil nicht verfügbar'],
  es:['Perfil','Perfil no encontrado','Perfil no disponible'],
  fr:['Profil','Profil introuvable','Profil indisponible']
 };
 let state='loading',username=null,request=0;
 const render=()=>{
  const copy=copies[document.documentElement.lang]||copies.en;
  const name=state==='ready'?username:copy[0];
  document.title=name+' — Football Conductor';
  heading.setAttribute('aria-label',name);
  if(state==='loading'){status.textContent='';return;}
  heading.textContent=name;
  status.textContent=state==='missing'?copy[1]:state==='error'?copy[2]:'';
  host.setAttribute('aria-busy','false');
 };
 async function load(){
  const ticket=++request;
  const path=/^\/profile\/([A-Za-z0-9_]{3,24})\/?$/.exec(location.pathname);
  if(!path){state='missing';render();return;}
  state='loading';host.setAttribute('aria-busy','true');
  const bar=document.createElement('span');bar.className='app-skeleton-bar';bar.setAttribute('aria-hidden','true');heading.replaceChildren(bar);render();
  try{
   const response=await fetch('/api/profiles/'+path[1],{credentials:'omit',cache:'no-store'});
   if(ticket!==request)return;
   if(response.status===404){state='missing';render();return;}
   if(!response.ok)throw Error('profile unavailable');
   const value=await response.json();
   if(ticket!==request)return;
   if(!value||Object.keys(value).length!==1||typeof value.username!=='string'||!/^[A-Za-z0-9_]{3,24}$/.test(value.username)||value.username.toLowerCase()!==path[1].toLowerCase())throw Error('invalid profile');
   username=value.username;state='ready';
   const url=new URL(location.href);url.pathname='/profile/'+username;
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  }catch{if(ticket!==request)return;state='error';}
  render();
 }
 new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 window.addEventListener('pagehide',()=>{++request;username=null;state='loading';host.setAttribute('aria-busy','true');heading.textContent='';render();});
 window.addEventListener('pageshow',e=>{if(e.persisted)void load()});
 render();void load();
})();
