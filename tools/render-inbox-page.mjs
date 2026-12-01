/** Derive Inbox only from the canonical generated account shell. */
export function renderInboxPage(accountHtml,content){
 const source=accountHtml.replace(/\r\n/g,'\n');
 const main=/(id="main-content" tabindex="-1">\n)[\s\S]*?(      <\/main>)/;
 const settings='  <script src="/assets/account-settings.js" defer></script>\n';
 if(!main.test(source)||!source.includes(settings)||!source.includes('<title>Profile — Football Conductor</title>')||!content.includes('data-inbox-page'))throw Error('Missing canonical Inbox shell inputs');
 return source.replace(main,(_,start,end)=>start+content.replace(/\r\n/g,'\n')+end)
  .replace('<title>Profile — Football Conductor</title>','<title>Inbox — Football Conductor</title>')
  .replace('  <script src="/assets/account-ui.js"></script>\n','')
  .replace('  <script src="/assets/competition-tabs.js" defer></script>\n','')
  .replace(settings,'  <link rel="stylesheet" href="/assets/inbox-page.css">\n  <script type="module" src="/assets/inbox-page.mjs"></script>\n');
}
