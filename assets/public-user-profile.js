/** #858: current public username only. No private account/session fetch. */
(()=>{
 const mounted=new WeakMap();
 function mountPublicProfile(host=document.querySelector('[data-user-profile]')){
 if(!host?.matches('[data-user-profile]')||!/^\/profile\/[A-Za-z0-9_]{3,24}\/?$/.test(location.pathname))return;
 if(mounted.has(host))return mounted.get(host);
 const heading=host.querySelector('#user-profile-name'),status=host.querySelector('#user-profile-status');
 if(!heading||!status)return;
 let pathname=location.pathname,disposed=false,suspended=false,controller=null;
 const active=()=>!disposed&&host.isConnected&&location.pathname===pathname;
 function cancel(){++request;controller?.abort();controller=null;}
 function dispose(){
  if(disposed)return;
  disposed=true;cancel();observer.disconnect();
  window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',show);
  mounted.delete(host);
 }
 const copies={
  en:['Profile','Profile not found','Profile unavailable'],
  it:['Profilo','Profilo non trovato','Profilo non disponibile'],
  de:['Profil','Profil nicht gefunden','Profil nicht verfügbar'],
  es:['Perfil','Perfil no encontrado','Perfil no disponible'],
  fr:['Profil','Profil introuvable','Profil indisponible']
 };
 let state='loading',username=null,request=0;
 const render=()=>{
  if(!active()||suspended)return;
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
  if(!active()||suspended)return;
  cancel();const ticket=request;
  const path=/^\/profile\/([A-Za-z0-9_]{3,24})\/?$/.exec(pathname);
  if(!path){state='missing';render();return;}
  controller=new AbortController();const signal=controller.signal;
  const current=()=>active()&&!suspended&&ticket===request&&!signal.aborted;
  state='loading';username=null;host.setAttribute('aria-busy','true');
  const bar=document.createElement('span');bar.className='app-skeleton-bar';bar.setAttribute('aria-hidden','true');heading.replaceChildren(bar);render();
  try{
   const response=await fetch('/api/profiles/'+path[1],{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal});
   if(!current())return;
   if(response.status===404){state='missing';render();return;}
   if(!response.ok)throw Error('profile unavailable');
   const value=await response.json();
   if(!current())return;
   if(!value||Object.keys(value).length!==1||typeof value.username!=='string'||!/^[A-Za-z0-9_]{3,24}$/.test(value.username)||value.username.toLowerCase()!==path[1].toLowerCase())throw Error('invalid profile');
   username=value.username;state='ready';
   const url=new URL(location.href);url.pathname='/profile/'+username;
   if(url.href!==location.href){
    history.replaceState(history.state,'',url);
    pathname=url.pathname;
    window.dispatchEvent(new Event('fc:profile-route-change'));
   }
  }catch{if(!current())return;state='error';}
  finally{if(controller?.signal===signal)controller=null;}
  render();
 }
 const observer=new MutationObserver(render);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 function hide(){
  if(!active()||suspended)return;
  cancel();username=null;state='loading';host.setAttribute('aria-busy','true');heading.textContent='';render();suspended=true;
 }
 function show(e){if(e.persisted&&active()&&suspended){suspended=false;void load();}}
 window.addEventListener('pagehide',hide);window.addEventListener('pageshow',show);
 mounted.set(host,dispose);render();void load();return dispose;
 }
 window.fcMountPublicProfile=mountPublicProfile;
 if(mountPublicProfile())void import('/assets/persistent-navigation.mjs').then(api=>api.installPersistentNavigation()).catch(()=>{});
})();
