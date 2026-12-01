/* Passive club images, shared by standings, fixtures, Stats and History. */
(() => {
 'use strict';
 if(window.faClubCrestRendererReady)return;
 const catalog=window.faClubCrests;
 if(!catalog||typeof catalog!=='object')return;
 // Generated Match Detail uses only published IDs; older club pages still use
 // the validated canonical ID-to-path registry until their manifest cutover.
 const publishedIds=Array.isArray(catalog)?new Set(catalog):null;
 const rendered=new WeakMap();
 function render(host){
  const id=host.dataset.clubCrest;
  // The catalogue proves membership; the URL is derived from the public key.
  const key=typeof id==='string'?id.match(/^([A-Z]{2,3})-([1-9]\d*)$/):null;
  const expected=key?'assets/clubs/'+key[1]+'/'+key[2]+'/crest.svg':null;
  const allowed=publishedIds?publishedIds.has(id):Object.hasOwn(catalog,id)&&catalog[id]===expected;
  const asset=expected&&allowed?expected:null;
  if(rendered.has(host)&&rendered.get(host)===asset)return;
  rendered.set(host,asset);
  const existing=host.querySelector?.('.app-club-crest-image');
  if(existing&&typeof asset==='string'&&existing.getAttribute('src')==='/'+asset){
   const loaded=()=>{if(host.contains(existing)){delete host.dataset.clubCrestPending;delete host.dataset.clubCrestFallback;host.dataset.clubCrestLoaded='true'}};
   const failed=()=>{if(host.contains(existing)){delete host.dataset.clubCrestPending;delete host.dataset.clubCrestLoaded;if(host.classList?.contains('club-crest')||host.classList?.contains('fa-crest-loading'))host.dataset.clubCrestFallback='true';existing.remove()}};
   if(existing.complete){if(existing.naturalWidth>0)loaded();else failed();}
   else{host.dataset.clubCrestPending='true';existing.addEventListener('load',loaded,{once:true});existing.addEventListener('error',failed,{once:true});}
   return;
  }
  for(const image of host.querySelectorAll('.app-club-crest-image'))image.remove();
  delete host.dataset.clubCrestLoaded;
  delete host.dataset.clubCrestPending;
  if(typeof asset!=='string'){if(host.classList?.contains('club-crest')||host.classList?.contains('fa-crest-loading'))host.dataset.clubCrestFallback='true';return;}
  if(!asset)return;
  host.dataset.clubCrestPending='true';
  const image=document.createElement('img');
  image.className='app-club-crest-image';image.alt='';image.draggable=false;
  image.decoding='async';
  image.addEventListener('load',()=>{
   if(host.contains(image)){delete host.dataset.clubCrestPending;delete host.dataset.clubCrestFallback;host.dataset.clubCrestLoaded='true'}
  },{once:true});
  image.addEventListener('error',()=>{
   if(host.contains(image)){delete host.dataset.clubCrestPending;delete host.dataset.clubCrestLoaded;if(host.classList?.contains('club-crest')||host.classList?.contains('fa-crest-loading'))host.dataset.clubCrestFallback='true';image.remove()}
  },{once:true});
  host.append(image);image.src='/'+asset;
 }
 function scan(root){
  if(root.matches?.('[data-club-crest]'))render(root);
  for(const host of root.querySelectorAll?.('[data-club-crest]')||[])render(host);
 }
 scan(document);
 new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes')render(record.target);
   else for(const node of record.addedNodes)scan(node);
  }
 }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-club-crest']});
 window.faClubCrestRendererReady=true;
})();
