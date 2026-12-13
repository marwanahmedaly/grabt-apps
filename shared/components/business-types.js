// The three business types (owner approved 12 Dec 2026; plan PLAN-merge-20261212.md). Market and Pharmacy come with ready lists; a Custom business
// makes its own in three setup steps. Every category has two warning levels: a batch shows Expiring from the early day and Urgent from the urgent day.
// Plain data with no imports, so that the settings store and the stock helpers can both use it.
export const TYPES = ['Market', 'Pharmacy', 'Custom'];
export const TYPE_TEXT = {
  Market: 'Supermarket or grocery. Ready to use.',
  Pharmacy: 'Medicines and health products. Ready to use.',
  Custom: 'Any other business. A short setup follows.',
};
// The seven older types fold into the three (decision 2 of the plan).
export const typeFrom = old => (TYPES.includes(old) ? old : old === 'Supermarket' || old === 'Grocery' ? 'Market' : old === 'Pharmacy' ? 'Pharmacy' : 'Custom');

// [name, early warning days, urgent days]
export const READY = {
  Market: {
    categories: [['Dairy', 5, 2], ['Bakery', 5, 2], ['Produce', 5, 2], ['Pantry', 5, 2], ['Sweets', 5, 2], ['Drinks', 5, 2]],
    units: ['Cup', 'Bottle', 'Loaf', 'Bag', 'Piece', 'Pack', 'Kilogram'],
  },
  Pharmacy: {
    categories: [['Prescription', 90, 30], ['Over the counter', 90, 30], ['Supplements', 60, 30], ['Baby care', 60, 30], ['Cosmetics', 45, 30], ['Medical supplies', 30, 14]],
    units: ['Box', 'Strip', 'Bottle', 'Tube', 'Pack', 'Each'],
  },
};
// What a Custom business is offered to tap in its setup.
export const SUGGESTED_CATEGORIES = ['Bread', 'Pastry', 'Cakes', 'Dairy', 'Drinks', 'Sweets', 'Cosmetics', 'Electronics', 'Household', 'Stationery'];
export const SUGGESTED_UNITS = ['Piece', 'Pack', 'Box', 'Bottle', 'Bag', 'Loaf', 'Tube', 'Set'];
export const WEIGHED_UNIT = 'Kilogram';
export const LASTS = [['Short', 5, 2], ['Medium', 30, 7], ['Long', 90, 30]];
export const EARLY_MAX = 365;
