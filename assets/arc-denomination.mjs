/** #891 temporary legacy ARC transport facade. Do not use for new consumers. */
import {CC_DENOMINATION,MAX_BASE_FOR_PUBLIC_CC,baseToCc,ccToBaseExact,nullableBaseToCc,ccRangeToBase} from './cc-denomination.mjs';
export const ARC_DENOMINATION=Object.freeze({version:'arc-denomination-v2',baseVersion:'arc-base-v1',arcPerBase:CC_DENOMINATION.ccPerBase});
export const MAX_BASE_FOR_PUBLIC_ARC=MAX_BASE_FOR_PUBLIC_CC;
function legacy(fn,args){try{return fn(...args)}catch(error){if(error instanceof RangeError)throw new RangeError(error.message.replaceAll('cc_','arc_'));throw error}}
export const baseToArc=value=>legacy(baseToCc,[value]);
export const arcToBaseExact=value=>legacy(ccToBaseExact,[value]);
export const nullableBaseToArc=value=>legacy(nullableBaseToCc,[value]);
export const arcRangeToBase=(min,max)=>legacy(ccRangeToBase,[min,max]);
