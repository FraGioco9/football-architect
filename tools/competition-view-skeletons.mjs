import {viewSkeletonFirstPaint} from '../assets/competition-first-paint.mjs';
export {viewSkeletonFirstPaint};
import stats from '../assets/competition-stats.js';

// #983: only permanent controls exist before a verified read.
const scopeButton=(key,text)=>'<button type="button" disabled tabindex="-1" aria-pressed="false" data-app-i18n="'+key+'">'+text+'</button>';
export function renderViewSkeleton(d,view,variant){
 const key=variant||(view==='stats'?'stats-overview':view==='history'?'history-preview':'awards');
 const content=view==='stats'?stats.renderPendingNavigation(key.split('-')[1]):
  view==='history'?'<div class="app-history-dev"><section class="app-history-dev-section"><div class="app-history-record-controls">'+scopeButton('historySeasonLabel','Season')+scopeButton('historyAllTimeRecords','All-time')+'</div></section></div>':'';
 return '<div class="app-competition-view-skeleton" data-competition-skeleton-root="'+key+'"'+(view==='awards'?' aria-hidden="true"':'')+'>'+content+'</div>';
}
export function renderViewTemplates(d,view){
 const keys=view==='stats'?['stats-overview','stats-teams','stats-players']:view==='history'?['history-authoritative','history-preview']:['awards'];
 return keys.map(key=>'<template data-competition-skeleton="'+key+'">'+renderViewSkeleton(d,view,key)+'</template>').join('');
}
export function viewSkeletonScript(view){return '<script data-view-skeleton-first-paint="'+view+'">('+viewSkeletonFirstPaint.toString()+')('+JSON.stringify(view)+');</script>';}
