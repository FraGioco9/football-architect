/** Shared public match query contracts. No database or authentication dependencies. */
const competitionId=/^(?:(?:IT|ENG|ES|DE|FR|PT|NL|BR)-[12]|int-[12])$/;
const positiveSafeInteger=value=>/^[1-9][0-9]*$/.test(value)&&Number.isSafeInteger(Number(value));
const invalid=()=>{throw new TypeError('invalid_public_request')};
export function parseMatchDirectoryQuery(raw){
 if(!/^\?(?:season=[1-9][0-9]{0,8}&day=(?:[1-9]|[1-4][0-9]|5[0-6])|day=(?:[1-9]|[1-4][0-9]|5[0-6])&season=[1-9][0-9]{0,8})$/.test(raw))invalid();
 const params=new URLSearchParams(raw);
 return {season:Number(params.get('season')),day:Number(params.get('day'))};
}
export function parseMatchContextQuery(raw){
 if(!/^\?(?:season=[1-9][0-9]{0,8}&competition=[A-Za-z0-9-]+|competition=[A-Za-z0-9-]+&season=[1-9][0-9]{0,8})$/.test(raw))invalid();
 const params=new URLSearchParams(raw),season=params.get('season'),competition=params.get('competition');
 if(!competitionId.test(competition))invalid();
 return {season:Number(season),competition};
}
export function parsePlayerMatchesQuery(raw=''){
 const params=new URLSearchParams(raw),keys=[...params.keys()];
 if(keys.some(key=>!['season','competition','limit','cursor'].includes(key))||new Set(keys).size!==keys.length)invalid();
 const season=params.get('season')??'all',competition=params.get('competition')??'all',limit=params.get('limit')??'20',cursor=params.get('cursor');
 if(!(season==='all'||positiveSafeInteger(season))||!(competition==='all'||competitionId.test(competition))||
    !/^(?:[1-9][0-9]?|100)$/.test(limit)||cursor!==null&&(!cursor||cursor.length>512))invalid();
 return {season:season==='all'?'all':Number(season),competition,cursor,limit:Number(limit)};
}
