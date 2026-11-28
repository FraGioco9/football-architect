/** #830: presentation of PUBLIC ARC amounts only. No implicit scaling.
 * Exact financial text and compact display deliberately use separate APIs. */
const suffixes=Object.freeze({
 en:Object.freeze(['K','M','B']),
 it:Object.freeze([' mila',' mln',' mld']),
 de:Object.freeze([' Tsd.',' Mio.',' Mrd.']),
 es:Object.freeze([' mil',' M',' mil M']),
 fr:Object.freeze([' k',' M',' Md']),
});
const scales=[1000n,1000000n,1000000000n];
function localeKey(locale){
 const key=typeof locale==='string'?locale.toLowerCase().split(/[-_]/)[0]:'en';
 return Object.hasOwn(suffixes,key)?key:'en';
}
function localized(value,locale,maximumFractionDigits){
 return new Intl.NumberFormat(locale,{maximumFractionDigits,useGrouping:true}).format(value);
}
function valid(value){
 return Number.isSafeInteger(value);
}

/** Format the full signed integer, never round a confirmation or receipt. */
export function formatExactArc(value,locale='en'){
 return valid(value)?localized(value,localeKey(locale),0)+' $ARC':'—';
}

/** Compact amount with at most 2 decimals; round half up in magnitude, then
 * promote a rounded 1,000 to the next suffix. Null/invalid values stay absent.
 * Uses integer arithmetic so large values and threshold ties are deterministic. */
export function formatCompactArc(value,locale='en'){
 if(!valid(value))return '—';
 const key=localeKey(locale);
 const magnitude=BigInt(Math.abs(value));
 if(magnitude<scales[0])return formatExactArc(value,key);
 let index=magnitude>=scales[2]?2:magnitude>=scales[1]?1:0;
 const hundredths=scale=>(magnitude*100n+scale/2n)/scale;
 let rounded=hundredths(scales[index]);
 if(rounded>=100000n&&index<2)rounded=hundredths(scales[++index]);
 const number=Number(rounded)/100*(value<0?-1:1);
 return localized(number,key,2)+suffixes[key][index]+' $ARC';
}
