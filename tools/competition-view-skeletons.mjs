import {viewSkeletonFirstPaint} from '../assets/competition-first-paint.mjs';
export {viewSkeletonFirstPaint};
import calendarModel from '../assets/world-calendar-model.js';
import rules from '../assets/competition-rules.js';
// Decorative shells use the live component classes and known competition structure only.
import stats from '../assets/competition-stats.js';
const bar='<span class="app-skeleton-bar"></span>';
const label=(tag,key,text,cls='')=>'<'+tag+(tag==='button'?' type="button" disabled tabindex="-1"':'')+(cls?' class="'+cls+'"':'')+' data-app-i18n="'+key+'">'+text+'</'+tag+'>';
const recordKeys=[['historyBestAttack','Best attack in a season'],['historyBestDefence','Best defence in a season'],['historyMostSeasonWins','Most wins in a season'],['historyMostSeasonPoints','Most points in a season'],['historyBestGoalDifference','Best goal difference in a season'],['historyLargestTitleMargin','Largest title-winning points margin']];
const playerKeys=[["historyPlayerSeasonMvpAwards", "Most MVP awards in a season"], ["historyPlayerSeasonGoals", "Most goals in a season"], ["historyPlayerSeasonAssists", "Most assists in a season"], ["historyPlayerSeasonContributions", "Most goal contributions in a season"], ["historyPlayerSeasonCleanSheets", "Most clean sheets in a season"], ["historyPlayerSeasonAppearances", "Most appearances in a season"]];
// Use the same identity/metadata wrappers as hydrated record cards, so both
// club-name lines and the season retain their exact first-paint grid slots.
const recordSkeletonName=(classes,width)=>'<span class="'+classes+' app-view-skeleton-name-slot app-view-skeleton-'+width+'"><span aria-hidden="true">Club</span>'+bar+'</span>';
const recordSkeletonSeason=()=>'<span class="app-history-dev-season-link history-placeholder-season"><span>'+label('span','historySeasonLabel','Season')+' 1</span>'+bar+'</span>';
const recordSkeletonHolder=player=>player
 ?'<div class="app-history-player-footer app-view-skeleton-record-holder history-player-placeholder"><span class="fc-dev-stats-player-portrait app-view-skeleton-crest-slot" aria-hidden="true"></span><div class="app-history-player-labels"><div class="app-history-player-name-row">'+recordSkeletonName('app-history-player-name app-world-standing-club-link','player-name')+'</div><div class="app-history-player-context">'+recordSkeletonName('app-world-standing-club-link','player-club')+'</div></div>'+recordSkeletonSeason()+'</div>'
 :'<div class="app-history-record-holders"><div class="app-history-dev-record-entry app-view-skeleton-record-holder history-team-placeholder"><span class="app-world-club-identity"><span class="app-world-club-crest-placeholder app-view-skeleton-crest-slot" aria-hidden="true"></span><span class="app-history-tied-club">'+recordSkeletonName('app-world-club-name app-world-standing-club-link','team-name')+'</span></span>'+recordSkeletonSeason()+'</div></div>';
