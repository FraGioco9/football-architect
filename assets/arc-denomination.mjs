/** #830: shared, opt-in denomination boundary. Canonical accounting stays in
 * base units; the public denomination has 1,000 ARC per base unit.
 * Never call these helpers on amounts that are already in the target unit.
 * No existing endpoint is switched by importing this module. */
export const ARC_DENOMINATION=Object.freeze({
 version:'arc-denomination-v2',
 baseVersion:'arc-base-v1',
 arcPerBase:1000,
});
export const MAX_BASE_FOR_PUBLIC_ARC=Math.floor(Number.MAX_SAFE_INTEGER/ARC_DENOMINATION.arcPerBase);
const factor=BigInt(ARC_DENOMINATION.arcPerBase);

function integer(value){
 if(!Number.isSafeInteger(value))throw new RangeError('invalid_arc_integer');
 return value===0?0:value;
}

/** Convert signed amounts only once, including debits; fail closed on overflow. */
export function baseToArc(value){
 const n=integer(value);
 if(Math.abs(n)>MAX_BASE_FOR_PUBLIC_ARC)throw new RangeError('arc_conversion_overflow');
 return n*ARC_DENOMINATION.arcPerBase;
}

/** Writable amounts must preserve the approved base-unit granularity. */
export function arcToBaseExact(value){
 const n=integer(value);
 if(n%ARC_DENOMINATION.arcPerBase!==0)throw new RangeError('arc_precision_not_supported');
 return integer(n/ARC_DENOMINATION.arcPerBase);
}

export function nullableBaseToArc(value){
 return value===null?null:baseToArc(value);
}

/** Inclusive public market-value bounds, mapped onto integer base units.
 * Unlike financial writes, search endpoints accept arbitrary public integers.
 * An interval with no representable base value is explicitly empty. */
export function arcRangeToBase(min,max){
 for(const n of [min,max]){
  if(n!==undefined&&integer(n)<0)throw new RangeError('invalid_arc_range');
 }
 if(min!==undefined&&max!==undefined&&min>max)throw new RangeError('invalid_arc_range');
 const baseMin=min===undefined?undefined:Number((BigInt(min)+factor-1n)/factor);
 const baseMax=max===undefined?undefined:Number(BigInt(max)/factor);
 return {min:baseMin,max:baseMax,empty:baseMin!==undefined&&baseMax!==undefined&&baseMin>baseMax};
}
