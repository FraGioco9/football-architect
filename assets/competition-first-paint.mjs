// Shared, trusted competition prepaint. The generator serializes the original
// functions below unchanged; warm navigation calls them without executing HTML.
export function buildFixturesShellConfig(d,rules,view,calendarModel){
 const locales=['en','de','es','fr','it'];
 const calendar=calendarModel.createSeason(1);
 const nationalDays=calendar.days.filter(d=>d.events.some(e=>e.family==='national')).map(d=>d.day);
 const league=d.rules.phases.find(p=>p.rankOutcomes),rounds=rules.phaseMetrics(d,league.id).rounds;
 const choices=view.fixturesDisplayChoices(d).map(choice=>{
  let groups;
  if(typeof choice.value==='number')groups=[{count:d.capacity/2}];
  else if(d.category==='international'){
   const phase=d.rules.phases.find(p=>p.id===choice.phaseId),legs=Math.max(...phase.ties.map(t=>t.legs));
   groups=Array.from({length:legs},(_,i)=>({count:phase.ties.filter(t=>t.legs>i).length,...(legs===1?{}:{key:i===0?'postseasonFirstLeg':'postseasonSecondLeg',label:i===0?'First leg':'Second leg'})}));
  }
  else{
   const phases=d.rules.phases.filter(p=>p.type==='knockout');
   const ties=phases[0].ties.filter(t=>t.legs===2).length;
   groups=[{count:ties,key:'postseasonFirstLeg',label:'First leg'},{count:ties,key:'postseasonSecondLeg',label:'Second leg'}];
   if(phases.some(p=>p.ties.some(t=>t.legs===1)))groups.push({count:1,key:'postseasonFinal',label:'Final'});
  }
  return {value:choice.value,aliases:rules.fixtureChoices(d).filter(c=>typeof c.value==='string'&&c.phaseId===choice.phaseId).map(c=>String(c.value)),key:typeof choice.value==='number'?'league':choice.value,groups,
   labels:Object.fromEntries(locales.map(locale=>[locale,view.fixturesChoiceLabel(d,choice,locale)]))};
 });
 return {international:d.category==='international',rounds,choices,nationalDays,
  currentByDay:Array.from({length:57},(_,day)=>day&&d.rules.phases.every(p=>Array.isArray(p.calendarEvents))?rules.currentFixtureChoice(d,calendar,{current:{season:1,day}}):null)};
}
// Pure and serializable, shared by generator tests and the synchronous browser bootstrap.

export function resolveFixtureSelection(config,options={}){
 const explicit=config.choices.find(c=>String(c.value)===String(options.matchday)||c.aliases.includes(String(options.matchday))||(config.international&&typeof c.value==="string"&&c.value.split(":")[0]===String(options.matchday)));
 if(explicit)return explicit;
 if(options.matchday!==undefined&&options.matchday!==null)return config.choices[0];
 let selected=1;
 if(Number.isInteger(options.currentSeason)&&options.currentSeason>0){
  const viewed=Number(options.season)||options.currentSeason;
  if(config.international){
   if(viewed===options.currentSeason)selected=config.currentByDay[options.day||1]||1;
  }else{
   const played=Number.isInteger(options.day)&&options.day>=1&&options.day<=56?config.nationalDays.filter(day=>day<=options.day).length:options.matchdays||0;
   selected=played>=config.rounds?config.choices.find(c=>typeof c.value==='string')?.value||config.rounds:viewed===options.currentSeason?Math.min(config.rounds,played+1):1;
  }
 }
 return config.choices.find(c=>c.value===selected||c.aliases.includes(String(selected)))||config.choices[0];
}

