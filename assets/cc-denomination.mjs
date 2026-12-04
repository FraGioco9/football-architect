/** #830: shared, canonical denomination boundary. Canonical accounting stays in
 * base units; the public denomination has 1,000 CC per base unit.
 * Never call these helpers on amounts that are already in the target unit.
 * HTTP monetary values always use the public denomination. */
export const CC_DENOMINATION=Object.freeze({
 version:'cc-denomination-v2',
 baseVersion:'cc-base-v1',
 ccPerBase:1000,
});
export const MAX_BASE_FOR_PUBLIC_CC=Math.floor(Number.MAX_SAFE_INTEGER/CC_DENOMINATION.ccPerBase);
const factor=BigInt(CC_DENOMINATION.ccPerBase);

function integer(value){
 if(!Number.isSafeInteger(value))throw new RangeError('invalid_cc_integer');
 return value===0?0:value;
}

/** Convert signed amounts only once, including debits; fail closed on overflow. */
export function baseToCc(value){
 const n=integer(value);
 if(Math.abs(n)>MAX_BASE_FOR_PUBLIC_CC)throw new RangeError('cc_conversion_overflow');
 return n*CC_DENOMINATION.ccPerBase;
}

/** Writable amounts must preserve the approved base-unit granularity. */
export function ccToBaseExact(value){
 const n=integer(value);
 if(n%CC_DENOMINATION.ccPerBase!==0)throw new RangeError('cc_precision_not_supported');
 return integer(n/CC_DENOMINATION.ccPerBase);
}

export function nullableBaseToCc(value){
 return value===null?null:baseToCc(value);
}

/** Inclusive public market-value bounds, mapped onto integer base units.
 * Unlike financial writes, search endpoints accept arbitrary public integers.
 * An interval with no representable base value is explicitly empty. */
export function ccRangeToBase(min,max){
 for(const n of [min,max]){
  if(n!==undefined&&integer(n)<0)throw new RangeError('invalid_cc_range');
 }
 if(min!==undefined&&max!==undefined&&min>max)throw new RangeError('invalid_cc_range');
 const baseMin=min===undefined?undefined:Number((BigInt(min)+factor-1n)/factor);
 const baseMax=max===undefined?undefined:Number(BigInt(max)/factor);
 return {min:baseMin,max:baseMax,empty:baseMin!==undefined&&baseMax!==undefined&&baseMin>baseMax};
}
