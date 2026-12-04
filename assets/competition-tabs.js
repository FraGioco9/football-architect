/* Competition URL state: one season/view/round, restored without reloading. */
(() => {
  "use strict";
  // Match the Settings language combobox interaction and shared CSS classes.
  if(!window.fcBindCompetitionMenu)window.fcBindCompetitionMenu=(trigger,menu,options,choose,control,config={})=>{
    let active=0,lastPointer=null,keyboardPaint=false,motion=null,motionTimer=null,closing=false;
    const touchMotion=()=>scrollSafeHighlight&&window.matchMedia?.('(hover:none) and (pointer:coarse)').matches&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&typeof menu.animate==='function';
    const isOpen=()=>!menu.hidden&&!closing;
    function stopMotion(){clearTimeout(motionTimer);motionTimer=null;if(motion){motion.onfinish=null;motion.cancel();motion=null}}
    function finishClose(){stopMotion();closing=false;menu.hidden=true;if(scrollSafeHighlight){menu.inert=false;menu.removeAttribute('aria-hidden');delete menu.dataset.trainingMenuClosing;delete menu.dataset.trainingMenuMotion;}}
    function animateMenu(from,to,duration,done){
      stopMotion();menu.dataset.trainingMenuMotion='';
      const animation=menu.animate([{opacity:from},{opacity:to}],{duration,easing:to===1?'ease-out':'ease-in',fill:'both'});motion=animation;
      const finish=()=>{if(motion!==animation)return;stopMotion();done()};animation.onfinish=finish;motionTimer=setTimeout(finish,duration+60);
    }
    const {search,empty,boundary,scrollSafeHighlight}=config;
    const visible=()=>options.filter(option=>!option.hidden&&(!scrollSafeHighlight||option.getAttribute?.('aria-disabled')!=='true'));
    const normalize=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase(document.documentElement.lang).trim();
    function position(){
      if(!config.fitViewport||!isOpen())return;
      menu.style.maxHeight='';
      const bounds=trigger.getBoundingClientRect(),viewport=window.visualViewport;
      const viewportTop=viewport?.offsetTop||0,viewportBottom=viewportTop+(viewport?.height||window.innerHeight);
      const clip=boundary?.getBoundingClientRect();
      const top=Math.max(viewportTop,clip?.top??viewportTop),bottom=Math.min(viewportBottom,clip?.bottom??viewportBottom),gap=6,edge=8;
      const below=Math.max(0,bottom-bounds.bottom-gap-edge),above=Math.max(0,bounds.top-top-gap-edge);
      const cssLimit=parseFloat(getComputedStyle(menu).maxHeight);
      const desired=Math.min(menu.scrollHeight+menu.offsetHeight-menu.clientHeight,Number.isFinite(cssLimit)?cssLimit:Infinity);
      const placement=desired<=below||below>=above?'below':'above';
      menu.dataset.menuPlacement=placement;
      menu.style.maxHeight=Math.max(0,Math.min(desired,placement==='below'?below:above))+'px';
    }
    function highlight(reveal=true,paint=true){
      const choices=visible();active=Math.max(0,Math.min(active,choices.length-1));
      options.forEach(option=>delete option.dataset.active);
      for(const node of [trigger,search].filter(Boolean)){
        if(choices.length)node.setAttribute('aria-activedescendant',choices[active].id);else node.removeAttribute('aria-activedescendant');
      }
      if(choices.length){
        const option=choices[active];if(paint)option.dataset.active='true';
        if(!reveal)return;
        if(config.fitViewport){
          const item=option.getBoundingClientRect(),box=menu.getBoundingClientRect();
          if(item.top<box.top+menu.clientTop)menu.scrollTop-=box.top+menu.clientTop-item.top;
          else if(item.bottom>box.top+menu.clientTop+menu.clientHeight)menu.scrollTop+=item.bottom-box.top-menu.clientTop-menu.clientHeight;
        }else option.scrollIntoView?.({block:'nearest'});
      }
    }
    function filter(){
      const query=normalize(search?.value||'');
      options.forEach(option=>option.hidden=!!query&&!normalize(option.textContent+' '+option.dataset.menuValue).includes(query));
      if(empty)empty.hidden=visible().length>0;
      active=0;if(isOpen())highlight();
    }
    function close(focus=false,immediate=false){
      if(closing&&!immediate)return;
      const fade=!immediate&&isOpen()&&touchMotion();
      const opacity=fade?Number(getComputedStyle(menu).opacity):1;
      trigger.setAttribute('aria-expanded','false');if(scrollSafeHighlight){delete menu.dataset.pointerScrolling;lastPointer=null;keyboardPaint=false;}
      if(fade){closing=true;menu.inert=true;menu.setAttribute('aria-hidden','true');menu.dataset.trainingMenuClosing='';animateMenu(Number.isFinite(opacity)?opacity:1,0,140,finishClose)}else finishClose();
      for(const node of [trigger,search].filter(Boolean))node.removeAttribute('aria-activedescendant');
      options.forEach(option=>delete option.dataset.active);
      if(focus&&trigger.isConnected!==false)trigger.focus({preventScroll:!!config.fitViewport||scrollSafeHighlight});
    }
    function open(){
      if(trigger.disabled)return;
      if(search){search.value='';filter();}
      const choices=visible();active=Math.max(0,choices.findIndex(option=>option.dataset.menuValue===trigger.value));
      const fade=touchMotion(),opacity=closing?Number(getComputedStyle(menu).opacity):0;
      stopMotion();closing=false;if(scrollSafeHighlight){menu.inert=false;menu.removeAttribute('aria-hidden');delete menu.dataset.trainingMenuClosing;delete menu.dataset.trainingMenuMotion;}
      menu.hidden=false;trigger.setAttribute('aria-expanded','true');if(!scrollSafeHighlight||search||document.activeElement===trigger)(search||trigger).focus({preventScroll:!!config.fitViewport||scrollSafeHighlight});position();highlight(true,!scrollSafeHighlight);
      if(fade)animateMenu(Number.isFinite(opacity)?opacity:0,1,160,()=>{ /* keep marker to prevent CSS entry replay */ });
    }
    function select(){const option=visible()[active];if(option){if(scrollSafeHighlight){const value=option.dataset.menuValue;close(false,true);choose(value);if(trigger.isConnected!==false)trigger.focus({preventScroll:true})}else{choose(option.dataset.menuValue);close(true)}}}
    const passive={passive:true,signal:config.signal};
    if(config.fitViewport){boundary?.addEventListener('scroll',position,passive);window.addEventListener('resize',position,passive);window.addEventListener('scroll',position,passive);window.visualViewport?.addEventListener('resize',position,passive);window.visualViewport?.addEventListener('scroll',position,passive);}
    trigger.addEventListener('click',()=>{if(!isOpen())open();else close(true);},{signal:config.signal});
    function keydown(event){
      const key=event.key;
      if(['ArrowDown','ArrowUp','Home','End'].includes(key)&&!(event.target===search&&['Home','End'].includes(key))){
        event.preventDefault();if(trigger.disabled)return;if(!isOpen())open();
        const choices=visible();if(!choices.length)return;
        active=key==='Home'?0:key==='End'?choices.length-1:(active+(key==='ArrowDown'?1:-1)+choices.length)%choices.length;
        if(scrollSafeHighlight){delete menu.dataset.pointerScrolling;keyboardPaint=true;}
        highlight();
      }else if(key==='Enter'||(key===' '&&event.target!==search)){
        event.preventDefault();if(trigger.disabled)return;if(!isOpen())open();else select();
      }else if(key==='Escape'&&isOpen()){event.preventDefault();close(true)}
      else if(key==='Tab')close();
    }
    trigger.addEventListener('keydown',keydown,{signal:config.signal});
    search?.addEventListener('keydown',keydown,{signal:config.signal});search?.addEventListener('input',filter,{signal:config.signal});
    const bound=new WeakSet();
    function bindOptions(){options.forEach(option=>{
      if(bound.has(option))return;bound.add(option);
      option.addEventListener('click',()=>{if(!isOpen())return;const index=visible().indexOf(option);if(index>=0){active=index;select()}},{signal:config.signal});
      if(!scrollSafeHighlight)option.addEventListener('pointermove',()=>{const index=visible().indexOf(option);if(!menu.hidden&&index>=0){active=index;highlight()}},{signal:config.signal});
    })}
    bindOptions();
    if(scrollSafeHighlight){
      const clearPaint=()=>options.forEach(option=>delete option.dataset.active);
      menu.addEventListener('pointermove',event=>{
        if(event.pointerType==='touch'||event.buttons)return;
        const point=[event.clientX,event.clientY];if(lastPointer&&point.every((v,i)=>v===lastPointer[i]))return;
        lastPointer=point;keyboardPaint=false;delete menu.dataset.pointerScrolling;clearPaint();
        const option=event.target.closest?.('[role=option]'),index=visible().indexOf(option);
        if(index>=0){active=index;highlight(false,false)}
      },{signal:config.signal});
      const pointerScroll=()=>{keyboardPaint=false;menu.dataset.pointerScrolling='';clearPaint()};
      for(const type of ['wheel','touchmove'])menu.addEventListener(type,pointerScroll,{passive:true,signal:config.signal});
      menu.addEventListener('pointerdown',event=>{if(event.target===menu)pointerScroll()},{signal:config.signal});
      menu.addEventListener('scroll',()=>{if(!keyboardPaint)pointerScroll()},{passive:true,signal:config.signal});
      menu.addEventListener('pointerleave',()=>{if(!keyboardPaint)clearPaint()},{signal:config.signal});
    }
    document.addEventListener('pointerdown',event=>{
      if(control.contains(event.target))return;
      // Closing an overlapping menu on touch pointerdown can change the
      // hit target before Safari dispatches its compatibility click.
      if(scrollSafeHighlight&&event.pointerType==='touch')return;
      if(isOpen())close();
    },{capture:true,signal:config.signal});
    if(scrollSafeHighlight)document.addEventListener('click',event=>{if(isOpen()&&!control.contains(event.target))close()},{signal:config.signal});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&isOpen()){event.preventDefault();close(true)}},{signal:config.signal});
    config.signal?.addEventListener('abort',()=>{if(scrollSafeHighlight){trigger.setAttribute('aria-expanded','false');finishClose()}},{once:true});
    return {close,update(next){close(false,true);options=next;active=0;bindOptions();if(search){search.value='';filter();}},sync(value){trigger.value=value;options.forEach(option=>option.setAttribute('aria-selected',String(option.dataset.menuValue===value)))}};
  };
  if(window.fcMountCompetitionTabs)return;
  let mounted=null;
  function mountCompetitionTabs(root=document){
  const tablist=root.querySelector(".app-competition-tabs");
  if(mounted)return mounted.tablist===tablist?mounted.dispose:null;
  const byId=id=>root===document?document.getElementById(id):root.querySelector("#"+id);
  const model=window.fcCompetitionModel;
  if(!tablist||!model)return;
  const views=model.views.map(view=>view.id);
  const tabs=[...tablist.querySelectorAll('[role="tab"]')];
  const prebootSnapshot=window.faCompetitionPrebootTabs?.snapshot?.();
  let prebootFixtureRound=prebootSnapshot?.fixtureRound||null;
  // Safari may briefly restore touch focus to the active tab when a modal closes.
  for(const tab of tabs)if(tab.style)tab.style.webkitTapHighlightColor="transparent";
  const panels=tabs.map(tab=>byId(tab.getAttribute("aria-controls")));
  const season=byId("app-competition-season");
  const seasonMenu=byId("app-competition-season-menu");
  const seasonValue=byId("app-competition-season-value");
  const unavailable=byId("app-competition-season-unavailable");
  if(tabs.length!==views.length||panels.some(panel=>!panel)||!season||!unavailable||!seasonMenu||!seasonValue)return;
  const routes=window.faRoutesRegistry;
  const routePath=()=>{
    const path=window.location.pathname.replace(/\/index\.html$/,"").replace(/\/+$/,"");
    // Cup roots are a legacy UI entry; the core intentionally accepts explicit cup views only.
    const parsed=routes.parseRoute(path)||routes.parseRoute(path+"/standings");
    if(!parsed||!['competition','cup'].includes(parsed.kind))throw new TypeError('Unknown competition route');
    return parsed;
  };
  const base=routePath().base;
  const lifetime=typeof AbortController==="function"?new AbortController():null;
  let disposed=false;
  const active=()=>!disposed&&tablist.isConnected!==false&&(window.location.pathname===base||window.location.pathname.startsWith(base+"/"))&&(()=>{try{return routePath().base===base}catch{return false}})();
  const cleanups=[];
  function on(target,type,callback,options){
    const guarded=event=>{if(active())callback(event);};
    target.addEventListener(type,guarded,options);
    cleanups.push(()=>target.removeEventListener?.(type,guarded,options));
  }
  const listeners=new Set();let state;
  function syncTabOverflow(){
    const maximum=Math.max(0,tablist.scrollWidth-tablist.clientWidth);
    tablist.dataset.canScrollLeft=String(maximum>1&&tablist.scrollLeft>1);
    tablist.dataset.canScrollRight=String(maximum>1&&tablist.scrollLeft<maximum-1);
  }
  function revealSelectedTab(){
    const tab=tabs[views.indexOf(state?.view||"standings")];
    const bounds=tablist.getBoundingClientRect(),rect=tab.getBoundingClientRect();
    if(rect.left<bounds.left+16)tablist.scrollLeft+=rect.left-bounds.left-16;
    else if(rect.right>bounds.right-16)tablist.scrollLeft+=rect.right-bounds.right+16;
    syncTabOverflow();
  }
  const tabScrollKey="football-conductor:competition-tabs-scroll:"+new URL(window.location.href).pathname.replace(/\/(standings|postseason|fixtures|stats|history|rules|awards|rewards|overview|teams)\/?$/,"");
  const legacyTabScrollKey=tabScrollKey.replace('football-conductor:','football-architect:');
  const saveTabScroll=value=>{try{sessionStorage.setItem(tabScrollKey,String(value));sessionStorage.removeItem(legacyTabScrollKey)}catch{}};
  let restoringTabScroll=true;
  let savedTabScroll=null;
  try{const valid=raw=>raw!==null&&raw.trim()!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;let raw=sessionStorage.getItem(tabScrollKey);if(!valid(raw)){const legacy=sessionStorage.getItem(legacyTabScrollKey);if(valid(legacy)){raw=legacy;saveTabScroll(raw)}}if(valid(raw))savedTabScroll=Number(raw)}catch{}
  on(tablist,"scroll",()=>{syncTabOverflow();if(restoringTabScroll)return;saveTabScroll(tablist.scrollLeft)},{passive:true});
  on(window,"pagehide",()=>{if(restoringTabScroll)return;saveTabScroll(tablist.scrollLeft)});
  // Keep the selected view visible when viewport size or tab layout changes.
  // Refresh and same-width observers retain the exact saved tab-strip offset.
  // A genuine viewport-width change may reveal the active tab again.
  let previousTabWidth=tablist.clientWidth;
  const revealAfterRestoration=()=>{
    const width=tablist.clientWidth,changed=Math.abs(width-previousTabWidth)>1;
    previousTabWidth=width;
    if(changed&&!restoringTabScroll)revealSelectedTab();
    else syncTabOverflow();
  };
  on(window,"resize",revealAfterRestoration);
  if(typeof ResizeObserver!=="undefined"){
    const observer=new ResizeObserver(()=>{if(active())revealAfterRestoration();});
    observer.observe(tablist);cleanups.push(()=>observer.disconnect());
  }
  // CAL-IMP-04: validated return context; no external or legacy route.
  const rawReturn=new URL(window.location.href).searchParams.get('calendarReturn')||prebootSnapshot?.calendarReturn;
  let calendarReturn=null;
  if(rawReturn){
    try{const u=new URL(rawReturn,window.location.origin),p=u.searchParams;
      if(u.origin===window.location.origin&&u.pathname==='/calendar'&&p.get('season')==='1'&&
        /^(?:[1-9]|[1-4][0-9]|5[0-6])$/.test(p.get('day')||'')&&
        ['season','week'].includes(p.get('calendarView'))&&
        ['all','national','international','sovereign','federation'].includes(p.get('competition'))&&
        (!p.has('division')||/^(it|eng|es|de|fr|pt|nl|br)-[12]$/.test(p.get('division'))))
        calendarReturn=u.pathname+u.search;
    }catch{}
  }
  const returnHost=byId('app-fixtures-toolbar');
  if(calendarReturn&&returnHost){const a=document.createElement('a');a.href=calendarReturn;a.textContent='← Calendar';returnHost.append(a);cleanups.push(()=>a.remove());}
  let pendingDefaultMatchday=!new URL(window.location.href).searchParams.has("matchday")&&!prebootFixtureRound;
  let explicitSeason=false;
  // Seasons 2–4 are isolated DEV previews, never public competition seasons.
  const devSeasons=(document.documentElement.dataset.fcDevSeasons||"").split(",").filter(x=>/^[1-9]\d*$/.test(x));
  let availableSeasons=[...new Set(["1",...(window.fcDebugEnabled!==true?[]:devSeasons)])];
  const initialLimit=Number(document.documentElement.dataset.fcDevCurrentSeason);
  if(window.fcDebugEnabled===true&&devSeasons.length&&Number.isInteger(initialLimit)&&initialLimit>=0)
    availableSeasons=availableSeasons.filter(id=>Number(id)<=Math.max(1,initialLimit));
  let serverSeason=Number.isInteger(window.fcCompetitionInitialSeason)&&window.fcCompetitionInitialSeason>=1&&window.fcCompetitionInitialSeason<=2
    ?window.fcCompetitionInitialSeason:null;
  if((window.fcDebugEnabled!==true||devSeasons.length===0)&&serverSeason!==null)
    availableSeasons=Array.from({length:serverSeason},(_,i)=>String(i+1));
  let latestSeason=availableSeasons.reduce((a,b)=>Number(a)>Number(b)?a:b);
  const publicRoute=()=>window.fcDebugEnabled!==true||devSeasons.length===0;
  const confirmedPublicWorld=()=>{
    const snapshot=window.fcWorldState?.get?.();
    return snapshot?.source==='authoritative'&&Number.isInteger(snapshot.world?.seasonNumber)?snapshot.world:null;
  };
  // Public season numbers are not valid display values until the canonical
  // clock has resolved. A requested ?season=999 must never flash in the picker.
  let publicSeasonConfirmed=Boolean(confirmedPublicWorld())||serverSeason!==null||
    new URL(window.location.href).searchParams.get('season')==='1';
  // Season 1 is a provisional display context, not an official calendar/history.
  const configuredChoices=()=>window.fcCompetitionContext&&window.fcCompetitionRules?.fixtureChoices(window.fcCompetitionContext.definition);
  const validFixtureRound=value=>{const choices=configuredChoices();return choices?choices.some(c=>c.value===value):model.validRound(value)||value==="playoffs"||value==="playout"};
  // Cup URLs identify grouped phases; :1/:2 tokens are internal or legacy only.
  const normalizeCupRound=value=>{
    if(routePath().kind!=="cup"||typeof value!=="string")return value;
    const phase=/^(playoffs|quarterfinals|semifinals|final)(?::[12])?$/.exec(value);
    return phase?phase[1]+":1":value;
  };
  function read(){
    const params=new URL(window.location.href).searchParams;
    const round=normalizeCupRound(params.get("matchday")??prebootFixtureRound),parsed=routePath();
    const explicit=window.location.pathname.replace(/\/index\.html$/,"").replace(/\/+$/,"")!==parsed.base?parsed.view:null;
    const currentLimit=publicRoute()?(confirmedPublicWorld()?.seasonNumber??serverSeason):Number(latestSeason);
    const choice=routes.resolveSeasonQuery(params,currentLimit);
    explicitSeason=choice.explicit;
    const requested=String(choice.season??latestSeason);
    return {season:devSeasons.length&&window.fcDebugEnabled===true&&!availableSeasons.includes(requested)?latestSeason:requested,
      view:views.includes(explicit)?explicit:views.includes(params.get("view"))?params.get("view"):"standings",
      matchday:validFixtureRound(round)?round:/^[1-9]\d*$/.test(round||"")&&validFixtureRound(Number(round))?Number(round):1};
  }
  function apply(next,{replace=false,focus=false}={}){
    if(!active())return;
    const previousView=state?.view;
    state={...next,matchday:normalizeCupRound(next.matchday)};
    if(devSeasons.length&&window.fcDebugEnabled===true&&!availableSeasons.includes(state.season)){
      state.season=latestSeason;explicitSeason=false;
    }
    // Only the canonical public world may clamp a future deep link; until it
    // arrives keep the static shell visible without assuming Season 1.
    const world=publicRoute()?confirmedPublicWorld():null;
    const knownLimit=world?.seasonNumber??(publicRoute()?serverSeason:null);
    if(knownLimit!==null&&knownLimit!==undefined&&Number(state.season)>Math.max(1,knownLimit)){
      state.season=String(Math.max(1,knownLimit));explicitSeason=false;
    }
    const pendingPublicSeason=publicRoute()&&!publicSeasonConfirmed&&!world;
    const url=new URL(window.location.href);
    const identity=routePath();
    url.pathname=routes.buildRoute({kind:identity.kind,id:identity.base.slice("/competitions/".length),view:state.view});
    // Preserve unrelated query state and fragments across canonical subpage changes.
    url.searchParams.delete("view");
    // The standings breakdown belongs to Standings, not other competition views.
    if(state.view!=="standings")url.searchParams.delete("table");
    if(explicitSeason)url.searchParams.set("season",state.season);
    else url.searchParams.delete("season");
    if(state.view==="fixtures"){
      url.searchParams.delete("calendarReturn"); // Reject invalid external or stale return contexts.
      if(calendarReturn)url.searchParams.set("calendarReturn",calendarReturn);
      url.searchParams.set("matchday",identity.kind==="cup"&&typeof state.matchday==="string"?state.matchday.replace(/:1$/,""):String(state.matchday));
    }else{
      url.searchParams.delete("calendarReturn");
      url.searchParams.delete("matchday");
    }
    if(url.href!==window.location.href)window.history[replace?"replaceState":"pushState"]({faCompetitionRoute:base},"",url.href);
    const index=views.indexOf(state.view);
    // Preserve the physical combobox at first paint, but reserve its value
    // until a verified public clock chooses the displayed season.
    season.disabled=Boolean(pendingPublicSeason);
    season.setAttribute('aria-busy',String(Boolean(pendingPublicSeason)));
    document.documentElement.dataset.competitionView=state.view;
    // Do not replace a whole competition view with "Season unavailable".
    // The eventual verified world callback redirects future selections.
    document.documentElement.dataset.competitionSeasonUnavailable="false";
    seasonPicker.sync(pendingPublicSeason?"":state.season);seasonPicker.close();unavailable.hidden=true;
    unavailable.textContent='';unavailable.removeAttribute('data-app-i18n');
    seasonValue.dataset.seasonPending=String(Boolean(pendingPublicSeason));
    seasonValue.textContent=pendingPublicSeason?"":state.season;
    document.documentElement.dataset.fcCompetitionSeasonVerified=String(!pendingPublicSeason);
    seasonValue.removeAttribute("data-app-i18n");
    for(let i=0;i<tabs.length;i++){
      const active=i===index;
      tabs[i].setAttribute("aria-selected",String(active));tabs[i].tabIndex=active?0:-1;
      tabs[i].classList.toggle("is-active",active);panels[i].hidden=!active;
    }
    if(focus)tabs[index].focus({preventScroll:true});
    if(focus||(previousView!==undefined&&previousView!==state.view))revealSelectedTab();
    window.fcAppRenderLanguage?.();
    if(!pendingPublicSeason)window.fcCompetitionContextApi?.selectSeason(Number(state.season));
    for(const listener of listeners)listener({...state});
    // Notify DEV enhancements even when they initialize before this router.
    window.dispatchEvent(new CustomEvent("fc:competition-route-change",{detail:{...state}}));
  }
  function set(patch,options){
    if(!active())return;
    if(Object.hasOwn(patch,"matchday"))pendingDefaultMatchday=false;
    const next={...state,...patch};
    if(Object.hasOwn(patch,"season")){
      const current=publicRoute()?(confirmedPublicWorld()?.seasonNumber??serverSeason):Number(latestSeason);
      explicitSeason=!Number.isSafeInteger(current)||Number(next.season)!==Math.max(1,current);
    }
    if(!views.includes(next.view)||!/^[1-9]\d{0,8}$/.test(next.season)||
      !validFixtureRound(normalizeCupRound(next.matchday)))return;
    apply(next,options);
  }
  function followHistoryLink(href){
    if(!active())return false;
    let target;try{target=new URL(href,window.location.href);}catch{return false;}
    // Canonical History season links and queryless global Search results
    // can reuse this competition controller. A bare Search result resets to
    // the latest season; do not silently carry a calendar-return context.
    // Other query/hash/language transitions keep native semantics.
    const bare=target.search===''&&!calendarReturn;
    const historical=/^[1-9]\d{0,8}$/.test(target.searchParams.get('season')||'')&&
      [...target.searchParams.keys()].every(key=>key==='season')&&target.searchParams.getAll('season').length===1;
    if(target.origin!==window.location.origin||target.username||target.password||target.hash||target.pathname!==base+'/standings'||
       (!bare&&!historical))return false;
    if(target.href!==window.location.href){window.history.pushState({faCompetitionRoute:base},'',target.href);pendingDefaultMatchday=false;apply(read(),{replace:true,focus:true});}
    return true;
  }
  const routeApi=window.faCompetitionRoute={get:()=>({...state}),set,followHistoryLink,
    defaultMatchday(round){
      if(!active()||!pendingDefaultMatchday||state.view!=="fixtures"||!(availableSeasons.includes(state.season)))return;
      pendingDefaultMatchday=false;
      if(validFixtureRound(round))apply({...state,matchday:round},{replace:true});
    },
    subscribe(fn){if(!active())return ()=>{};listeners.add(fn);return ()=>listeners.delete(fn)}};
  tabs.forEach((tab,index)=>{
    on(tab,"click",()=>set({view:views[index]}));
    on(tab,"keydown",event=>{
      let next=index;
      if(event.key==="ArrowRight")next=(index+1)%tabs.length;
      else if(event.key==="ArrowLeft")next=(index-1+tabs.length)%tabs.length;
      else if(event.key==="Home")next=0;
      else if(event.key==="End")next=tabs.length-1;
      else return;
      event.preventDefault();set({view:views[next]},{focus:true});
    });
  });
  // Rebuild the available options when DEV progress changes, retaining one binding.
  function seasonOptions(){
    for(const option of seasonMenu.querySelectorAll("[data-menu-value]"))
      if(!availableSeasons.includes(option.dataset.menuValue))option.remove();
    for(const value of availableSeasons.filter(value=>!seasonMenu.querySelector(`[data-menu-value="${value}"]`))){
      const option=document.createElement("div");
      option.id="app-competition-season-option-"+value;option.className="language-option";
      option.setAttribute("role","option");option.dataset.menuValue=value;
      option.setAttribute("aria-selected","false");option.textContent=value;seasonMenu.append(option);
    }
    const options=[...seasonMenu.querySelectorAll("[data-menu-value]")]
      .sort((a,b)=>Number(b.dataset.menuValue)-Number(a.dataset.menuValue));
    options.forEach(option=>seasonMenu.append(option));return options;
  }
  const seasonPicker=window.fcBindCompetitionMenu(season,seasonMenu,seasonOptions(),value=>set({season:value}),
    byId("app-competition-season-control"),{signal:lifetime?.signal});
  routeApi.setPublicSeasonLimit=(limit,{selectLatest=false}={})=>{
    if(!active())return false;
    if(devSeasons.length&&window.fcDebugEnabled===true||!Number.isInteger(limit)||limit<0||limit>2)return false;
    serverSeason=Math.max(1,limit); // Verified public limit replaces a stale first-paint bootstrap.
    const next=Array.from({length:Math.max(1,limit)},(_,i)=>String(i+1));
    const validSelection=next.includes(state.season);
    const target=selectLatest||!explicitSeason||!validSelection?next.at(-1):state.season;
    if(!validSelection)explicitSeason=false;
    const wasConfirmed=publicSeasonConfirmed;
    publicSeasonConfirmed=true;
    if(wasConfirmed&&next.length===availableSeasons.length&&next.every((value,i)=>availableSeasons[i]===value)&&state.season===target)return true;
    availableSeasons=next;latestSeason=availableSeasons.at(-1);
    seasonPicker.update(seasonOptions());apply({...state,season:target},{replace:true});return true;
  };
  routeApi.setSeasonLimit=limit=>{
    if(!active())return false;
    if(window.fcDebugEnabled!==true)return false;
    if(limit!==0&&!devSeasons.includes(String(limit)))return false;
    const inactiveChanged=(document.documentElement.dataset.fcDevCurrentSeason==="0")!==(limit===0);
    document.documentElement.dataset.fcDevCurrentSeason=String(limit);
    const next=[...new Set(["1",...devSeasons])].filter(id=>Number(id)<=Math.max(1,limit));
    if(!inactiveChanged&&next.length===availableSeasons.length&&next.every(id=>availableSeasons.includes(id)))return true;
    availableSeasons=next;latestSeason=next.reduce((a,b)=>Number(a)>Number(b)?a:b);
    seasonPicker.update(seasonOptions());
    const validSelection=availableSeasons.includes(state.season);
    if(!validSelection)explicitSeason=false;
    apply({...state,season:explicitSeason&&validSelection?state.season:latestSeason},{replace:true});
    return true;
  };
  on(window,'fc:source-change',()=>{
    if(window.fcDebugEnabled!==true){
      // Switching away from Debug invalidates its clock before the public
      // /api/world response is verified. Never treat that unknown state as
      // world Season 0: it would wrongly redirect a valid Season 2 view to 1.
      // The authoritative loader's onWorld callback will apply the real limit.
      const verified=confirmedPublicWorld();
      if(verified)routeApi.setPublicSeasonLimit(verified.seasonNumber);
      else{
        publicSeasonConfirmed=false;
        season.disabled=true;season.setAttribute('aria-busy','true');
        seasonPicker.close();seasonPicker.sync('');
        seasonValue.textContent='';seasonValue.dataset.seasonPending='true';
        document.documentElement.dataset.fcCompetitionSeasonVerified='false';
      }
    }else routeApi.setSeasonLimit(Number(document.documentElement.dataset.fcDevCurrentSeason||0));
  });
  // Handle the verified world even if an invalid/future deep link could not
  // load sporting data. A later season transition updates seasonless routes.
  const unsubscribe=window.fcWorldState?.subscribe?.(snapshot=>{
    if(active()&&state&&snapshot?.source==='authoritative'&&snapshot.worldStatus==='ready'&&
      Number.isSafeInteger(snapshot.world?.seasonNumber))
      routeApi.setPublicSeasonLimit(snapshot.world.seasonNumber);
  });
  if(typeof unsubscribe==="function")cleanups.push(unsubscribe);
  on(window,"popstate",()=>{
    pendingDefaultMatchday=false;
    apply(read(),{replace:true});
  });
  function dispose(){
    if(disposed)return;
    if(!restoringTabScroll)try{sessionStorage.setItem(tabScrollKey,String(tablist.scrollLeft))}catch{}
    disposed=true;lifetime?.abort();seasonPicker.close();listeners.clear();
    while(cleanups.length)cleanups.pop()();
    if(window.faCompetitionRoute===routeApi){
      delete window.faCompetitionRoute;
      for(const key of ["competitionView","competitionSeasonUnavailable","fcCompetitionSeasonVerified","fcTabsRestored"])delete document.documentElement.dataset[key];
    }
    if(mounted?.dispose===dispose)mounted=null;
  }
  mounted={tablist,dispose};
  window.faCompetitionPrebootTabs?.dispose?.();
  try{apply(read(),{replace:true});}catch(error){dispose();throw error;}
  prebootFixtureRound=null;
  const restoreTabScroll=()=>{
    if(savedTabScroll!==null)tablist.scrollLeft=Math.min(savedTabScroll,Math.max(0,tablist.scrollWidth-tablist.clientWidth));
    syncTabOverflow();
  };
  const scheduleFrame=typeof window.requestAnimationFrame==="function"?window.requestAnimationFrame.bind(window):callback=>callback();
  restoreTabScroll();
  scheduleFrame(()=>{
    if(!active())return;
    restoreTabScroll();
    scheduleFrame(()=>{
      if(!active())return;
      restoreTabScroll();
      restoringTabScroll=false;
      // A saved scroll offset wins over automatic active-tab visibility on refresh.
      if(savedTabScroll===null)revealSelectedTab();else syncTabOverflow();
      document.documentElement.dataset.fcTabsRestored="true";
    });
  });
  return dispose;
  }
  window.fcMountCompetitionTabs=mountCompetitionTabs;
  mountCompetitionTabs();
})();