export function fixturesShellBootstrap(config,resolve){
 const skeleton=document.getElementById('app-fixtures-skeleton');
 if(!skeleton)return;
 const picker=document.getElementById('app-fixtures-picker');
 const number=document.getElementById('app-fixtures-round-number');
 const label=document.getElementById('app-fixtures-round-label');
 const params=new URLSearchParams(location.search);
 const options={...window.faFixturesInitialProgress,matchday:params.get('matchday'),season:params.get('season')};
 let shape;
 function select(value){
  const choice=config.choices.find(c=>String(c.value)===String(value)||c.aliases.includes(String(value)));
  if(!choice)return;
  if(shape!==choice.key){
   const template=document.querySelector('[data-fixtures-skeleton-template="'+choice.key+'"]');
   if(template)skeleton.replaceChildren(template.content.cloneNode(true));
   shape=choice.key;
  }
  const language=document.documentElement.lang||'en';
  const numeric=typeof choice.value==='number';
  label.hidden=!numeric;
  if(numeric)label.textContent=(choice.labels[language]||choice.labels.en).slice(0,-String(choice.value).length).trim();
  number.textContent=numeric?String(choice.value):(choice.labels[language]||choice.labels.en);
  if(numeric)delete number.dataset.competitionFixtureChoice;else number.dataset.competitionFixtureChoice=String(choice.value);
  for(const option of picker.querySelectorAll('[data-fixture-round-choice]'))option.setAttribute('aria-selected',String(option.dataset.fixtureRoundChoice===String(choice.value)));
  window.faFixturesInitialChoice=choice.value;
 }
 select(resolve(config,options).value);
 window.faFixturesShell={select};
 if(document.documentElement.dataset.competitionView==='fixtures'){
  const panel=document.getElementById('competition-panel-fixtures');if(panel)panel.hidden=false;
  document.documentElement.removeAttribute('data-fc-competition-prepaint');
 }
}

export function viewSkeletonFirstPaint(view){
 const panel=document.getElementById('competition-panel-'+view);if(!panel)return;
 if(view==='stats'){
   const subviews=['overview','teams','players'];
   const selected=event=>{
    const button=event.target?.closest?.('[data-stats-view]');
    return button?.closest?.('[data-competition-skeleton-root]')?button:null;
   };
   const select=(value,focus)=>{
    if(!subviews.includes(value))return;
    panel.dataset.fcStatsSelectedView=value;
    const current=panel.querySelector('[data-competition-skeleton-root]');
    if(current&&current.dataset.competitionSkeletonRoot!=='stats-'+value){
     const template=document.querySelector('template[data-competition-skeleton="stats-'+value+'"]');
     if(template)current.replaceWith(template.content.cloneNode(true));
     window.faAppRenderLanguage?.();
    }
    if(focus)panel.querySelector('[data-competition-skeleton-root] [data-stats-view="'+value+'"]')?.focus({preventScroll:true});
    panel.dispatchEvent(new CustomEvent('fc:stats-shell-selection',{detail:value}));
   };
   panel.addEventListener('click',event=>{const button=selected(event);if(button)select(button.dataset.statsView,true);});
   panel.addEventListener('keydown',event=>{
    const button=selected(event);if(!button||event.altKey||event.ctrlKey||event.metaKey)return;
    const index=subviews.indexOf(button.dataset.statsView);
    const next=event.key==='ArrowRight'?subviews[(index+1)%3]:event.key==='ArrowLeft'?subviews[(index+2)%3]:event.key==='Home'?subviews[0]:event.key==='End'?subviews[2]:null;
    if(next===null)return;event.preventDefault();select(next,true);
   });
  }
  if(view==='history'&&window.fcDebugEnabled!==false&&
    document.documentElement.dataset.fcDevSeasons!==undefined&&
    document.documentElement.dataset.fcDevCurrentSeason==='0'){
  panel.querySelector('[data-competition-skeleton-root]')?.remove();
  panel.querySelector('[data-history-empty]')?.removeAttribute('hidden');
  panel.querySelector('[data-history-archive-empty]')?.removeAttribute('hidden');
  if(document.documentElement.dataset.competitionView===view){panel.hidden=false;document.documentElement.removeAttribute('data-fc-competition-prepaint');}
  return;
 }
 if(view==='history'){
  const template=document.querySelector('template[data-competition-skeleton="history-preview"]');
  const skeleton=panel.querySelector('[data-competition-skeleton-root]');
  if(template&&skeleton)skeleton.replaceWith(template.content.cloneNode(true));
 }
 if(view==='history'){
  const progress=window.faFixturesInitialProgress||{},skeleton=panel.querySelector('[data-competition-skeleton-root]');
  const last=Number(skeleton?.dataset.skeletonLastLeagueDay),rounds=Number(skeleton?.dataset.skeletonLeagueRounds);
  const devSeason=window.fcDebugEnabled!==false?document.documentElement.dataset.fcDevCurrentSeason:undefined;
  const knownSeason=devSeason??progress.currentSeason;
  const season=Number(knownSeason??1);
  const day=window.fcDevWorldClockSnapshot?.current?.day??progress.day;
  const knownCompleted=knownSeason!==undefined&&(day!==undefined||progress.matchdays!==undefined);
  const completed=Math.max(0,season-1+((last>0&&day>=last)||(!day&&rounds>0&&progress.matchdays>=rounds)?1:0));
  const archive=skeleton?.querySelector('.app-history-dev-archive');
  if(archive){
   // Unknown / zero completed-season count is still pending, not a verified empty.
   const needed=knownCompleted?Math.max(1,completed):1;
   const sample=archive.querySelector('[data-skeleton-archive-row]');
   while(sample&&archive.children.length<needed){
    const row=sample.cloneNode(true);
    row.dataset.skeletonArchiveRow=String(archive.children.length);
    archive.append(row);
   }
   for(const row of archive.querySelectorAll('[data-skeleton-archive-row]'))
    row.hidden=Number(row.dataset.skeletonArchiveRow)>=needed;
  }
 }
 if(document.documentElement.dataset.competitionView===view){panel.hidden=false;document.documentElement.removeAttribute('data-fc-competition-prepaint');}
}

