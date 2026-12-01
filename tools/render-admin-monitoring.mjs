// Canonical static Monitoring renderer, called only from generate-app-pages.
const labels={monitoring:'Monitoring',monitoringDescription:'Inspect current services and world processing',checking:'Checking access…',refresh:'Refresh',services:'Services',environment:'Environment',pool:'Database pool',api:'Worker / API',db:'Database access',world:'World',season:'Season',day:'Day',phase:'Phase',revision:'Revision',published:'Calendar published',sportingDays:'Sporting days processed',sportingLast:'Last sporting record',processing:'Processing',mode:'Calendar mode',completed:'Completed events',remaining:'Remaining events',next:'Next event',nextDay:'Scheduled day',nextReady:'Next event ready',blocked:'Calendar blocked',lastEvent:'Last completed event',lastAt:'Completed at',telemetry:'Telemetry',errors:'API error history',uptime:'Uptime',resources:'Resource usage',cron:'Scheduled Worker executions',unavailable:'Unavailable'};
const copy=key=>'<span data-monitoring-copy="'+key+'">'+labels[key]+'</span>';
const value=key=>'<strong data-monitoring-value="'+key+'">—</strong>';
const row=key=>'<div class="inspection-status-row monitoring-row">'+copy(key)+value(key)+'</div>';
const fixed=key=>'<div class="inspection-status-row monitoring-row">'+copy(key)+copy('unavailable')+'</div>';
const metric=key=>'<div class="app-competition-stat-card app-competition-stat-card--compact inspection-metric">'+copy(key)+value(key)+'</div>';
const section=(key,body)=>'<section class="app-panel monitoring-section" aria-labelledby="monitoring-'+key+'"><h2 id="monitoring-'+key+'" data-monitoring-copy="'+key+'">'+labels[key]+'</h2>'+body+'</section>';
const scripts='  <link rel="stylesheet" href="/assets/admin-inspection.css">\n  <link rel="stylesheet" href="/assets/admin-monitoring.css">\n  <script src="/assets/admin-monitoring.js" defer></script>\n';
export function renderAdminMonitoring(){
 return '<section class="inspection-panel" data-admin-monitoring aria-busy="true"><div class="admin-summary inspection-summary"><p class="inspection-summary-label" role="status" aria-live="polite" data-monitoring-status>Checking access…</p><button type="button" class="app-link app-link-secondary" data-monitoring-refresh data-monitoring-copy="refresh" disabled>Refresh</button></div>'+
 section('services',['environment','pool','api','db'].map(row).join(''))+
 section('world','<div class="inspection-metrics monitoring-metrics">'+['season','day','phase','revision'].map(metric).join('')+'</div>'+['published','sportingDays','sportingLast'].map(row).join(''))+
 section('processing',['mode','completed','remaining','next','nextDay','nextReady','blocked','lastEvent','lastAt'].map(row).join(''))+
 section('telemetry',['errors','uptime','resources','cron'].map(fixed).join(''))+'</section>';
}
export function augmentMonitoringDirectory(html){
 const anchor='>Reset</a></section></div>';
 if(!html.includes(anchor)||html.includes('data-admin-panel="monitoring"'))throw Error('Missing or duplicate Admin Monitoring directory anchor');
 const card='<section class="app-panel admin-directory-card" data-admin-panel="monitoring" hidden aria-labelledby="admin-card-monitoring-title"><h2 id="admin-card-monitoring-title" data-monitoring-copy="monitoring">Monitoring</h2><p data-monitoring-copy="monitoringDescription">Inspect current services and world processing</p><a class="app-link app-link-primary" href="/admin/monitoring" data-admin-card="monitoring" data-monitoring-copy="monitoring">Monitoring</a></section>';
 return html.replace(anchor,'>Reset</a></section>'+card+'</div>').replace('</head>','  <script src="/assets/admin-monitoring.js" defer></script>\n</head>');
}
export function renderMonitoringShell(html){
 const begin=html.indexOf('<section class="admin-contracts" data-admin-contracts'),end=html.indexOf('\n        </section>\n      </main>',begin);
 if(begin<0||end<=begin)throw Error('Missing canonical Admin shell');
 html=html.slice(0,begin)+renderAdminMonitoring()+html.slice(end);
 html=html.replace('<title>Admin Contracts — Football Conductor</title>','<title>Admin Monitoring — Football Conductor</title>').replace('<h1 id="admin-title" class="app-page-title">Contracts</h1>','<h1 id="admin-title" class="app-page-title" data-monitoring-copy="monitoring">Monitoring</h1>');
 for(const src of ['players-nationality-tooltip.js','market-value-format.js','admin-contracts.js'])html=html.replace('  <script src="/assets/'+src+'" defer></script>\n','');
 return html.replace('</head>',scripts+'</head>');
}
