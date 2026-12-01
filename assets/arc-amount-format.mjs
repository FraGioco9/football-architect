/** #830: ES module facade over the existing classic-script shared formatter.
 * The implementation lives in one place for static pages, Node and modules.
 * No implicit monetary conversion. */
import * as shared from './market-value-format.js';
const formatter=shared.default??globalThis.faMarketValue;
export const {PUBLIC_CURRENCY,formatExactArc,formatCompactArc}=formatter;