// Parser-time Competition tab navigation: no manifest, world or external JS required.
// The full competition router takes over once its scripts are ready.
export function bootstrapCompetitionTabs() {
  const views = ['standings', 'postseason', 'fixtures', 'stats', 'history', 'rules', 'awards', 'rewards'];
  const route = /^\/competitions\/((?:it|eng|es|de|fr|pt|nl|br)-[12]|int-[12])(?:\/(?:standings|postseason|fixtures|stats|history|rules|awards|rewards|index\.html))?\/?$/;
  const initial = route.exec(location.pathname);
  if (!initial || window.faCompetitionPrebootTabs) return;
  const base = '/competitions/' + initial[1];
  const initialUrl = new URL(location.href);
  let fixtureRound = initialUrl.searchParams.get('matchday');
  let calendarReturn = initialUrl.searchParams.get('calendarReturn');

  function currentView() {
    const last = location.pathname.replace(/\/+$/, '').split('/').at(-1);
    const requested = new URL(location.href).searchParams.get('view');
    return views.includes(last) ? last : views.includes(requested) ? requested : 'standings';
  }
  function rememberFixtureContext() {
    const url = new URL(location.href);
    if (url.pathname.replace(/\/+$/, '').endsWith('/fixtures')) {
      fixtureRound = url.searchParams.get('matchday') || fixtureRound;
      calendarReturn = url.searchParams.get('calendarReturn') || calendarReturn;
    }
  }
  function paint(view, focus = false, reveal = false) {
    document.documentElement.dataset.competitionView = view;
    const bar = document.querySelector('#app-divisions > .app-competition-tabs');
    if (!bar) return;
    let activeTab = null;
    for (const tab of bar.querySelectorAll('[role="tab"]')) {
      const active = tab.id === 'competition-tab-' + view;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle('is-active', active);
      if (active) activeTab = tab;
    }
    for (const panel of document.querySelectorAll('#app-divisions > .app-competition-panel')) {
      panel.hidden = panel.id !== 'competition-panel-' + view;
    }
    if (focus) activeTab?.focus({ preventScroll: true });
    if (reveal && activeTab) {
      const bounds = bar.getBoundingClientRect();
      const rect = activeTab.getBoundingClientRect();
      if (rect.left < bounds.left + 16) bar.scrollLeft += rect.left - bounds.left - 16;
      else if (rect.right > bounds.right - 16) bar.scrollLeft += rect.right - bounds.right + 16;
      try { const key='football-conductor:competition-tabs-scroll:' + base; sessionStorage.setItem(key, String(bar.scrollLeft)); sessionStorage.removeItem(key.replace('football-conductor:','football-architect:')); } catch {}
    }
    const maximum = Math.max(0, bar.scrollWidth - bar.clientWidth);
    bar.dataset.canScrollLeft = String(maximum > 1 && bar.scrollLeft > 1);
    bar.dataset.canScrollRight = String(maximum > 1 && bar.scrollLeft < maximum - 1);
  }
  function select(view, focus = false) {
    if (!views.includes(view)) return;
    rememberFixtureContext();
    const before = new URL(location.href);
    const after = new URL(location.href);
    after.pathname = base + '/' + view;
    after.search = '';
    after.hash = '';
    if (view === 'fixtures' && calendarReturn) after.searchParams.set('calendarReturn', calendarReturn);
    if (before.searchParams.has('season')) after.searchParams.set('season', before.searchParams.get('season'));
    if (view === 'fixtures' && fixtureRound) after.searchParams.set('matchday', fixtureRound);
    if (after.href !== before.href) history.pushState(null, '', after.pathname + after.search);
    paint(view, focus, true);
  }
  function findTab(target) {
    const tab = target?.closest?.('[role="tab"]');
    const bar = document.querySelector('#app-divisions > .app-competition-tabs');
    return tab && bar?.contains(tab) && views.includes(tab.id?.replace(/^competition-tab-/, '')) ? tab : null;
  }
  function click(event) {
    if (window.faCompetitionRoute) return;
    const tab = findTab(event.target);
    if (tab) select(tab.id.slice('competition-tab-'.length));
  }
  function keydown(event) {
    if (window.faCompetitionRoute) return;
    const tab = findTab(event.target);
    if (!tab) return;
    const index = views.indexOf(tab.id.slice('competition-tab-'.length));
    const next = event.key === 'ArrowRight' ? (index + 1) % views.length
      : event.key === 'ArrowLeft' ? (index + views.length - 1) % views.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : -1;
    if (next < 0) return; // Native button click handles Enter and Space.
    event.preventDefault();
    select(views[next], true);
  }
  function popstate() {
    if (window.faCompetitionRoute) return;
    rememberFixtureContext();
    paint(currentView(), false, true);
  }
  document.addEventListener('click', click, true);
  document.addEventListener('keydown', keydown, true);
  window.addEventListener('popstate', popstate);
  window.faCompetitionPrebootTabs = {
    snapshot: () => ({ fixtureRound, calendarReturn }),
    dispose() {
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', keydown, true);
      window.removeEventListener('popstate', popstate);
      delete window.faCompetitionPrebootTabs;
    }
  };
}

