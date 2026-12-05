import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PUBLIC_CURRENCY} from '../assets/cc-amount-format.mjs';
import {parseRoute,buildRoute} from '../assets/routes-registry.mjs';
import {isAllowlistedPublicPath,publicRequestFile} from '../tools/publication-guard.mjs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Transfers route, generator and public artifact are canonical',()=>{
 assert.deepEqual(parseRoute('/transfers'),{kind:'page',canonical:'/transfers',redirect:false});
 assert.equal(buildRoute({kind:'page',id:'transfers'}),'/transfers');
 assert.equal(publicRequestFile('/transfers'),'transfers/index.html');
 for(const file of ['transfers/index.html','assets/transfers-page.css','assets/transfers-page.mjs','assets/transfers-discovery.mjs'])
  assert.equal(isAllowlistedPublicPath(file),true,file);
 const gen=read('tools/generate-app-pages.mjs');
 assert.match(gen,/writeOutput\("transfers\/index\.html",html\)/);
 const html=read('transfers/index.html');
 assert.match(html,/<title>Transfers — Football Conductor<\/title>/);
 assert.match(html,/id="transfers-filters"/);
 assert.match(html,/id="transfers-rows"/);
 assert.match(html,/src="\/assets\/transfers-page\.mjs"/);
 const players=read('players/index.html');
 const content=read('templates/transfers-content.html');
 assert.match(players, /href="\/transfers" data-shell-word="transfers"/);
 assert.doesNotMatch(players.split('<main')[1], /fc-transfers-from-players|href="\/transfers"/);
 assert.doesNotMatch(content, /href="\/players"|data-transfers-text="directory"/);
 assert.doesNotMatch(html, /fc-transfers-directory-link|data-transfers-text="directory"/);
 assert.doesNotMatch(html, /const onPlayers=path==='\/transfers'/);
 assert.doesNotMatch(html,/href="\/transfer-market"|\bBuy now\b|\bPlace bid\b/);
});

