/** #830: ES module facade over the existing classic-script shared formatter.
 * The implementation lives in one place for static pages, Node and modules.
 * No implicit monetary conversion. */
import * as shared from './market-value-format.js';
const formatter=shared.default??globalThis.fcMarketValue;
export const {PUBLIC_CURRENCY,formatExactCc,formatCompactCc}=formatter;