const renderRecordSkeletonCards=(items,player=false)=>'<div class="app-competition-stat-grid">'+items.map(([key,text])=>'<article class="app-competition-stat-card'+(player?' app-history-player-card':' app-history-dev-record')+'"'+(player?' data-history-filled="true"':'')+'>'+label('h5',key,text,'app-competition-stat-label')+'<strong class="app-competition-stat-value">'+bar+'</strong>'+recordSkeletonHolder(player)+'</article>').join('')+'</div>';
function renderHistorySkeletonMarkup(d){
 const club='<span class="app-world-club-identity"><span class="app-view-skeleton-crest-slot" aria-hidden="true"></span><span class="app-world-club-name">'+bar+'</span></span>';
 const sharedThird=['semifinals','final'].every(id=>d.rules.phases.some(phase=>phase.id===id));
 const cells='<span class="app-history-dev-season-link app-world-standing-club-link"><span class="app-history-dev-season">'+bar+'</span></span>'+
  Array.from({length:3},(_,i)=>'<span class="app-history-dev-archive-club'+(i===0?' app-history-dev-archive-champion':'')+'">'+
   label('span',['historyChampionLabel','historyRunnerUp','historyThirdPlace'][i],['Champion','Runner-up','Third place'][i],'app-history-dev-podium-label')+
   (i===2&&sharedThird?'<span class="app-history-dev-archive-clubs">'+club+club+'</span>':club)+'</span>').join('');
 const first=label('h3','historySeasonArchive','Season archive')+'<div class="app-world-standings app-view-skeleton-history-archive"><div class="app-history-dev-archive-head">'+['Season','Champion','Runner-up','Third place'].map((text,i)=>label('span',['historySeasonLabel','historyChampionLabel','historyRunnerUp','historyThirdPlace'][i],text)).join('')+'</div><ol class="app-history-dev-archive">'+Array.from({length:1},(_,i)=>'<li data-skeleton-archive-row="'+i+'"><div class="app-history-dev-season-button">'+cells+'</div></li>').join('')+'</ol></div>';
 const archiveSection='<section class="app-history-dev-section">'+first+'</section>';
 const recordsSection='<section class="app-history-dev-section"><div class="app-history-record-controls">'+label('button','historySeasonLabel','Season')+label('button','historyAllTimeRecords','All-time')+'</div><section class="app-history-record-group">'+label('h4','historyTeamRecords','Team records')+renderRecordSkeletonCards(recordKeys)+'</section><section class="app-history-record-group">'+label('h4','historyPlayerRecords','Player records')+renderRecordSkeletonCards(playerKeys,true)+'</section></section>';
 return '<div class="app-history-dev">'+recordsSection+archiveSection+'</div>';
}
const awards={champion:['honours','awardsChampion','Champion'],promotion:['honours','awardsPromotion','Direct Promotion'],playoff:['honours','awardsPlayoff','Playoff Winner'],manager:['excellence','awardsManager','Manager of the Season'],player:['excellence','awardsPlayer','Player of the Season'],young:['excellence','awardsYoung','Young Player of the Season'],boot:['performance','awardsBoot','Golden Boot'],assists:['performance','awardsAssists','Top Assists'],glove:['performance','awardsGlove','Golden Glove'],defender:['performance','awardsDefender','Defender of the Season'],midfielder:['performance','awardsMidfielder','Midfielder of the Season'],forward:['performance','awardsForward','Forward of the Season'],xi:['xi','awardsXi','Team of the Season']};
function renderAwardSkeletonCards(d){
 const sections={excellence:['awardsExcellence','Individual Excellence'],performance:['awardsPerformance','Performance & Position Awards'],xi:['awardsXi','Team of the Season']};
 let html='',previous;
 for(const id of d.rules.awards){
  const [section,key,text]=awards[id]||[];if(!section)continue;
  if(section!==previous){if(previous)html+='</div></section>';html+='<section class="fc-awards-section fc-awards-'+section+'">'+(sections[section]?label('h3',...sections[section],'fc-awards-section-title'):'')+'<div class="fc-awards-grid">';previous=section;}
  html+='<article class="fc-awards-card fc-awards-card-'+id+'" data-skeleton-award="'+id+'"><span class="fc-awards-medallion"></span>'+label('h4',key,text,'fc-awards-card-title')+(id==='xi'?'<div class="app-view-skeleton-awards-pitch"></div>':'')+'<span class="fc-awards-chip app-view-skeleton-award-recipient">'+bar+'</span></article>';
 }
 return '<div class="fc-awards">'+html+(previous?'</div></section>':'')+'</div>';
}
export function renderViewSkeleton(d,view,variant){
 const key=variant||(view==='stats'?'stats-overview':view==='history'?'history-preview':'awards');
 const league=d.rules.phases.find(p=>p.rankOutcomes),marker=league.calendarEvents?.at(-1);
 const lastDay=calendarModel.createSeason(1).days.find(day=>day.events.some(event=>event.marker===marker))?.day||0;
 const historyAttrs=key==='history-preview'?' data-skeleton-last-league-day="'+lastDay+'" data-skeleton-league-rounds="'+rules.phaseMetrics(d,league.id).rounds+'"':'';
 const content=view==='stats'?stats.renderSkeleton(key.split('-')[1]):view==='history'?renderHistorySkeletonMarkup(d):renderAwardSkeletonCards(d);
 return '<div class="app-competition-view-skeleton" data-competition-skeleton-root="'+key+'"'+historyAttrs+(view==='stats'?'':' aria-hidden="true"')+'>'+content+'</div>';
}
export function renderViewTemplates(d,view){
 const keys=view==='stats'?['stats-overview','stats-teams','stats-players']:view==='history'?['history-authoritative','history-preview']:['awards'];
 return keys.map(key=>'<template data-competition-skeleton="'+key+'">'+renderViewSkeleton(d,view,key)+'</template>').join('');
}
export function viewSkeletonScript(view){return '<script data-view-skeleton-first-paint="'+view+'">('+viewSkeletonFirstPaint.toString()+')('+JSON.stringify(view)+');</script>';}
