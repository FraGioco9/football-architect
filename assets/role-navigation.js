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
 function item(label,href){
  const el=doc.createElement(href?'a':'span');el.className='fa-shell-link';el.textContent=label;
  const icon=sidebar.querySelector('[data-nav01-clubs] svg')?.cloneNode(true);
  if(icon)el.prepend(icon);
  if(href)el.href=href;else el.setAttribute('aria-disabled','true');
  return el;
 }
 function paint(){
  const w=words[doc.documentElement.lang]||words.en,v=window.faNavigationPreview?.current();
  close.setAttribute('aria-label',w[12]);
  const transfers=sidebar.querySelector('[data-shell-word="transfers"]');
  if(transfers){transfers.lastElementChild.textContent=w[0];if(location.pathname==='/transfers'){
   sidebar.querySelectorAll('[aria-current="page"]').forEach(el=>{el.removeAttribute('aria-current');el.classList.remove('is-active')});
   transfers.setAttribute('aria-current','page');transfers.classList.add('is-active');
  }}
  const context=doc.querySelector('[data-shell-context]'),clubMenu=sidebar.querySelector('[data-shell-club-menu]');
  if(context){
   context.replaceChildren();
   const name=doc.createElement('strong');name.textContent=v?.club?.name||'Football Architect';
   if(v?.club){const link=doc.createElement('a'),crest=new Image(28,28);link.href=v.club.path+'/overview';crest.src=v.club.crest;crest.alt='';link.append(crest,name);context.append(link);}
   else context.append(name);
  }
  if(clubMenu){
   clubMenu.replaceChildren();clubMenu.hidden=!v?.club;
   if(v?.club){
    const heading=doc.createElement('h2');heading.className='fa-shell-nav-group-title';heading.textContent=w[3];clubMenu.append(heading,item(w[4],v.club.path+'/roster'));
    for(const index of [...(v.coach?[5,6]:[]),...(v.president?[7,8]:[])])clubMenu.append(item(w[index],null));
   }
  }
  const account=doc.getElementById('app-nav-profile');
  const oldMenu=account?.closest('.shell-personal');
  if(oldMenu){oldMenu.before(account);oldMenu.remove()}
  let anonymous=false;try{anonymous=sessionStorage.getItem('fa:player:anonymous:v1')==='1'}catch{}
  if(account){
   if(/^\/account(?:\/|$)/.test(location.pathname))account.setAttribute('aria-current','page');
   const guest=v?!v.signedIn:anonymous;
   account.lastElementChild.textContent=w[guest?2:1];account.setAttribute('aria-label',w[guest?2:1]);
   account.href=guest?'/account/login':'/account';
  }
  doc.querySelectorAll('[data-future-nav]').forEach(node=>node.remove());
  if(v?.signedIn){
   const inbox=item(w[9],null),wallet=item(w[10]+' · $ARC',null);
   for(const el of [inbox,wallet]){el.dataset.futureNav='';el.title=w[11]}
   sidebar.querySelector('.fa-shell-nav-secondary .fa-shell-nav-group-items')?.prepend(inbox);
   if(phone.matches&&account){
    const details=doc.createElement('details'),summary=doc.createElement('summary'),items=doc.createElement('div');
    details.className='shell-personal';summary.setAttribute('aria-label',w[1]);summary.append(account.firstElementChild.cloneNode(true));
    account.before(details);items.append(account,wallet);details.append(summary,items);
   }
   else account?.before(wallet);
  }
 }
 drawer(false);paint();window.addEventListener('fa:navigation-change',paint);
 new MutationObserver(paint).observe(doc.documentElement,{attributes:true,attributeFilter:['lang']});
})();
