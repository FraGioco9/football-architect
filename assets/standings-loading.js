/* Shared competition loading lifecycle; tokens prevent stale requests releasing newer loads. */
(function(root){
  const views=['stats','history','awards'];
  const viewLoadingKeys={stats:'fcStatsLoading',history:'fcHistoryLoading',awards:'fcAwardsLoading'};
  // Only a verified empty result for the selected season/revision may hide a skeleton.
  function confirmedEmpty(panel,context,route){
    return !!panel&&!!context&&panel.dataset.fcContentState==='empty'&&
      panel.dataset.fcContentSeason===String(context.selectedSeason)&&
      panel.dataset.fcContentRevision===String(context.revision??'')&&
      (!route?.season||String(route.season)===String(context.selectedSeason));
  }
  function createStandingsLoading(update,updateView=()=>{}){
    const pending=new Set(['bootstrap']),perView=new Map();let disposed=false;
    const sync=()=>{if(!disposed)update(pending.size>0);};
    const set=(source,loading)=>{if(disposed)return;loading?pending.add(source):pending.delete(source);sync();};
    sync();
    return Object.freeze({set,
      begin(){const token=Symbol('competition request');set(token,true);return ()=>set(token,false);},
      beginView(view){
        if(disposed||!views.includes(view))return ()=>{};
        const tokens=perView.get(view)||new Set(),token=Symbol(view);perView.set(view,tokens);tokens.add(token);updateView(view,true);
        return ()=>{if(!disposed&&tokens.delete(token))updateView(view,tokens.size>0);};
      },
      dispose(){if(disposed)return;disposed=true;pending.clear();perView.clear();}
    });
  }
  if(typeof module==='object'&&module.exports)module.exports={createStandingsLoading,confirmedEmpty};
  if(root.document&&!root.fcMountStandingsLoading){
    let mounted=null;
    function mountLoading(page=root.document){
    if(mounted)return mounted.page===page?mounted.dispose:null;
    const byId=id=>page===root.document?root.document.getElementById(id):page.querySelector("#"+id);
    const panels=new Map(["standings","fixtures","postseason",...views].map(view=>[view,byId("competition-panel-"+view)]));
    let disposed=false,requestsLoading=true;const local={};
    function syncSkeleton(view,loading){
      const panel=panels.get(view);
      if(!panel?.querySelector||!page.querySelector)return;
      let current=panel.querySelector('[data-competition-skeleton-root]');
      if(!loading||view!=='history'&&confirmedEmpty(panel,root.fcCompetitionContext,root.fcCompetitionRoute?.get?.())){current?.remove();return;}
      const preview=root.fcDebugEnabled===true&&root.document.documentElement.dataset.fcDevSeasons!==undefined;
      const season=Number((preview?root.document.documentElement.dataset.fcDevCurrentSeason:undefined)??(preview?root.fcFixturesInitialProgress?.currentSeason:undefined)??1);
      if(view==='history'&&preview&&season===0){
        current?.remove();
        panel.querySelector('[data-history-empty]')?.removeAttribute('hidden');
        panel.querySelector('[data-history-archive-empty]')?.removeAttribute('hidden');
        return;
      }
      const selected=view==='stats'?(['overview','teams','players'].includes(panel.dataset.fcStatsSelectedView)?panel.dataset.fcStatsSelectedView:(panel.querySelector('[data-stats-view][aria-pressed="true"]')?.dataset.statsView||'overview')):null;
      const key=view==='stats'?'stats-'+selected:view==='history'?'history-preview':'awards';
      if(current?.dataset.competitionSkeletonRoot!==key){
        const template=page.querySelector('template[data-competition-skeleton="'+key+'"]');
        if(template){current?.remove();panel.append(template.content.cloneNode(true));current=panel.querySelector('[data-competition-skeleton-root]');root.fcAppRenderLanguage?.();}
      }
    }
    const render=()=>{
      if(disposed)return;
      const state=root.document.documentElement.dataset;
      const loading=requestsLoading||['fcDevStandingsPending','fcDebugPending','fcDevSeasonTransition'].some(key=>state[key]==='true');
      const history=panels.get('history');
      // A global bootstrap may settle before the History-specific provider.
      // Keep the real panel's shell until its own data/verified empty state is committed.
      const historyPending=history?.dataset.fcHistoryContentReady!=='true';
      const historyBusy=loading||Boolean(local.history)||historyPending;
      if(state.fcStandingsLoading!==String(loading))state.fcStandingsLoading=String(loading);
      if(state.fcHistoryLoading!==String(historyBusy))state.fcHistoryLoading=String(historyBusy);
      for(const view of ['standings','fixtures','postseason',...views]){
        const busy=view==='history'?historyBusy:loading||Boolean(local[view]);
        const panel=panels.get(view);
        if(panel&&panel.getAttribute('aria-busy')!==String(busy))panel.setAttribute('aria-busy',String(busy));
        if(views.includes(view))syncSkeleton(view,busy);
        if(view==='stats')panels.get(view)?.fcSyncStatsNavigation?.();
      }
      // Scope controls stay neutral until the real provider settles.
      if(history?.querySelectorAll){
       const pending=historyBusy&&!(state.fcDevSeasons!==undefined&&state.fcHistoryStatic==='true');
       const scope=history.dataset.historyRecordScope==='all-time'?'all-time':'season';
       for(const button of history.querySelectorAll('.app-history-record-controls button')){
        const disabled=pending||!!button.closest('[data-competition-skeleton-root]');
        const pressed=String(!disabled&&button.dataset.historyRecordScope===scope);
        if(button.disabled!==disabled)button.disabled=disabled;
        if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
       }
      }
    };
    // Explicit completion contract shared by public and DEV History presenters.
    // Loading CSS and DOM removal update together, so no intermediate blank frame.
    const setReady=root.fcHistorySetReady=ready=>{
      if(disposed)return;
      const panel=panels.get('history');
      if(panel)panel.dataset.fcHistoryContentReady=String(ready);
      render();
    };
    const api=root.fcStandingsLoading=createStandingsLoading(loading=>{requestsLoading=loading;render();},(view,loading)=>{
      local[view]=loading;root.document.documentElement.dataset[viewLoadingKeys[view]]=String(loading);render();
    });
    const sourceObserver=new root.MutationObserver(render);sourceObserver.observe(root.document.documentElement,{attributes:true,
      attributeFilter:['data-fc-dev-standings-pending','data-fc-debug-pending','data-fc-dev-season-transition']});
    const observer=new root.MutationObserver(render);
    for(const view of views){const panel=panels.get(view);if(panel)observer.observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});}
    function dispose(){
      if(disposed)return;disposed=true;api.dispose();sourceObserver.disconnect?.();observer.disconnect?.();
      if(root.fcStandingsLoading===api){
        delete root.fcStandingsLoading;
        for(const key of ['fcStandingsLoading','fcHistoryLoading','fcStatsLoading','fcAwardsLoading'])delete root.document.documentElement.dataset[key];
      }
      if(root.fcHistorySetReady===setReady)delete root.fcHistorySetReady;
      if(mounted?.dispose===dispose)mounted=null;
    }
    mounted={page,dispose};return dispose;
    }
    root.fcMountStandingsLoading=mountLoading;
    if(root.document.getElementById('competition-panel-standings')||root.document.getElementById('competition-panel-history'))mountLoading();
  }
})(typeof window==='undefined'?globalThis:window);
