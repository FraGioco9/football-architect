/** #830: presentation adapter for the canonical draft-5 Rewards schedule.
 * Inputs are base accounting units; allocation, rounding and certification
 * have already occurred. Outputs are new public ARC, never settlement inputs. */
import {baseToArc} from './arc-denomination.mjs';
import {formatCompactArc,formatExactArc} from './arc-amount-format.mjs';

export function rewardBaseToPublicArc(value,{average=false}={}){
 if(value===null)return null;
 if(!Number.isFinite(value)||value<0||(!average&&!Number.isSafeInteger(value)))return null;
 try{return baseToArc(average?Math.round(value):value)}catch{return null}
}
export function formatRewardBaseAmount(value,locale='en',{average=false,exact=false}={}){
 const amount=rewardBaseToPublicArc(value,{average});
 if(amount===null)return '—';
 return (average?'≈ ':'')+(exact?formatExactArc:formatCompactArc)(amount,locale);
}