const route=/^\/competitions\/((?:it|eng|es|de|fr|pt|nl|br)-[12]|int-[12])\/(standings|postseason|fixtures|stats|history|rules|awards|rewards)$/;
export function competitionFirstPaintSelection(pathname,search){
 const match=route.exec(pathname);if(!match)return null;
 const query=new URLSearchParams(search),cup=match[1].startsWith('int-');
 const valid=['overall','first','second','home','away','last5'];
 const requested=query.get('table'),excluded=cup?['first','second','last5']:[];
 return {id:match[1],view:match[2],table:valid.includes(requested)&&!excluded.includes(requested)?requested:'overall',excluded};
}
export function mountCompetitionFirstPaint(host,config){
 const selected=competitionFirstPaintSelection(location.pathname,location.search);
 if(!selected||!host||host.id!=='app-divisions'||document.getElementById('app-divisions')!==host||!config)return null;
 if(host.faDisposeCompetitionFirstPaint)return host.faDisposeCompetitionFirstPaint;
 const bar=host.querySelector(':scope > .app-competition-tabs');
 if(!bar)return null;
 const state=document.documentElement.dataset;
 state.competitionView=selected.view;state.competitionSeasonUnavailable='false';
 state.faStandingsLoading='true';state.fcHistoryLoading='true';
 for(const key of ['faStandingsKnownIdentity','faStatsLoading','faAwardsLoading'])delete state[key];
 for(const tab of bar.querySelectorAll('[role="tab"]')){
  const active=tab.id==='competition-tab-'+selected.view;
  tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;tab.classList.toggle('is-active',active);
 }
 for(const panel of host.querySelectorAll(':scope > .app-competition-panel'))panel.hidden=panel.id!=='competition-panel-'+selected.view;
 for(const button of host.querySelectorAll('[data-standings-subview]')){
  button.hidden=selected.excluded.includes(button.dataset.standingsSubview);
  button.setAttribute('aria-pressed',String(button.dataset.standingsSubview===selected.table));
 }
 try{
  const key='football-conductor:competition-tabs-scroll:/competitions/'+selected.id;
  const legacy=key.replace('football-conductor:','football-architect:');
  const valid=raw=>raw!==null&&raw.trim()!==''&&Number.isFinite(Number(raw))&&Number(raw)>=0;
  let saved=sessionStorage.getItem(key);
  if(!valid(saved)){
   const old=sessionStorage.getItem(legacy);
   if(valid(old)){saved=old;try{sessionStorage.setItem(key,old);sessionStorage.removeItem(legacy)}catch{}}
  }
  if(valid(saved))bar.scrollLeft=Math.min(Number(saved),Math.max(0,bar.scrollWidth-bar.clientWidth));
 }catch{}
 const maximum=Math.max(0,bar.scrollWidth-bar.clientWidth);
 bar.dataset.canScrollLeft=String(maximum>1&&bar.scrollLeft>1);
 bar.dataset.canScrollRight=String(maximum>1&&bar.scrollLeft<maximum-1);
 // Only canonical configuration and trusted functions; no downloaded script.
 fixturesShellBootstrap(config,resolveFixtureSelection);
 const rawFixtureShell=window.faFixturesShell;
 // History shell depends on DEV progress and must match the cold layout.
 viewSkeletonFirstPaint('history');viewSkeletonFirstPaint('awards');
 // Stats preboot is bound locally so disposal can fence detached buttons.
 const stats=host.querySelector('#competition-panel-stats');
 let disposed=false;
 const active=()=>!disposed&&host.isConnected!==false&&route.exec(location.pathname)?.[1]===selected.id;
 const fixtureShell=rawFixtureShell&&{select(value){if(active())rawFixtureShell.select(value);}};
 if(fixtureShell)window.faFixturesShell=fixtureShell;
 const selectStats=(value,focus)=>{
  if(!active()||!['overview','teams','players'].includes(value)||!stats)return;
  stats.dataset.fcStatsSelectedView=value;
  const current=stats.querySelector('[data-competition-skeleton-root]');
  if(current&&current.dataset.competitionSkeletonRoot!=='stats-'+value){
   const template=host.querySelector('template[data-competition-skeleton="stats-'+value+'"]');
   if(template)current.replaceWith(template.content.cloneNode(true));
   window.faAppRenderLanguage?.();
  }
  if(focus)stats.querySelector('[data-competition-skeleton-root] [data-stats-view="'+value+'"]')?.focus({preventScroll:true});
  stats.dispatchEvent(new CustomEvent('fc:stats-shell-selection',{detail:value}));
 };
 const statsButton=event=>{const b=event.target?.closest?.('[data-stats-view]');return b?.closest?.('[data-competition-skeleton-root]')?b:null};
 const click=event=>{const b=statsButton(event);if(b)selectStats(b.dataset.statsView,true)};
 const keydown=event=>{
  if(!active()||event.altKey||event.ctrlKey||event.metaKey)return;
  const b=statsButton(event);if(!b)return;
  const choices=['overview','teams','players'],index=choices.indexOf(b.dataset.statsView);
  const next=event.key==='ArrowRight'?choices[(index+1)%3]:event.key==='ArrowLeft'?choices[(index+2)%3]:event.key==='Home'?choices[0]:event.key==='End'?choices[2]:null;
  if(next){event.preventDefault();selectStats(next,true)}
 };
 stats?.addEventListener('click',click);stats?.addEventListener('keydown',keydown);
 // Keep the tabs interactive during asynchronous context/dependency loading.
 // The canonical full router will acquire and dispose this temporary binding.
 bootstrapCompetitionTabs();const preboot=window.faCompetitionPrebootTabs;
 delete state.fcCompetitionPrepaint;
 function dispose(){
  if(disposed)return;disposed=true;stats?.removeEventListener('click',click);stats?.removeEventListener('keydown',keydown);
  if(window.faCompetitionPrebootTabs===preboot)preboot?.dispose?.();
  if(window.faFixturesShell===fixtureShell){delete window.faFixturesShell;delete window.faFixturesInitialChoice;}
  if(host.faDisposeCompetitionFirstPaint===dispose)delete host.faDisposeCompetitionFirstPaint;
 }
 host.faDisposeCompetitionFirstPaint=dispose;return dispose;
}