test('Transfers discovery only reads the public API and handles navigation safely',()=>{
 const source=read('assets/transfers-page.mjs');
 const discovery=read('assets/transfers-discovery.mjs');
 assert.match(source,/credentials:'omit'/);
 assert.match(source,/window\.addEventListener\('popstate'/);
 assert.match(source,/AbortController/);
 assert.match(source,/data-transfers-text/);
 assert.match(source,/document\.createElement\('a'\)/);
 assert.match(discovery,/\/api\/players\?/);
 assert.doesNotMatch(source,/method:'POST'|\/api\/market|transferFee|auction|wallet|buyNow/);
 for(const locale of ['en','de','es','fr','it']) assert.match(source,new RegExp('\\b'+locale+':\\{'));
});

test('Transfers market value is read-only, global and reserved before hydration',()=>{
 const html=read('transfers/index.html'),source=read('assets/transfers-page.mjs'),template=read('templates/transfers-content.html');
 for(const id of ['transfers-value-min','transfers-value-max','transfers-value-sort'])assert.ok(html.includes('id="'+id+'"'));
 assert.match(source,/import '\.\/market-value-format\.js'/);
 assert.equal((template.match(/fc-transfers-skeleton-value/g)||[]).length,(template.match(/class="fc-transfers-loading-row"/g)||[]).length);
 assert.match(template,/Market value \(Min, \{\{PUBLIC_CURRENCY_SYMBOL\}\}\)/);
 assert.match(source,/valuation\.formatCompactCc\(player\.market_value_cc,currentLocale\(\)\)/);
 assert.match(source,/navigate\(\{\.\.\.state,sort:order\?'market_value_cc':'',order,offset:0\}\)/);
 assert.doesNotMatch(source,/\.players\.sort\(/);
});

test('#763 all market value table tracks reserve seven-digit amounts without shrinking identity columns',()=>{
 const css=read('assets/app.css'),transfers=read('assets/transfers-page.css'),template=read('templates/transfers-content.html');
 const block=css.slice(css.indexOf('/* #763: Public Overview'));
 const widths=[...block.matchAll(/--app-players-market-width:(\d+)px/g)].map(m=>Number(m[1]));
 assert.deepEqual(widths,[196,172,172]);
 assert.match(transfers,/--fc-transfers-value-width:196px;min-width:824px/);
 assert.match(transfers,/--fc-transfers-value-width:172px;min-width:800px/);
 assert.match(transfers,/@media\(max-width:700px\)\{\.fc-transfers-table\{min-width:684px\}/);
 assert.match(transfers,/\.fc-transfers-table th,\.fc-transfers-table td\{box-sizing:border-box\}/);
 assert.match(transfers,/\.fc-transfers-table \.fc-transfers-value\{width:var\(--fc-transfers-value-width\);text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;vertical-align:middle\}/);
 assert.match(transfers,/\.fc-transfers-skeleton-value\{width:13ch;max-width:100%;margin-inline:auto\}/);
 assert.match(transfers,/\.fc-transfers-value \.app-players-sort-chevron\{left:calc\(100% \+ 5px\);right:auto\}/);
 assert.equal((template.match(/class="fc-transfers-value"><span class="fc-transfers-skeleton fc-transfers-skeleton-value"/g)||[]).length,0);
 // Budget seven digits, separators, space, currency token, cell padding and
 // a separate localized header/sort-arrow allowance. This is a conservative
 // static budget, not a browser font measurement.
 for(const [track,padding] of [[196,32],[172,32],[172,20],[172,12]]){
  assert.ok(track-padding>=140);
 }
});

test('#763 market value headers, amounts, missing values and loading bars share centered column anchors',()=>{
 const css=read('assets/app.css'),transfers=read('assets/transfers-page.css');
 const shared='.app-players-table:is([data-players-public]:not([data-players-table-mode="attributes"]),.club-roster-table[data-players-table-mode="overview"])';
 assert.ok(css.includes(shared+' :is(th,td).app-market-value-col{text-align:center;width:var(--app-players-market-width);vertical-align:middle}'));
 assert.ok(css.includes(shared+' th.app-market-value-col .app-players-sort-button{justify-content:center}'));
 assert.ok(css.includes(shared+' th.app-market-value-col .app-players-sort-chevron{left:calc(100% + 5px);right:auto}'));
 assert.match(css,/\.app-players-sort-chevron\{position:absolute/);
 assert.doesNotMatch(css,/app-market-value-col\{[^}]*text-align:right/);
 assert.match(transfers,/\.fc-transfers-value\{width:var\(--fc-transfers-value-width\);text-align:center;[^}]*vertical-align:middle/);
 assert.match(transfers,/\.fc-transfers-value \.app-players-sort-button\{justify-content:center\}/);
 assert.match(transfers,/\.fc-transfers-skeleton-value\{width:13ch;max-width:100%;margin-inline:auto\}/);
 assert.doesNotMatch(transfers,/\.fc-transfers-value\{[^}]*text-align:right/);
});

test('#920 Transfers only uses the explicitly allowlisted Free Agent asset for verified null affiliation',()=>{
 const source=read('assets/transfers-page.mjs'),css=read('assets/transfers-page.css');
 assert.match(source,/player\.affiliation==='free-agent'&&player\.clubKey===null/);
 assert.match(source,/image\.src='\/assets\/players\/free-agent\.svg'/);
 assert.match(source,/else tr\.append\(makeCell\('—'\)\)/);
 assert.match(css,/\.fc-transfers-table tbody td\{height:49px\}/);
 assert.equal(isAllowlistedPublicPath('assets/players/free-agent.svg'),true);
 assert.equal(publicRequestFile('/assets/players/free-agent.svg'),'assets/players/free-agent.svg');
 assert.equal(isAllowlistedPublicPath('assets/players/other.svg'),false);
});


test('Transfers contains the canonical generated template',()=>{
 const content=read('templates/transfers-content.html').replace(/\r\n/g,'\n').replaceAll('{{PUBLIC_CURRENCY_SYMBOL}}',PUBLIC_CURRENCY.symbol).trimEnd();
 assert.ok(read('transfers/index.html').includes(content.split('\n').map(line=>'        '+line).join('\n')));
});

 test('#983 Transfers pending state is silent while errors and verified empty stay available',()=>{
 const source=read('assets/transfers-page.mjs'),css=read('assets/transfers-page.css');
 assert.ok(source.includes("status.removeAttribute('data-transfers-text')"));
 assert.ok(source.includes("const retain=!!lastPage&&lastPageKey===key"));
 assert.ok(source.includes("if(!retain){lastPage=null;lastPageKey='';rows.replaceChildren()"));
 assert.ok(source.includes("lastPage=data;lastPageKey=url;drawRows(data)"));
 assert.doesNotMatch(read('templates/transfers-content.html'),/fc-transfers-loading-row|Loading players…/);
 assert.ok(source.includes("status.textContent=notice==='error'?c.error:notice==='stale'?c.stale:notice==='empty'?"));
 assert.ok(css.includes('#transfers-status[data-transfers-text="loading"],#transfers-status:empty,.fc-transfers-table-region[aria-busy="true"] .fc-transfers-loading-row{display:none!important}'));
 });
