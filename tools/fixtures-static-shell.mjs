// Shared generation/prepaint presentation. No sporting data is generated here.
import rules from '../assets/competition-rules.js';
import view from '../assets/competition-rules-view.js';
import calendarModel from '../assets/world-calendar-model.js';
import {buildFixturesShellConfig,resolveFixtureSelection,fixturesShellBootstrap} from '../assets/competition-first-paint.mjs';
export {resolveFixtureSelection,fixturesShellBootstrap};
export function fixturesShellConfig(d){return buildFixturesShellConfig(d,rules,view,calendarModel);}

const card='<li class="app-fixture-match" data-skeleton-fixture><div class="app-fixture-club app-fixture-home"><span class="app-fixtures-skeleton-crest"></span><span class="app-fixture-name"><span class="app-skeleton-bar"></span></span></div><div class="app-fixture-result"><span class="app-fixture-status"><span class="app-skeleton-bar"></span></span><span class="app-fixture-score"><span class="app-skeleton-bar"></span></span><span class="app-fixture-stadium"><span class="app-skeleton-bar"></span></span></div><div class="app-fixture-club"><span class="app-fixtures-skeleton-crest"></span><span class="app-fixture-name"><span class="app-skeleton-bar"></span></span></div></li>';
const rows=choice=>choice.groups.map(g=>(g.key?'<li class="app-fixture-stage"><h3 data-app-i18n="'+g.key+'">'+g.label+'</h3></li>':'')+Array(g.count).fill(card).join('')).join('');
export function renderFixturesSkeleton(d){
 const config=fixturesShellConfig(d),templates=[...new Map(config.choices.map(c=>[c.key,c])).values()];
 return '<ol id="app-fixtures-skeleton" class="app-fixtures-list app-fixtures-skeleton" aria-hidden="true">'+rows(config.choices[0])+'</ol>'+templates.map(c=>'<template data-fixtures-skeleton-template="'+c.key+'">'+rows(c)+'</template>').join('')+
  '<script data-fixtures-first-paint>('+fixturesShellBootstrap.toString()+')('+JSON.stringify(config)+','+resolveFixtureSelection.toString()+');</script>';
}
