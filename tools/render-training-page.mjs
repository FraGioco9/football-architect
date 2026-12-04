/** Generated private shell: only static structure, no private club data. */
export function renderTrainingPage(accountHtml,content){
 const source=accountHtml.replace(/\r\n/g,'\n');
 const main=/(id="main-content" tabindex="-1">\n)[\s\S]*?(      <\/main>)/;
 const settings='  <script src="/assets/account-settings.js" defer></script>\n';
 if(!main.test(source)||!source.includes(settings)||!source.includes('<title>Profile — Football Conductor</title>')||!content.includes('id="training-page"'))throw Error('Missing canonical Training shell inputs');
 return source.replace(main,(_,start,end)=>start+content.replace(/\r\n/g,'\n')+end)
  .replace('<title>Profile — Football Conductor</title>','<title>Training — Football Conductor</title>')
  .replace('  <script src="/assets/account-ui.js"></script>\n','')
  .replace(settings,'  <link rel="stylesheet" href="/assets/training-page.css">\n  <script src="/assets/routes-registry.js" defer></script>\n  <script src="/assets/players-nationality-tooltip.js" defer></script>\n  <script src="/assets/players-mobile.js" defer></script>\n  <script type="module" src="/assets/training-page.mjs"></script>\n');
}
