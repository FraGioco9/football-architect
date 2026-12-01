// #591: canonical Admin Matches derived from the standard Admin child shell.
const labels={"matches":"Matches","matchesDescription":"Inspect official fixtures and results","season":"Season","competition":"Competition","status":"Status","all":"All","refresh":"Refresh","day":"Day","teams":"Teams","result":"Result","simulation":"Simulation","recordedAt":"Recorded at (UTC)","previous":"Previous","next":"Next","checking":"Loading matches…","denied":"Access denied.","failed":"Unable to load matches.","stale":"World changed. Refresh to continue.","unstarted":"The world has not started.","unpublished":"Fixtures have not been published.","empty":"No matching fixtures.","scheduled":"Scheduled","awaiting_participants":"Awaiting participants","completed":"Completed","evidence_unavailable":"Evidence unavailable","round":"Round","leg":"Leg","league":"League","promotionPlayoffs":"Playoffs","playoffs":"Playoffs","playout":"Playout","quarterfinals":"Quarter-finals","semifinals":"Semi-finals","final":"Final","tbd":"TBD","page":"Page","back":"Back to Admin"};
export function renderAdminMatches(){
 const label=key=>' data-admin-matches-copy="'+key+'"';
 const field=(key,control)=>'<div class="admin-licenses-field"><span id="matches-'+key+'-caption" class="admin-licenses-caption"'+label(key)+'>'+labels[key]+'</span>'+control+'</div>';
 const select=(key,values)=>field(key,'<select aria-labelledby="matches-'+key+'-caption" data-matches-filter="'+key+'" disabled>'+values.map(value=>'<option value="'+value+'"'+label(value)+'>'+labels[value]+'</option>').join('')+'</select>');
 const headings=['day','competition','teams','result','status','simulation','recordedAt'];
 const bars={day:1,competition:2,teams:2,result:1,status:1,simulation:1,recordedAt:2};
 const skeleton='<tr class="inspection-skeleton admin-matches-placeholder" aria-hidden="true">'+headings.map(key=>'<td data-matches-col="'+key+'">'+Array.from({length:bars[key]},(_,i)=>'<span class="app-skeleton-bar'+(i?' admin-matches-skeleton-secondary':'')+'"></span>').join('')+'</td>').join('')+'</tr>';
 return '<section class="app-panel inspection-panel admin-matches" data-admin-matches aria-busy="true">'+
 '<div class="admin-matches-toolbar"><span class="admin-matches-live" role="status" aria-live="polite" data-matches-message>'+labels.checking+'</span><button class="app-link app-link-secondary" type="button" data-matches-refresh'+label('refresh')+' disabled>'+labels.refresh+'</button></div>'+
 '<div class="admin-licenses admin-licenses-fields admin-matches-filters">'+field('season','<input type="number" inputmode="numeric" min="0" step="1" placeholder="—" aria-labelledby="matches-season-caption" data-matches-filter="season" disabled>')+select('competition',['all'])+select('status',['all','scheduled','awaiting_participants','completed','evidence_unavailable'])+'</div>'+
 '<div class="app-players-table-scroll inspection-table admin-matches-table" tabindex="0" role="region" aria-labelledby="admin-title" data-matches-scroll><table class="app-players-table" data-inspection-table><colgroup>'+headings.map(key=>'<col class="admin-matches-col-'+key+'">').join('')+'</colgroup><thead><tr>'+headings.map(key=>'<th scope="col"'+label(key)+(key==='day'?' aria-sort="descending"':'')+'>'+labels[key]+'</th>').join('')+'</tr></thead><tbody data-matches-rows>'+skeleton.repeat(10)+'</tbody></table></div>'+
 '<nav class="app-players-pagination" aria-label="Matches" data-matches-pagination><button type="button" class="app-players-page-button" data-matches-prev'+label('previous')+' disabled>'+labels.previous+'</button><span class="app-players-page-count" data-matches-page aria-live="polite"><span class="app-skeleton-bar"></span></span><button type="button" class="app-players-page-button" data-matches-next'+label('next')+' disabled>'+labels.next+'</button></nav></section>';
}

export function augmentMatchesDirectory(html){
 const anchor='>Reset</a></section></div>';
 if(!html.includes(anchor)||html.includes('data-admin-panel="matches"'))throw Error('Missing or duplicate Admin Matches directory anchor');
 const card='<section class="app-panel admin-directory-card" data-admin-panel="matches" hidden aria-labelledby="admin-card-matches-title"><h2 id="admin-card-matches-title" data-admin-matches-copy="matches">'+labels.matches+'</h2><p data-admin-matches-copy="matchesDescription">'+labels.matchesDescription+'</p><a class="app-link app-link-primary" href="/admin/matches" data-admin-card="matches" data-admin-matches-copy="matches">'+labels.matches+'</a></section>';
 return html.replace(anchor,'>Reset</a></section>'+card+'</div>').replace('</head>','  <script type="module" src="/assets/admin-matches.mjs"></script>\n</head>');
}

export function renderMatchesShell(html){
 const begin=html.indexOf('<section class="admin-contracts" data-admin-contracts'),end=html.indexOf('\n        </section>\n      </main>',begin);
 if(begin<0||end<=begin)throw Error('Missing canonical Admin shell');
 html=html.slice(0,begin)+renderAdminMatches()+html.slice(end);
 html=html.replace('<title>Admin Contracts — Football Conductor</title>','<title>Admin Matches — Football Conductor</title>').replace('<h1 id="admin-title" class="app-page-title">Contracts</h1>','<h1 id="admin-title" class="app-page-title" data-admin-matches-copy="matches">Matches</h1>');
 for(const src of ['players-nationality-tooltip.js','market-value-format.js','admin-contracts.js','admin-licenses.js'])html=html.replace('  <script src="/assets/'+src+'" defer></script>\n','');
 html=html.replace('  <link rel="stylesheet" href="/assets/admin-licenses.css">\n','');
 return html.replace('</head>','  <link rel="stylesheet" href="/assets/admin-licenses.css">\n  <link rel="stylesheet" href="/assets/admin-inspection.css">\n  <link rel="stylesheet" href="/assets/admin-matches.css">\n  <script src="/assets/admin-licenses.js" defer></script>\n  <script type="module" src="/assets/admin-matches.mjs"></script>\n</head>');
}
