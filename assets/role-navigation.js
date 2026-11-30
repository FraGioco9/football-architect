// Presentation only. The local server supplies preview context before this script.
(()=>{
 const doc=document, sidebar=doc.getElementById('shell-sidebar'), menu=doc.getElementById('shell-menu');
 if(!sidebar||!menu)return;
 const words={
  en:['Transfers','Account','Sign in','Club','Roster','Tactics','Training','Academy','Finances','Inbox','Personal wallet','Unavailable','Close menu'],
  de:['Transfers','Konto','Anmelden','Verein','Kader','Taktik','Training','Akademie','Finanzen','Posteingang','Persönliche Geldbörse','Nicht verfügbar','Menü schließen'],
  es:['Fichajes','Cuenta','Iniciar sesión','Club','Plantilla','Tácticas','Entrenamiento','Academia','Finanzas','Bandeja de entrada','Cartera personal','No disponible','Cerrar menú'],
  fr:['Transferts','Compte','Connexion','Club','Effectif','Tactique','Entraînement','Académie','Finances','Boîte de réception','Portefeuille personnel','Indisponible','Fermer le menu'],
  it:['Trasferimenti','Account','Accedi','Club','Rosa','Tattiche','Allenamento','Academy','Finanze','Posta in arrivo','Portafoglio personale','Non disponibile','Chiudi menu']
 };
 const phone=matchMedia('(max-width:720px)'),workspace=doc.querySelector('.fa-shell-workspace');
 const close=doc.createElement('button');
 close.type='button';close.className='shell-close';close.textContent='×';
 sidebar.querySelector('.fa-shell-sidebar-head').append(close);
 const backdrop=doc.createElement('div');backdrop.className='shell-backdrop';sidebar.after(backdrop);
 function drawer(open,restore=true){
  const wasOpen=sidebar.hasAttribute('data-open');
  sidebar.toggleAttribute('data-open',open);menu.setAttribute('aria-expanded',String(open));
  sidebar.inert=phone.matches&&!open;workspace.inert=open;backdrop.hidden=!open;
  if(open){sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');close.focus();}
  else{sidebar.removeAttribute('role');sidebar.removeAttribute('aria-modal');if(wasOpen&&restore&&phone.matches)menu.focus();}
 }
 menu.onclick=()=>drawer(true);close.onclick=backdrop.onclick=()=>drawer(false);
 phone.addEventListener('change',()=>{drawer(false);paint()});
 window.addEventListener('pageshow',()=>{drawer(false);paint()});
 sidebar.addEventListener('click',e=>{if(e.target.closest('a[href]')&&phone.matches)drawer(false)});
 sidebar.addEventListener('keydown',e=>{
  if(!sidebar.hasAttribute('data-open'))return;
  if(e.key==='Escape'){e.preventDefault();drawer(false);return}
  if(e.key!=='Tab')return;
  const items=[...sidebar.querySelectorAll('a[href],button:not([disabled])')].filter(el=>el.getClientRects().length);
  const edge=e.shiftKey?items[0]:items.at(-1);
  if(doc.activeElement===edge){e.preventDefault();(e.shiftKey?items.at(-1):items[0]).focus();}
 });
 const iconPaths={"signin":"<path fill=\"currentColor\" stroke=\"none\" fill-rule=\"evenodd\" d=\"M7.31,7L7,7.31L7.12,7.7L9.66,10.32L2.35,10.32L2.08,10.48L2,10.83L2.16,11.06L2.35,11.14L9.66,11.14L7.04,13.88L7.04,14.27L7.2,14.42L7.51,14.46L11.06,10.98L11.14,10.63L7.7,7.12ZM9.62,2.31L9.07,2.82L8.68,3.72L8.68,5.87L9.03,6.14L9.3,6.06L9.46,5.83L9.54,3.6L9.66,3.37L10.28,2.86L10.63,2.78L17.51,2.82L14.42,3.91L13.99,4.3L13.68,5.01L13.68,18.6L13.6,18.68L10.63,18.68L10.01,18.45L9.66,18.09L9.5,17.74L9.46,15.63L9.3,15.4L9.11,15.32L8.84,15.4L8.68,15.59L8.68,17.74L8.91,18.41L9.5,19.07L10.28,19.42L13.64,19.46L13.68,20.63L13.88,21.14L14.38,21.69L15.09,21.96L15.55,21.96L21.14,20.09L21.69,19.58L21.96,18.88L21.96,3.45L21.73,2.78L21.3,2.31L20.55,2L10.48,2ZM20.55,2.82L21.02,3.17L21.18,3.56L21.14,18.88L20.95,19.23L20.59,19.46L15.55,21.14L15.05,21.14L14.66,20.87L14.46,20.48L14.46,5.16L14.62,4.81L15.05,4.5L20.09,2.82Z\"/>","account":"<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/>","transfers":"<path d=\"M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4\"/>","roster":"<circle cx=\"9\" cy=\"7\" r=\"3\"/><path d=\"M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2\"/>","tactics":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M12 3v18\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M3 8h4v8H3m18-8h-4v8h4\"/>","training":"<path fill=\"currentColor\" stroke=\"none\" fill-rule=\"evenodd\" d=\"M11.38,2.12L10.87,2.51L10.63,2.94L5.95,18.25L5.87,18.33L4.62,18.37L4.07,18.6L3.64,18.99L3.37,19.46L3.25,19.93L3.29,21.61L3.68,21.96L20.28,21.96L20.55,21.8L20.71,21.49L20.71,19.93L20.59,19.46L20.05,18.72L19.5,18.41L18.02,18.25L13.33,2.94L13.09,2.51L12.59,2.12L12.2,2ZM4.38,20.01L4.54,19.7L4.89,19.46L19.07,19.46L19.54,19.89L19.58,20.79L4.42,20.83ZM7.12,18.21L8.33,14.42L15.63,14.42L16.84,18.29L7.16,18.33ZM9.81,9.46L14.11,9.42L15.32,13.25L8.72,13.29L8.68,13.13ZM11.88,3.13L12.08,3.13L12.27,3.37L13.76,8.17L13.72,8.29L10.2,8.25L11.61,3.6Z\"/>","academy":"<path d=\"m2 9 10-5 10 5-10 5zM6 11v6c3 3 9 3 12 0v-6m4-2v7\"/>","finances":"<path d=\"M4 20h16M6 16v-5m6 5V7m6 9V3\"/><path d=\"m4 7 5-4 4 2 7-3\"/>","inbox":"<path d=\"M3 4h18v16H3zM3 14h5l2 3h4l2-3h5\"/>","wallet":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M21 10h-6v4h6\"/><path d=\"M17 12h.01\"/>"};
 function icon(key){
  const node=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [name,value] of Object.entries({class:'fa-icon',width:'18',height:'18',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))node.setAttribute(name,value);
  node.innerHTML=iconPaths[key];return node;
 }
 function item(label,href,key){
  const el=doc.createElement(href?'a':'span');el.className='fa-shell-link';el.dataset.shellItem=key;el.setAttribute('aria-label',label);
  const text=doc.createElement('span');text.textContent=label;el.append(icon(key),text);
  if(href)el.href=href;else el.setAttribute('aria-disabled','true');
  return el;
 }
 let shellSignature='';
 function paint(){
  const w=words[doc.documentElement.lang]||words.en,v=window.faNavigationPreview?.current();
  const signature=JSON.stringify([doc.documentElement.lang,v]);
  const shellChanged=signature!==shellSignature;shellSignature=signature;
  close.setAttribute('aria-label',w[12]);
  const transfers=sidebar.querySelector('[data-shell-word="transfers"]');
  if(transfers){if(!transfers.dataset.iconReady){transfers.firstElementChild.replaceWith(icon('transfers'));transfers.dataset.iconReady='true'}transfers.setAttribute('aria-label',w[0]);transfers.lastElementChild.textContent=w[0];if(location.pathname==='/transfers'){
   sidebar.querySelectorAll('[aria-current="page"]').forEach(el=>{el.removeAttribute('aria-current');el.classList.remove('is-active')});
   transfers.setAttribute('aria-current','page');transfers.classList.add('is-active');
  }}
  const context=doc.querySelector('[data-shell-context]'),clubMenu=sidebar.querySelector('[data-shell-club-menu]');
  const topbar=context?.closest('.fa-shell-topbar');
  if(shellChanged)for(const shell of [topbar,sidebar].filter(Boolean)){
   const colors=[v?.club?.primaryColor,v?.club?.secondaryColor];
   const valid=colors.every(color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color));
   shell.toggleAttribute('data-club-colors',valid);
   for(const [i,key] of ['--club-primary','--club-secondary'].entries())valid?shell.style.setProperty(key,colors[i]):shell.style.removeProperty(key);
  }
  if(context&&shellChanged){
   context.replaceChildren();
   if(v?.club){const name=doc.createElement('strong');name.textContent=v.club.name;const link=doc.createElement('a');link.href=v.club.path+'/overview';if(v.club.crest){const crest=new Image(28,28);crest.src=v.club.crest;crest.alt='';link.append(crest)}else{const fallback=doc.createElement('span');fallback.className='shell-club-crest-fallback';fallback.setAttribute('aria-hidden','true');link.append(fallback)}link.append(name);context.append(link);}
  }
  if(clubMenu&&shellChanged){
   const world=sidebar.querySelector('[aria-labelledby="app-nav-world-title"]');if(world&&world.nextElementSibling!==clubMenu)world.after(clubMenu);
   clubMenu.replaceChildren();clubMenu.hidden=!v?.club;
   if(v?.club){
    const heading=doc.createElement('h2');heading.className='fa-shell-nav-group-title';heading.textContent=w[3];clubMenu.append(heading,item(w[4],v.club.path+'/roster','roster'));
    for(const index of [...(v.coach?[5,6]:[]),...(v.president?[7,8]:[])])clubMenu.append(item(w[index],null,({5:'tactics',6:'training',7:'academy',8:'finances'})[index]));
   }
  }
  const account=doc.getElementById('app-nav-profile');
  let anonymous=false;try{anonymous=sessionStorage.getItem('fa:player:anonymous:v1')==='1'}catch{}
  if(account&&account.getAttribute('aria-busy')!=='true'){
   const accountRoute=/^\/account\/?$/.test(location.pathname);
   const authRoute=/^\/account\/(?:login|register|recover|verify-email)\/?$/.test(location.pathname);
   if(accountRoute){if(account.getAttribute('aria-current')!=='page')account.setAttribute('aria-current','page')}else if(account.hasAttribute('aria-current'))account.removeAttribute('aria-current');
   const guest=v?!v.signedIn:(anonymous||authRoute);
   const state=guest?'signin':'account',label=w[guest?2:1];
   if(account.dataset.shellIdentity!==state){account.firstElementChild.replaceWith(icon(state));account.dataset.shellIdentity=state}
   if(account.lastElementChild.textContent!==label)account.lastElementChild.textContent=label;
   if(account.getAttribute('aria-label')!==label)account.setAttribute('aria-label',label);
   const url=new URL(guest?'/account/login':'/account',location.href);
   if(['de','es','fr','it'].includes(doc.documentElement.lang))url.searchParams.set('lang',doc.documentElement.lang);
   if(account.href!==url.href)account.href=url.href;
  }
  if(shellChanged)doc.querySelectorAll('[data-future-nav]').forEach(node=>node.remove());
  if(shellChanged&&v?.signedIn){
   const inbox=item(w[9],null,'inbox'),wallet=item(w[10]+' · $ARC',null,'wallet');
   wallet.lastElementChild.textContent='$ARC';
   for(const el of [inbox,wallet]){el.dataset.futureNav='';el.title=w[11]}
   sidebar.querySelector('.fa-shell-nav-secondary .fa-shell-nav-group-items')?.prepend(inbox);
   account?.before(wallet);
  }
 }
 drawer(false);paint();window.addEventListener('fa:navigation-change',paint);
 new MutationObserver(paint).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
})();
