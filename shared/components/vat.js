// Every selling price includes VAT (owner, 26 Nov 2026) and every cost is before VAT. So a margin, and the question "is this below cost?", compare the
// price without its VAT with the cost. Works in halalas or in riyals: round where the figure is shown or kept.
import {rulesOf} from './settings-data.js';

export const VAT_PERCENT = rulesOf().vat;      // Settings > Rules, read when the page loads
export const beforeVat = (price, vat = VAT_PERCENT) => price * 100 / (100 + vat);
export const marginOf = (price, cost) => beforeVat(price) - cost;
export const belowCost = (price, cost) => beforeVat(price) < cost - 1e-9;
