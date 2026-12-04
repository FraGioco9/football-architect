/** #733 — predictable public image URLs from canonical IDs, never API links.
 * An ID is not approval: use published club membership and release-scoped
 * portrait allowlists before constructing an image request.
 */
const club=/^(IT|ENG|ES|DE|FR|PT|NL|BR)-([1-9]|[1-3][0-9]|40)$/;
// Theme-aware replacements are explicit, not inferred from arbitrary files.
export const themedCompetitionIds=Object.freeze(["int-1","int-2","IT-1","IT-2","ES-1","ES-2","FR-1","FR-2","ENG-1","ENG-2","DE-1","DE-2","PT-1","NL-1","NL-2","PT-2","BR-1","BR-2"]);
const themedCompetition=new Set(themedCompetitionIds);
const publishedCompetition=/^(?:(?:IT|ENG|ES|DE|FR|PT|NL|BR)-[12]|int-[12])$/;
export function clubCrestUrl(id,published){
 const match=typeof id==='string'?club.exec(id):null;
 return match&&published instanceof Set&&published.has(id)
  ?'/assets/clubs/'+match[1]+'/'+match[2]+'/crest.svg':null;
}
export function competitionLogoUrl(id,variant='compact',theme='light'){
 if(typeof id!=='string'||!publishedCompetition.test(id)||!['primary','compact'].includes(variant)||!['light','dark'].includes(theme))return null;
 const suffix=theme==='dark'&&themedCompetition.has(id)?'-dark':'';
 return '/assets/competitions/'+id+'/'+variant+suffix+'.svg';
}
export function playerPortraitUrl(id,approved){
 // Never infer V4.2 publication from a numeric ID or file existence.
 return Number.isSafeInteger(id)&&id>0&&approved instanceof Set&&approved.has(id)
  ?'/assets/players/portraits/'+id+'.webp':null;
}
