export function mountPlayerViewTabs(viewBar,preview,{warm=false}={}){
 if(!viewBar)return null;
 if(viewBar.faDisposePlayerViewTabs)return viewBar.faDisposePlayerViewTabs;
 const lifetime=new AbortController(),signal=lifetime.signal;
 let observer=null;
 for(const tab of viewBar.querySelectorAll('[data-detail-view]')){
  const selected=!tab.disabled&&tab.dataset.detailView===document.documentElement.dataset.playerDetailView;
  tab.classList.toggle('is-active',selected);tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
 }
 const viewScrollKey=preview?null:'football-conductor:player-views-scroll:'+location.pathname;
 const legacyViewScrollKey=preview?null:'football-architect:player-views-scroll:'+location.pathname;
 let saved=null;
 if(viewScrollKey){
  try{const valid=raw=>raw!==null&&raw.trim()!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;
   let raw=sessionStorage.getItem(viewScrollKey);
   if(!valid(raw)){const legacy=sessionStorage.getItem(legacyViewScrollKey);if(valid(legacy)){raw=legacy;try{sessionStorage.setItem(viewScrollKey,legacy);sessionStorage.removeItem(legacyViewScrollKey)}catch{}}}
   if(valid(raw))saved=Number(raw);
  }catch{}
 }
 let restoring=saved!==null;
 const maxScroll=()=>Math.max(0,viewBar.scrollWidth-viewBar.clientWidth);
 const syncViewEdges=()=>{
  const max=maxScroll();
  viewBar.dataset.canScrollLeft=String(max>1&&viewBar.scrollLeft>1);
  viewBar.dataset.canScrollRight=String(max>1&&max-viewBar.scrollLeft>1);
 };
 const restore=()=>{
  if(signal.aborted)return;
  if(restoring){const n=Math.min(saved,maxScroll());if(Math.abs(viewBar.scrollLeft-n)>0.5)viewBar.scrollLeft=n;}
  syncViewEdges();
 };
 const saveViewScroll=()=>{
  if(signal.aborted||!viewScrollKey||restoring)return;
  try{sessionStorage.setItem(viewScrollKey,String(viewBar.scrollLeft));sessionStorage.removeItem(legacyViewScrollKey)}catch{}
 };
 // Parser-time measurement and restoration precede the deferred controller and API.
 restore();
 // Native nested-scroll resets during startup must not overwrite the saved offset.
 viewBar.addEventListener('scroll',()=>{if(restoring)restore();else{syncViewEdges();saveViewScroll();}},{passive:true,signal});
 const release=()=>{if(signal.aborted)return;restoring=false;syncViewEdges();};
 for(const event of ['pointerdown','touchstart','wheel','keydown'])viewBar.addEventListener(event,release,{passive:true,signal});
 window.addEventListener('resize',restore,{passive:true,signal});
 window.addEventListener('pagehide',saveViewScroll,{signal});
 window.addEventListener('pageshow',event=>{
  if(signal.aborted)return;
  if(event.persisted){release();return;}
  restore();
  if(restoring)requestAnimationFrame(()=>{restore();release();});
 },{signal});
 if(restoring)requestAnimationFrame(()=>{restore();if(warm)release();});
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(restore);observer.observe(viewBar);}
 const dispose=()=>{
  if(signal.aborted)return;
  saveViewScroll();lifetime.abort();observer?.disconnect();
  delete viewBar.faDisposePlayerViewTabs;
 };
 viewBar.faDisposePlayerViewTabs=dispose;
 return dispose;
}

export function mountPlayerHistoryScroll(scroller){
 if(!scroller)return null;
 if(scroller.fcDisposePlayerHistoryScroll)return scroller.fcDisposePlayerHistoryScroll;
 const lifetime=new AbortController(),signal=lifetime.signal;
 let observer=null;
 const sync=()=>{
  if(signal.aborted)return;
  const max=Math.max(0,scroller.scrollWidth-scroller.clientWidth);
  scroller.dataset.canScrollLeft=String(max>1&&scroller.scrollLeft>1);
  scroller.dataset.canScrollRight=String(max>1&&max-scroller.scrollLeft>1);
 };
 sync();
 scroller.addEventListener('scroll',sync,{passive:true,signal});
 window.addEventListener('resize',sync,{passive:true,signal});
 window.addEventListener('pageshow',sync,{signal});
 if(typeof ResizeObserver==='function'){
  observer=new ResizeObserver(sync);observer.observe(scroller);
  const table=scroller.querySelector('table');if(table)observer.observe(table);
 }
 const dispose=()=>{
  if(signal.aborted)return;
  lifetime.abort();observer?.disconnect();delete scroller.fcDisposePlayerHistoryScroll;
 };
 scroller.fcDisposePlayerHistoryScroll=dispose;
 return dispose;
}
