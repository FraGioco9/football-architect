export const PUBLIC_CURRENCY:Readonly<{name:'Conductor Credits';symbol:'$CC'}>;
export function formatExactCc(value:number|null,locale?:string):string;
export function formatCompactCc(value:number|null,locale?:string):string;

/** @deprecated Transitional compatibility only (#891). */
export {formatExactCc as formatExactArc,formatCompactCc as formatCompactArc};
