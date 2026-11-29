export const ARC_DENOMINATION:Readonly<{version:'arc-denomination-v2';baseVersion:'arc-base-v1';arcPerBase:1000}>;
export const MAX_BASE_FOR_PUBLIC_ARC:number;
export function baseToArc(value:number):number;
export function arcToBaseExact(value:number):number;
export function nullableBaseToArc(value:number|null):number|null;
export function arcRangeToBase(min?:number,max?:number):{min:number|undefined;max:number|undefined;empty:boolean};
