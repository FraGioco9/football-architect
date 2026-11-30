/* Profile session is checked on activation; Admin menu permissions are checked once per tab refresh. */
((root,factory)=>{
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 if(root.document)api.mount(root);
})(typeof window==='undefined'?globalThis:window,()=>{
 'use strict';
 function profileDestination(authenticated,href,language){
  const url=new URL(authenticated?'/account':'/account/login',href);
  if(['de','es','fr','it'].includes(language))url.searchParams.set('lang',language);
  return url.href;
 }
 function canAccessAdmin(permissions){
  return Array.isArray(permissions)&&permissions.includes('admin.access')&&permissions.includes('admin.world.read');
 }
 // Public pages do not load the Admin-only helper, but share the same
 // per-tab validated UI snapshot. No sensitive credentials are cached.
 function publicPermissionsCache(win){
  if(win.faAdminPermissionsCache?.create)return win.faAdminPermissionsCache.create(win);
  const KEY='fa:admin:permissions:v1',ANON='fa:player:anonymous:v1';
  let storage=null;
  try{storage=win.sessionStorage}catch{/* unavailable */}
  const clear=()=>{try{storage?.removeItem(KEY)}catch{/* no storage */}};
  try{
   const kind=win.performance?.getEntriesByType?.('navigation')?.[0]?.type;
   if(kind==='reload'||(!kind&&win.performance?.navigation?.type===1)){
    clear();try{storage?.removeItem(ANON)}catch{/* no storage */}
   }
  }catch{/* missing navigation timing */}
  return {
   read(){
    try{
     const raw=storage?.getItem(KEY);if(!raw)return null;
     const value=JSON.parse(raw),permissions=value?.permissions;
     if(value?.version!==1||!Array.isArray(permissions)||permissions.length>64||
        !permissions.every(p=>typeof p==='string'&&/^[a-z][a-z0-9.-]{0,79}$/.test(p))){clear();return null}
     return [...permissions];
    }catch{clear();return null}
   },
   write(permissions){
    if(!Array.isArray(permissions)||permissions.length>64||!permissions.every(p=>typeof p==='string'&&/^[a-z][a-z0-9.-]{0,79}$/.test(p)))return;
    try{storage?.setItem(KEY,JSON.stringify({version:1,permissions}))}catch{/* no cache */}
   },
   clear
  };
 }
 function mountAdminNavigation(win){
  const doc=win.document,settings=doc.getElementById('app-nav-settings');if(!settings)return;
  const onAdmin=/^\/admin(?:\/(?:calendar|contracts|licenses|rewards|economy|reset|players(?:\/preview(?:\/player)?)?))?$/.test(win.location.pathname.replace(/\/+$/,''));
  const permissionsCache=publicPermissionsCache(win);
  const accountPage=/^\/account(?:\/|$)/.test(win.location.pathname);
  const navHint='fa:admin:nav-visible:v1';
  let entry=doc.getElementById('app-nav-admin'),request=0;
  const remember=allowed=>{try{if(allowed)win.sessionStorage.setItem(navHint,'1');else win.sessionStorage.removeItem(navHint)}catch{/* hint only */}};
  function paint(){
   if(!entry)return;
   entry.href=typeof win.faAppHref==='function'?win.faAppHref('/admin'):new URL('/admin',settings.href).href;
   entry.classList.toggle('is-active',onAdmin);
   if(onAdmin)entry.setAttribute('aria-current','page');
  }
  function show(allowed){
   remember(allowed);
   if(!allowed){entry?.remove();entry=null;return;}
   if(!entry){
    entry=doc.createElement('a');entry.id='app-nav-admin';entry.className='fa-shell-link';
    const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('class','fa-icon');icon.setAttribute('width','18');icon.setAttribute('height','18');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.8');icon.setAttribute('aria-hidden','true');
    const shape=doc.createElementNS('http://www.w3.org/2000/svg','path');shape.setAttribute('d','M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7Z M8 12l3 3 5-6');icon.append(shape);
    const label=doc.createElement('span');label.textContent='Admin';entry.append(icon,label);settings.after(entry);
   }
   paint();
  }
  const anonymousHint=()=>{try{return win.sessionStorage.getItem('fa:player:anonymous:v1')==='1'}catch{return false}};
  async function check(){
   const ticket=++request,previousAnonymous=anonymousHint();
   // Leave the first-paint link stable during a pending permission recheck.
   const cached=permissionsCache.read();
   if(cached!==null){show(canAccessAdmin(cached));return}
   const controller=new win.AbortController(),timer=win.setTimeout(()=>controller.abort(),8000);
   try{
    const response=await win.fetch('/api/player/permissions',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
    const value=response.ok?await response.json():null;
    // The anonymous 401 response has no useful body for this UI. Explicitly
    // release it instead of leaving an unread fetch stream pending.
    if(!response.ok&&typeof response.body?.cancel==='function')
     void response.body.cancel().catch(()=>{});
    if(ticket!==request)return;
    if(response.ok&&Array.isArray(value?.permissions)){
     try{win.sessionStorage.removeItem('fa:player:anonymous:v1')}catch{}
     permissionsCache.write(value.permissions);
     show(canAccessAdmin(value.permissions));
    }else if(response.status===401||response.status===403){
     if(response.status===401){
      permissionsCache.write([]);
      try{win.sessionStorage.setItem('fa:player:anonymous:v1','1')}catch{/* storage disabled */}
     }else permissionsCache.clear();
     show(false);
    }
    // Transient API errors do not change sidebar geometry or grant access.
   }catch{/* Offline/timeouts preserve the previous presentation hint. */}
   finally{win.clearTimeout(timer);if(previousAnonymous!==anonymousHint())win.dispatchEvent?.(new Event('fa:navigation-change'))}
  }
  // The Admin controller has its own fresh permission checks, including refresh
  // and revocation. Reuse that state here instead of duplicating its request.
  if(onAdmin){
   // The protected page publishes a definitive result; don't mistake pending for denial.
   if(typeof win.faAdminAccess==='boolean')show(win.faAdminAccess);
   else{
    const cached=permissionsCache.read();
    if(cached!==null)show(canAccessAdmin(cached));else paint();
   }
   win.addEventListener('fa:admin-access',event=>show(event.detail===true));
  }else if(accountPage){
   // Account pages reuse the menu hint without a duplicate anonymous 401.
   const cached=permissionsCache.read();
   if(cached!==null)show(canAccessAdmin(cached));else paint();
  }else{
   void check();
   // BFCache restores keep the last tab snapshot; no redundant 401 requests.
   // A real reload creates a new document and invalidates the snapshot above.
  }
 }
 function mount(win){
  mountAdminNavigation(win);
  const link=win.document.getElementById('app-nav-profile');if(!link)return;
  // The shared role shell owns the visible label, icon and href. Legacy
  // surfaces still use the original safe login destination.
  if(!link.hasAttribute('data-app-profile')||!win.document.querySelector('[data-shell-context]'))link.href=profileDestination(false,link.href,win.document.documentElement.lang);
  let pending=false;
  const release=()=>{pending=false;link.removeAttribute('aria-busy')};
  win.addEventListener('pageshow',event=>{if(event.persisted){release();win.dispatchEvent(new Event('fa:navigation-change'))}});
  link.addEventListener('click',async event=>{
   if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const destination=new URL(link.href,win.location.href);
   if(destination.origin!==win.location.origin)return;
   event.preventDefault();if(pending)return;pending=true;link.setAttribute('aria-busy','true');
   let navigating=false;
   const navigate=url=>{win.location.assign(url);navigating=true};
   const login=(confirmedAnonymous=false)=>{
    if(confirmedAnonymous){try{win.sessionStorage.setItem('fa:player:skip-login-session-probe:v1','1')}catch{/* no storage */}}
    win.faLoginReturn?.remember();navigate(profileDestination(false,destination.href,win.document.documentElement.lang));
   };
   // Sign in is a direct navigation, not a session probe. A guest UI preview
   // is not proof of anonymity: only a real 401 hint may skip the destination's
   // authoritative restore check. The Account path still verifies its session.
   let confirmedAnonymous=false;
   try{confirmedAnonymous=win.sessionStorage.getItem('fa:player:anonymous:v1')==='1'}catch{/* no storage */}
   if(link.dataset.shellIdentity==='signin'||confirmedAnonymous){
    try{login(confirmedAnonymous)}finally{if(!navigating)release()}
    return;
   }
   const controller=new AbortController(),timer=win.setTimeout(()=>controller.abort(),8000);
   try{
    const response=await win.fetch('/api/player/session',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
    if(response.status===401){
     try{win.sessionStorage.setItem('fa:player:anonymous:v1','1')}catch{/* no storage */}
     login(true);return;
    }
    if(response.ok){
     const value=await response.json();
     if(value?.authenticated===true&&typeof value?.actor?.id==='string'){
      navigate(profileDestination(true,destination.href,win.document.documentElement.lang));return;
     }
    }
    // Login restores a confirmed session if this preliminary check was unavailable.
    login();
   }catch{if(!navigating)login()}finally{win.clearTimeout(timer);if(!navigating)release();}
  });
 }
 return {profileDestination,canAccessAdmin,publicPermissionsCache,mount};
});
