// #589 canonical derived Admin shell; no private rows in generated output.
const script='  <script src="/assets/admin-audit.js" defer></script>\n';
const dropdownScript='  <script src="/assets/admin-licenses.js" defer></script>\n';
const css='  <link rel="stylesheet" href="/assets/admin-licenses.css">\n  <link rel="stylesheet" href="/assets/admin-inspection.css">\n  <link rel="stylesheet" href="/assets/admin-audit.css">\n';
const field=(key,label,control)=>'<div class="admin-licenses-field"><span id="audit-'+key+'-caption" class="admin-licenses-caption" data-audit-copy="'+key+'">'+label+'</span>'+control+'</div>';
// Render the disabled shared-dropdown geometry before any deferred script runs.
const dropdown=(key,label,index,defaultKey,defaultLabel,options)=>'<select name="'+key+'" aria-labelledby="audit-'+key+'-caption" hidden tabindex="-1" aria-hidden="true" disabled>'+options+'</select><div class="language-control admin-licenses-dropdown" data-audit-dropdown-placeholder><button type="button" class="language-trigger admin-licenses-dropdown-trigger" role="combobox" aria-label="'+label+'" aria-haspopup="listbox" aria-expanded="false" aria-controls="admin-audit-dropdown-'+index+'" disabled><span class="admin-licenses-dropdown-value" data-audit-copy="'+defaultKey+'">'+defaultLabel+'</span><svg class="language-chevron" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="m5 7 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"></path></svg></button><div class="language-menu admin-licenses-dropdown-menu" id="admin-audit-dropdown-'+index+'" role="listbox" hidden></div></div>';
const cols=[['date','Date & time (UTC)'],['category','Category'],['operation','Operation'],['outcome','Outcome'],['id','ID']];
const categories=[['','All categories'],['calendar','Calendar'],['world','World'],['players','Players'],['permissions','Permissions'],['licenses','Licenses']];
const option=([key,label])=>'<option value="'+key+'" data-audit-copy="'+(key||'allCategories')+'">'+label+'</option>';
export function augmentAuditDirectory(html){
 const anchor=html.includes('data-admin-panel="monitoring"')?'Monitoring</a></section></div>':'Reset</a></section></div>';
 if(!html.includes(anchor))throw Error('Missing Admin audit card anchor');
 const card='<section class="app-panel admin-directory-card" data-admin-panel="audit" aria-labelledby="admin-card-audit-title" hidden><h2 id="admin-card-audit-title" data-audit-copy="audit">Audit</h2><p data-audit-copy="description">Inspect recorded administrative operations</p><a class="app-link app-link-primary" href="/admin/audit" data-admin-card="audit" data-audit-copy="audit">Audit</a></section>';
 return html.replace(anchor,anchor.slice(0,-6)+card+'</div>').replace('</head>',script+'</head>');
}
export function renderAdminAudit(){
 const skeleton='<tr class="inspection-skeleton" aria-hidden="true">'+cols.map(([key])=>'<td><span class="app-skeleton-bar"></span>'+(key==='date'?'<span class="app-skeleton-bar audit-skeleton-time"></span>':'')+'</td>').join('')+'</tr>';
 return '<section class="app-panel inspection-panel audit-panel" data-admin-audit data-audit-page-size="10" aria-busy="true">'+
 '<div class="audit-toolbar"><span class="audit-live" role="status" aria-live="polite" data-audit-status></span><button class="app-link app-link-secondary" type="button" data-audit-refresh data-audit-copy="refresh" disabled>Refresh</button></div>'+
 '<form class="admin-licenses admin-licenses-fields audit-filters" data-audit-filters autocomplete="off">'+
 field('category','Category',dropdown('category','Category',0,'allCategories','All categories',categories.map(option).join('')))+
 field('operation','Operation',dropdown('operation','Operation',1,'allOperations','All operations','<option value="" data-audit-copy="allOperations">All operations</option>'))+
 field('from','From (UTC)','<input type="date" name="from" aria-labelledby="audit-from-caption" disabled>')+
 field('to','To (UTC)','<input type="date" name="to" aria-labelledby="audit-to-caption" disabled>')+
 field('id','ID','<input name="id" maxlength="120" type="search" autocomplete="off" aria-labelledby="audit-id-caption" disabled>')+
 '<div class="audit-filter-actions"><button class="app-link app-link-secondary" type="button" data-audit-reset data-audit-copy="resetFilters" disabled>Reset filters</button><button class="app-link app-link-secondary" type="submit" data-audit-apply data-audit-copy="apply" disabled>Apply</button></div></form>'+
 '<div class="app-players-table-scroll inspection-table audit-table" tabindex="0" role="region" aria-labelledby="admin-title"><table class="app-players-table" data-inspection-table><thead><tr>'+cols.map(([key,label])=>'<th scope="col" data-audit-copy="'+key+'"'+(key==='date'?' aria-sort="descending"':'')+'>'+label+'</th>').join('')+'</tr></thead><tbody data-audit-rows>'+skeleton.repeat(10)+'</tbody></table></div>'+
 '<nav class="app-players-pagination" aria-label="Audit pages" data-audit-pagination><button type="button" class="app-players-page-button" data-audit-prev data-audit-copy="previous" disabled>Previous</button><span class="app-players-page-count" data-audit-page aria-live="polite"><span class="app-skeleton-bar"></span></span><button type="button" class="app-players-page-button" data-audit-next data-audit-copy="next" disabled>Next</button></nav>'+

 '<dialog class="inspection-blockers-dialog audit-id-dialog" data-audit-dialog aria-labelledby="audit-id-title"><h2 id="audit-id-title" data-audit-copy="id">ID</h2><p data-audit-full-id></p><button type="button" class="app-link app-link-secondary" data-audit-close data-audit-copy="close">Close</button></dialog></section>';
}
export function renderAuditShell(html){
 const begin=html.indexOf('<section class="admin-contracts" data-admin-contracts'),end=html.indexOf('\n        </section>\n      </main>',begin);
 if(begin<0||end<=begin)throw Error('Missing canonical Admin shell');
 html=html.slice(0,begin)+renderAdminAudit()+html.slice(end);
 html=html.replace('<title>Admin Contracts — Football Conductor</title>','<title>Admin Audit — Football Conductor</title>').replace('<h1 id="admin-title" class="app-page-title">Contracts</h1>','<h1 id="admin-title" class="app-page-title" data-audit-copy="audit">Audit</h1>');
 for(const src of ['players-nationality-tooltip.js','market-value-format.js','admin-contracts.js'])html=html.replace('  <script src="/assets/'+src+'" defer></script>\n','');
 return html.replace('</head>',css+dropdownScript+script+'</head>');
}
