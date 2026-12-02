// Public competition detail dependencies. No arbitrary source URLs, inline scripts,
// Admin reads or shell reinitialization. Imported classic IIFEs expose their existing
// mount APIs; the page controller owns each returned disposable instance.
import {buildFixturesShellConfig,mountCompetitionFirstPaint} from './competition-first-paint.mjs';
const definitions={
 'world-calendar-model.js':{ready:w=>w.faWorldCalendarModel,load:()=>import('./world-calendar-model.js')},
 'competition-rules.js':{ready:w=>w.faCompetitionRules,load:()=>import('./competition-rules.js')},
 'competition-rules-view.js':{ready:w=>w.faCompetitionRulesView,load:()=>import('./competition-rules-view.js')},
 'competition-model.js':{ready:w=>w.faCompetitionModel,load:()=>import('./competition-model.js')},
 'standings-loading.js':{ready:w=>w.fcMountStandingsLoading,load:()=>import('./standings-loading.js')},
 'competition-page.js':{ready:w=>w.fcMountCompetitionPage,load:()=>import('./competition-page.js')},
 'club-crests.js':{ready:w=>w.fcClubCrestRendererReady,load:()=>import('./club-crests.js')},
 'competition-tabs.js':{ready:w=>w.fcMountCompetitionTabs,load:()=>import('./competition-tabs.js')},
 'competition-history.js':{ready:w=>w.fcMountCompetitionHistoryUi,load:()=>import('./competition-history.js')},
 'competition-fixtures.js':{ready:w=>w.fcMountCompetitionFixtures,load:()=>import('./competition-fixtures.js')},
 'competition-stats.js':{ready:w=>w.fcCompetitionStats,load:()=>import('./competition-stats.js')},
 'competition-awards.js':{ready:w=>w.fcMountCompetitionAwards,load:()=>import('./competition-awards.js')},
 'international-cups.js':{ready:w=>w.fcInternationalCupsPaint,load:()=>import('./international-cups.js')},
 'provider-selectors-bootstrap.mjs':{ready:w=>w.fcProviderSelectors,load:()=>import('./provider-selectors-bootstrap.mjs')},
 'rewards-ui.mjs':{ready:w=>w.fcMountCompetitionRewards,load:()=>import('./rewards-ui.mjs')}
};
const shared=new Set(['landing.js','app.js','app-search.js']);
export function isCompetitionDetailDependency(name){return shared.has(name)||Object.hasOwn(definitions,name);}
export async function loadCompetitionDetailDependency(name,win=window){
 if(shared.has(name)){
  // Persistent navigation already owns the app/search shell; importing a
  // second classic initializer would duplicate document listeners.
  if(typeof win.faAppRenderView!=='function'||typeof win.faAppRenderLanguage!=='function')throw Error('Persistent shell unavailable');
  return;
 }
 if(!Object.hasOwn(definitions,name))throw Error('Unapproved competition dependency');
 const entry=definitions[name];if(!entry.ready(win))await entry.load();
 if(!entry.ready(win))throw Error('Unavailable competition dependency: '+name);
}
export async function prepareCompetitionDetail(competitionId,{win=window,fetchImpl=fetch}={}){
 if(!/^(?:(?:IT|ENG|ES|DE|FR|PT|NL|BR)-[12]|int-[12])$/.test(competitionId))throw Error('Invalid competition identity');
 for(const name of ['competition-model.js','world-calendar-model.js','competition-rules.js','competition-rules-view.js'])await loadCompetitionDetailDependency(name,win);
 const model=win.faCompetitionModel;
 const promise=win.faCompetitionManifestPromise||=(async()=>{
  const response=await fetchImpl('/competitions/_shared/compact.json',{credentials:'same-origin'});
  if(!response.ok)throw Error('Competition data unavailable');
  return model.expandCompactManifest(await response.json());
 })();
 let manifest;try{manifest=await promise;if(!model.validManifest(manifest))throw Error('Invalid competition catalogue');}
 catch(error){if(win.faCompetitionManifestPromise===promise)delete win.faCompetitionManifestPromise;throw error;}
 const definition=model.competitionById(manifest,competitionId);
 if(!definition||definition.id!==competitionId)throw Error('Unknown competition');
 const config=buildFixturesShellConfig(definition,win.faCompetitionRules,win.faCompetitionRulesView,win.faWorldCalendarModel);
 // Prepare mount entrypoints before the atomic shell commit. These libraries
 // are inert outside their existing cold page, and already loaded on a
 // competition route. No controller is mounted against fetched HTML.
 for(const name of ['standings-loading.js','competition-page.js','rewards-ui.mjs'])await loadCompetitionDetailDependency(name,win);
 return Object.freeze({id:definition.id,divisionId:definition.category==='domestic'?definition.id:null,config});
}
export function mountPreparedCompetitionDetail(host,prepared,{win=window}={}){
 if(!host||!prepared||!host.isConnected||typeof win.fcMountCompetitionPage!=='function'||typeof win.fcMountStandingsLoading!=='function'||typeof win.fcMountCompetitionRewards!=='function')return null;
 const first=mountCompetitionFirstPaint(host,prepared.config);if(typeof first!=='function')return null;
 let handle;
 try{
  handle=win.fcMountCompetitionPage({host,warm:true,sourceUrl:new URL('./competition-page.js',import.meta.url).href,
   competitionId:prepared.id,divisionId:prepared.divisionId,loadDependency:name=>loadCompetitionDetailDependency(name,win)});
  if(!handle){first();return null;}
  return handle;
 }catch(error){handle?.dispose();first();throw error;}
}
