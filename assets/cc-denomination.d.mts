export const CC_DENOMINATION:Readonly<{version:'cc-denomination-v2';baseVersion:'cc-base-v1';ccPerBase:1000}>;
export const MAX_BASE_FOR_PUBLIC_CC:number;
export function baseToCc(value:number):number;
export function ccToBaseExact(value:number):number;
export function nullableBaseToCc(value:number|null):number|null;
export function ccRangeToBase(min?:number,max?:number):{min:number|undefined;max:number|undefined;empty:boolean};
