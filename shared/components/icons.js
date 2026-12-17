// Shared icons, copied from the Figma design system on 6 Nov 2026 (read-only).
// Source: the sidebar on the Inventory screen (node 4728:703417) and the bell icon (node 4:7023).
// Each icon is a 20 x 20 outline in currentColor. Each part keeps Figma's own stroke weight:
// most icons use 1.75, but Purchasing, Sales, Team, Branches and Finance use 1.333 in Figma.
// Values are rounded to 3 decimals.

const WRAP = (parts, sw) => `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">` +
  `<g fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">` +
  parts.map(([t, d]) => `<path transform="${t}" d="${d}"/>`).join('') + `</g></svg>`;

const CIRCLE_SMALL = 'M 1.667 0.833 C 1.667 1.294 1.294 1.667 0.833 1.667 C 0.373 1.667 0 1.294 0 0.833 C 0 0.373 0.373 0 0.833 0 C 1.294 0 1.667 0.373 1.667 0.833 Z';

// name: [stroke width, parts as [transform, path data]]
const ICONS = {
  dashboard: [1.75, [['translate(2.5 2.5)', 'M 0 0 L 5.833 0 L 5.833 5.833 L 0 5.833 L 0 0 Z M 9.167 0 L 15 0 L 15 5.833 L 9.167 5.833 L 9.167 0 Z M 0 9.167 L 5.833 9.167 L 5.833 15 L 0 15 L 0 9.167 Z M 9.167 9.167 L 15 9.167 L 15 15 L 9.167 15 L 9.167 9.167 Z']]],
  products: [1.75, [['translate(2.5 1.667)', 'M 0 4.167 L 7.5 0 L 15 4.167 M 0 4.167 L 0 12.5 L 7.5 16.667 M 0 4.167 L 7.5 8.333 M 15 4.167 L 15 12.5 L 7.5 16.667 M 15 4.167 L 7.5 8.333 M 7.5 16.667 L 7.5 8.333 M 3.333 1.667 L 11.667 6.667']]],
  inventory: [1.75, [['translate(2.5 2.5)', 'M 0 5 L 15 5 M 0 10 L 15 10 M 4.167 0 L 4.167 5 M 10.833 5 L 10.833 10 M 4.167 10 L 4.167 15 M 0 0 L 15 0 L 15 15 L 0 15 L 0 0 Z']]],
  expiry: [1.75, [['translate(2.5 2.5)', 'M 7.5 3.333 L 7.5 7.5 L 10.833 9.167 M 7.5 0 C 6.515 0 5.54 0.194 4.63 0.571 C 3.72 0.948 2.893 1.5 2.197 2.197 C 1.5 2.893 0.948 3.72 0.571 4.63 C 0.194 5.54 0 6.515 0 7.5 C 0 8.485 0.194 9.46 0.571 10.37 C 0.948 11.28 1.5 12.107 2.197 12.803 C 2.893 13.5 3.72 14.052 4.63 14.429 C 5.54 14.806 6.515 15 7.5 15 C 9.489 15 11.397 14.21 12.803 12.803 C 14.21 11.397 15 9.489 15 7.5 C 15 5.511 14.21 3.603 12.803 2.197 C 11.397 0.79 9.489 0 7.5 0 Z']]],
  discounts: [1.75, [['translate(2.5 2.5)', 'M 0 0 L 6.667 0 L 15 8.333 L 8.333 15 L 0 6.667 L 0 0 Z']]],
  // Drawn for this prototype after Figma was retired (8 Nov 2026), in the same 20 x 20 outline style: a storefront.
  marketplace: [1.75, [['translate(2.5 2.5)', 'M 0 0 L 15 0 L 15 4.167 L 0 4.167 Z M 1.667 4.167 L 1.667 15 L 13.333 15 L 13.333 4.167 M 5.833 15 L 5.833 10 L 9.167 10 L 9.167 15']]],
  analytics: [1.75, [['translate(1.667 3.333)', 'M 1.667 13.333 L 1.667 6.667 M 6.667 13.333 L 6.667 3.333 M 11.667 13.333 L 11.667 0 M 16.667 13.333 L 0 13.333']]],
  settings: [1.75, [['translate(1.667 1.667)', 'M 8.333 0 L 8.333 2.5 M 8.333 14.167 L 8.333 16.667 M 0 8.333 L 2.5 8.333 M 14.167 8.333 L 16.667 8.333 M 2.5 2.5 L 4.167 4.167 M 12.5 12.5 L 14.167 14.167 M 2.5 14.167 L 4.167 12.5 M 12.5 4.167 L 14.167 2.5 M 8.333 5 C 7.449 5 6.601 5.351 5.976 5.976 C 5.351 6.601 5 7.449 5 8.333 C 5 9.217 5.351 10.065 5.976 10.69 C 6.601 11.315 7.449 11.667 8.333 11.667 C 9.217 11.667 10.065 11.315 10.69 10.69 C 11.315 10.065 11.667 9.217 11.667 8.333 C 11.667 7.449 11.315 6.601 10.69 5.976 C 10.065 5.351 9.217 5 8.333 5 Z']]],
  purchasing: [1.333, [
    ['translate(4.167 3.333)', 'M 1.667 0 L 10 0 C 10.92 0 11.667 0.746 11.667 1.667 L 11.667 13.333 C 11.667 14.254 10.92 15 10 15 L 1.667 15 C 0.746 15 0 14.254 0 13.333 L 0 1.667 C 0 0.746 0.746 0 1.667 0 Z'],
    ['translate(7.5 1.667)', 'M 0.833 0 L 4.167 0 C 4.627 0 5 0.373 5 0.833 L 5 2.5 C 5 2.96 4.627 3.333 4.167 3.333 L 0.833 3.333 C 0.373 3.333 0 2.96 0 2.5 L 0 0.833 C 0 0.373 0.373 0 0.833 0 Z'],
    ['translate(7.5 9.167)', 'M 0 0 L 5 0 M 0 3.333 L 5 3.333 M 0 6.667 L 3.333 6.667'],
  ]],
  sales: [1.333, [
    ['translate(1.667 2.5)', 'M 0 0 L 2.5 0 L 4.583 10 L 13.75 10 L 15.833 3.333 L 3.333 3.333'],
    ['translate(6.667 15.833)', CIRCLE_SMALL],
    ['translate(14.167 15.833)', CIRCLE_SMALL],
  ]],
  team: [1.333, [
    ['translate(1.667 2.608)', 'M 11.667 14.892 L 11.667 13.225 C 11.667 12.341 11.315 11.493 10.69 10.868 C 10.065 10.243 9.217 9.892 8.333 9.892 L 3.333 9.892 C 2.449 9.892 1.601 10.243 0.976 10.868 C 0.351 11.493 0 12.341 0 13.225 L 0 14.892 M 16.667 14.892 L 16.667 13.225 C 16.666 12.486 16.42 11.769 15.968 11.185 C 15.515 10.602 14.882 10.185 14.167 10 M 11.667 0 C 12.384 0.184 13.019 0.601 13.473 1.185 C 13.927 1.77 14.173 2.489 14.173 3.229 C 14.173 3.969 13.927 4.688 13.473 5.273 C 13.019 5.858 12.384 6.275 11.667 6.458'],
    ['translate(4.167 2.5)', 'M 6.667 3.333 C 6.667 5.174 5.174 6.667 3.333 6.667 C 1.492 6.667 0 5.174 0 3.333 C 0 1.492 1.492 0 3.333 0 C 5.174 0 6.667 1.492 6.667 3.333 Z'],
  ]],
  branches: [1.333, [['translate(2.5 2.5)', 'M 0 15 L 0 4.167 L 7.5 0 L 15 4.167 L 15 15 M 0 5.833 L 15 5.833 M 3.333 15 L 3.333 9.167 L 11.667 9.167 L 11.667 15 M 5.833 9.167 L 5.833 15 M 9.167 9.167 L 9.167 15']]],
  finance: [1.333, [
    ['translate(2.5 0.833)', 'M 14.167 5.833 L 14.167 3.333 L 1.667 3.333 C 1.225 3.333 0.801 3.158 0.488 2.845 C 0.176 2.533 0 2.109 0 1.667 M 14.167 5.833 L 10 5.833 L 10 12.5 L 14.167 12.5 M 14.167 5.833 L 14.167 12.5 M 0 1.667 C 0 1.225 0.176 0.801 0.488 0.488 C 0.801 0.176 1.225 0 1.667 0 L 12.5 0 L 12.5 3.333 M 0 1.667 L 0 15 C 0 15.442 0.176 15.866 0.488 16.179 C 0.801 16.491 1.225 16.667 1.667 16.667 L 14.167 16.667 L 14.167 12.5'],
  ]],
  // The phone's bottom bar, More (26 Nov 2026).
  menu: [1.75, [['translate(3 5)', 'M 0 0 L 14 0 M 0 5 L 14 5 M 0 10 L 14 10']]],
  bell: [1.75, [['translate(4.167 3.333)', 'M 4.167 14.167 L 7.5 14.167 M 0 10.833 L 11.667 10.833 L 10 7.5 L 10 4.167 C 10 3.062 9.561 2.002 8.78 1.22 C 7.998 0.439 6.938 0 5.833 0 C 4.728 0 3.668 0.439 2.887 1.22 C 2.106 2.002 1.667 3.062 1.667 4.167 L 1.667 7.5 L 0 10.833 Z']]],
};

// Destination name to icon, as in the Figma sidebar on the Inventory screen.
export const NAV_ICON = {
  'Dashboard': 'navHome', 'Products': 'navProducts', 'Inventory': 'navInventory', 'Purchasing': 'navPurchasing',
  'Sales': 'navSales', 'Customers': 'navCustomers', 'Orders': 'navOrders', 'Delivery': 'navDelivery', 'My cash': 'navFinance', 'Team': 'navTeam', 'Expiry insights': 'expiry', 'Discounts': 'discounts', 'Marketplace': 'navMarket',
  'Analytics': 'navAnalytics', 'Branches': 'navBranches', 'Settings': 'navSettings', 'Finance': 'navFinance', 'Plan and fees': 'navPlan',
};

// The retailer menu, top line and form icons of the approved samples (system/icons.js): a 24 grid, one thin line.
const THIN = {
  navCustomers: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500a6 6 0 0 1 3 5.500"/>',
  navPlan: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 16h6"/>',
  navHome: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  navOrders: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  navSales: '<path d="M5 3v18l2.3-1.5L9.7 21l2.3-1.5 2.3 1.5 2.4-1.5L19 21V3l-2.3 1.5L14.3 3 12 4.500 9.7 3 7.3 4.500Z"/><path d="M8.500 9h7M8.500 13h7"/>',
  navMarket: '<path d="M3 9 5 4h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
  navProducts: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9Z"/><path d="m4 7.500 8 4.500 8-4.500M12 12v9"/>',
  navInventory: '<path d="m12 3 9 5-9 5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
  navPurchasing: '<path d="M3 6h11v10H3Z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.500" r="1.800"/><circle cx="17" cy="17.500" r="1.800"/>',
  navDelivery: '<circle cx="6" cy="17.500" r="2.500"/><circle cx="18" cy="17.500" r="2.500"/><path d="M8.500 17.500H13V12H7.500C5 12 3.500 14 3.500 17.500"/><path d="M13 17.500h2.500c0-3 1-5 3-5.800L16.500 5H14"/><path d="M5 9h5"/>',
  navFinance: '<path d="M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12v3"/><path d="M16 13.500h.01"/>',
  navAnalytics: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-8"/>',
  navTeam: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500a6 6 0 0 1 3 5.500"/>',
  navBranches: '<path d="M5 21V4h10v17M15 9h4v12M3 21h18"/><path d="M8.500 8h3M8.500 12h3M8.500 16h3"/>',
  navSettings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.200-4.200"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2.200 2.200 0 0 0 4 0"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar: '<rect x="3.500" y="5" width="17" height="15.500" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  store: '<path d="M3 9 5 4h14l2 5"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
  errorCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5.500M12 16.500h.01"/>',
  box: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9Z"/><path d="m4 7.500 8 4.500 8-4.500M12 12v9"/>',
};
export function icon(name) {
  if (THIN[name]) return `<svg class="icon is-thin" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${THIN[name]}</svg>`;
  const [sw, parts] = ICONS[name];
  return WRAP(parts, sw);
}

// Status icons for chips (Figma "Status / Badge": 16 x 16 frame, stroke 1.75, currentColor).
// Read from the Inventory screen's Status / Badge instances on 6 Nov 2026.
const STATUS_ICONS = {
  warning: ['translate(2 2)', 'M 6 4.667 L 6 9.333 M 6 2 L 6 2.667 M 6 0 C 5.212 0 4.432 0.155 3.704 0.457 C 2.976 0.758 2.315 1.2 1.757 1.757 C 1.2 2.315 0.758 2.976 0.457 3.704 C 0.155 4.432 0 5.212 0 6 C 0 6.788 0.155 7.568 0.457 8.296 C 0.758 9.024 1.2 9.685 1.757 10.243 C 2.315 10.8 2.976 11.242 3.704 11.543 C 4.432 11.845 5.212 12 6 12 C 7.591 12 9.117 11.368 10.243 10.243 C 11.368 9.117 12 7.591 12 6 C 12 4.409 11.368 2.883 10.243 1.757 C 9.117 0.632 7.591 0 6 0 Z'],
  success: ['translate(3.333 4)', 'M 0 4 L 2.667 6.667 L 9.333 0'],
  danger: ['translate(4 4)', 'M 0 0 L 8 8 M 8 0 L 0 8'],
  neutral: ['translate(2 2)', 'M 6 4.667 L 6 9.333 M 6 2 L 6 2.667 M 6 0 C 5.212 0 4.432 0.155 3.704 0.457 C 2.976 0.758 2.315 1.2 1.757 1.757 C 1.2 2.315 0.758 2.976 0.457 3.704 C 0.155 4.432 0 5.212 0 6 C 0 6.788 0.155 7.568 0.457 8.296 C 0.758 9.024 1.2 9.685 1.757 10.243 C 2.315 10.8 2.976 11.242 3.704 11.543 C 4.432 11.845 5.212 12 6 12 C 7.591 12 9.117 11.368 10.243 10.243 C 11.368 9.117 12 7.591 12 6 C 12 4.409 11.368 2.883 10.243 1.757 C 9.117 0.632 7.591 0 6 0 Z'],
};

export function statusIcon(tone) {
  const [t, d] = STATUS_ICONS[tone] || STATUS_ICONS.neutral;
  return `<svg class="icon status-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path transform="${t}" d="${d}"/></g></svg>`;
}

// Shop icons (customer app, flows 65 onward). Drawn for this prototype after Figma was retired (8 Nov 2026), in the same 20 x 20
// outline style, with stroke 1.75 and currentColor.
const SHOP_ICONS = {
  home: 'M 3 9 L 10 3 L 17 9 L 17 17 L 12.5 17 L 12.5 12 L 7.5 12 L 7.5 17 L 3 17 Z',
  discover: 'M 9 3 A 6 6 0 1 0 9 15 A 6 6 0 1 0 9 3 Z M 13.5 13.5 L 17 17',
  profile: 'M 10 3 A 3.5 3.5 0 1 0 10 10 A 3.5 3.5 0 1 0 10 3 Z M 3 17.5 L 17 17.5 C 17 14 14 12 10 12 C 6 12 3 14 3 17.5 Z',
  back: 'M 12.5 4 L 6.5 10 L 12.5 16',
  // The offers map: the map tab's pin, the fire filter's flame, the group filter's bundle box, the locate target, the zoom-out minus and a store's front (the pin of a store with no group bundle).
  map: 'M 10 17.5 C 10 17.5 4.5 12.3 4.5 8.5 A 5.5 5.5 0 0 1 15.5 8.5 C 15.5 12.3 10 17.5 10 17.5 Z M 10 10.5 A 2 2 0 1 0 10 6.5 A 2 2 0 1 0 10 10.5 Z',
  store: 'M 3 8 L 4.5 3.5 L 15.5 3.5 L 17 8 Z M 3 8 C 3 9.4 4.1 10.5 5.5 10.5 C 6.9 10.5 8 9.4 8 8 C 8 9.4 9.1 10.5 10.5 10.5 C 11.9 10.5 13 9.4 13 8 C 13 9.4 14.1 10.5 15.5 10.5 C 16.9 10.5 17 9.4 17 8 M 4.5 10.5 L 4.5 16.5 L 15.5 16.5 L 15.5 10.5 M 8.5 16.5 L 8.5 13 L 11.5 13 L 11.5 16.5',
  fire: 'M 10 17.5 C 6.2 17.5 4.5 15 4.5 12.6 C 4.5 9.6 6.8 8.6 7.4 5.2 C 9.4 6.6 9.8 8.2 9.4 9.6 C 10.9 8.6 11.8 7.1 11.8 5 C 14.2 7 15.5 9.5 15.5 12.6 C 15.5 15 13.8 17.5 10 17.5 Z',
  bundle: 'M 3 6.8 L 10 3.2 L 17 6.8 L 17 13.8 L 10 17.4 L 3 13.8 Z M 3 6.8 L 10 10.4 L 17 6.8 M 10 10.4 L 10 17.4',
  locate: 'M 10 6.5 A 3.5 3.5 0 1 0 10 13.5 A 3.5 3.5 0 1 0 10 6.5 Z M 10 2.5 L 10 4.5 M 10 15.5 L 10 17.5 M 2.5 10 L 4.5 10 M 15.5 10 L 17.5 10',
  minus: 'M 4 10 L 16 10',
  heart: 'M 10 16.5 C 5 12.8 3 10.5 3 7.7 C 3 5.5 4.7 4 6.6 4 C 8 4 9.3 4.8 10 6 C 10.7 4.8 12 4 13.4 4 C 15.3 4 17 5.5 17 7.7 C 17 10.5 15 12.8 10 16.5 Z',
  share: 'M 14.5 4.5 A 2 2 0 1 0 14.5 8.5 A 2 2 0 1 0 14.5 4.5 Z M 5.5 11.5 A 2 2 0 1 0 5.5 15.5 A 2 2 0 1 0 5.5 11.5 Z M 14.5 12 A 2 2 0 1 0 14.5 16 A 2 2 0 1 0 14.5 12 Z M 7.2 10.5 L 12.8 7.5 M 7.2 12.8 L 12.8 14.8',
  filter: 'M 3 6 L 9 6 M 13 6 L 17 6 M 9 4 L 9 8 M 3 14 L 6 14 M 10 14 L 17 14 M 6 12 L 6 16',
  sort: 'M 6 3 L 6 17 M 3 14 L 6 17 L 9 14 M 14 17 L 14 3 M 11 6 L 14 3 L 17 6',
  close: 'M 5 5 L 15 15 M 15 5 L 5 15',
  plus: 'M 10 4 L 10 16 M 4 10 L 16 10',
  minus: 'M 4 10 L 16 10',
  pin: 'M 10 17.5 C 10 17.5 4.5 12.2 4.5 8.5 A 5.5 5.5 0 0 1 15.5 8.5 C 15.5 12.2 10 17.5 10 17.5 Z M 10 6.5 A 2 2 0 1 0 10 10.5 A 2 2 0 1 0 10 6.5 Z',
  clock: 'M 10 3 A 7 7 0 1 0 10 17 A 7 7 0 1 0 10 3 Z M 10 6 L 10 10 L 13 12',
  // The store fact's clock: a larger face (radius 7.7), as the reference's 22 px clock inside its 30 px tint (11.5 s frame).
  clockFact: 'M 10 2.3 A 7.7 7.7 0 1 0 10 17.7 A 7.7 7.7 0 1 0 10 2.3 Z M 10 6 L 10 10 L 13 12',
  star: 'M 10 2.5 L 12.3 7.2 L 17.5 8 L 13.7 11.6 L 14.6 16.8 L 10 14.4 L 5.4 16.8 L 6.3 11.6 L 2.5 8 L 7.7 7.2 Z',
  thumb: 'M 3 9 L 6 9 L 6 17 L 3 17 Z M 6 9 L 9 3 C 10.2 3 10.6 4.2 10.4 5.4 L 9.8 8 L 15 8 C 16 8 16.6 9 16.3 10 L 15 15.2 C 14.7 16.3 14 17 13 17 L 6 17',
  chevron: 'M 8 4 L 13 10 L 8 16',
  // The drop-down's arrow (the address form's area list): points down in both reading directions.
  chevronDown: 'M 4.5 7.5 L 10 13 L 15.5 7.5',
  info: 'M 10 3 A 7 7 0 1 0 10 17 A 7 7 0 1 0 10 3 Z M 10 9 L 10 14 M 10 6 L 10 6.5',
  check: 'M 4 10.5 L 8 14.5 L 16 6',
  tag: 'M 3 3 L 10 3 L 17 10 L 10 17 L 3 10 Z M 6.5 6.5 L 6.6 6.5',
  group: 'M 7 9 A 2.5 2.5 0 1 0 7 4 A 2.5 2.5 0 1 0 7 9 Z M 13.5 9 A 2 2 0 1 0 13.5 5 A 2 2 0 1 0 13.5 9 Z M 2.5 16.5 C 2.5 13.5 4.5 12 7 12 C 9.5 12 11.5 13.5 11.5 16.5 M 12.5 12.3 C 15 12.3 17.5 13.5 17.5 16.5',
  bag: 'M 4 7 L 16 7 L 15 17 L 5 17 Z M 7.5 9 L 7.5 5 A 2.5 2.5 0 0 1 12.5 5 L 12.5 9',
  bell: 'M 5 14.5 L 5 9 C 5 6.24 7.24 4 10 4 C 12.76 4 15 6.24 15 9 L 15 14.5 L 16.5 16 L 3.5 16 Z M 8.25 17.5 C 8.25 18.19 9 18.75 10 18.75 C 11 18.75 11.75 18.19 11.75 17.5',
  help: 'M 10 3 A 7 7 0 1 0 10 17 A 7 7 0 1 0 10 3 Z M 7.5 7.5 C 7.5 6 8.6 5 10 5 C 11.4 5 12.5 6 12.5 7.3 C 12.5 9 10 9.5 10 11.5 M 10 14 L 10 14.5',
  logout: 'M 8 4 L 4 4 L 4 16 L 8 16 M 11 6.5 L 14 10 L 11 13.5 M 14 10 L 7.5 10',
  more: 'M 8.4 3.2 A 1.6 1.6 0 1 0 11.6 3.2 A 1.6 1.6 0 1 0 8.4 3.2 Z M 8.4 10 A 1.6 1.6 0 1 0 11.6 10 A 1.6 1.6 0 1 0 8.4 10 Z M 8.4 16.8 A 1.6 1.6 0 1 0 11.6 16.8 A 1.6 1.6 0 1 0 8.4 16.8 Z',
};

// Glyphs made of several elements, as the reference's bike: two wheels with a white centre, a thin frame and a dot on the head. The
// delivery button, the store's fee fact and the Free tags use it. Its stroke is inherited, or set by the CSS of the place it sits in.
// Fitted to the video's pixels (12 Nov 2026): a pattern search over each glyph's geometry and stroke, against the 11.6 s and 0.0 s frames
// (the video is 384 px wide, so the shapes are fitted, not traced). sw is the stroke in units of the 20-unit box.
// bike: two white wheels, a white ring above them, a frame and a dot (the delivery button, the fee fact and the Free tags).
// orders: two shopping bags (the Orders tab): the front bag with its handle, the back bag at the right.
const SHOP_GLYPHS = {
  bike: {
    // Measured on the reference's 11.6 s frame (12 Nov 2026, the delivery box): the rings have an outer diameter of 7 px, the dot of 4 px.
    sw: 1.25,
    body: '<circle cx="4.8" cy="13.24" r="2.78" style="fill:var(--color-white)"/>' +
      '<circle cx="15.4" cy="14.2" r="2.78" style="fill:var(--color-white)"/>' +
      '<circle cx="5.78" cy="4.45" r="2.78" style="fill:var(--color-white)"/>' +
      '<path d="M 4.8 13.24 L 9.1 7.9 L 15.4 14.2 M 9.1 7.9 L 12.4 13.2 L 4.8 13.24"/>' +
      '<circle cx="12.99" cy="2" r="1.95" style="fill:currentColor;stroke:none"/>',
  },
  orders: {
    sw: 1.74,
    // The back bag has its handle above its top (as the reference's); the front bag's right edge is the handle's (10.9), its foot at 18.
    body: '<path d="M 2.86 7.5 L 10.9 7.5 L 10.9 18 L 2.86 18 Z ' +
      'M 5.28 7.5 L 5.28 7.68 A 2.81 2.81 0 0 1 10.9 7.68 L 10.9 7.5 ' +
      'M 11.2 4.4 L 12.4 4.4 A 1.5 1.5 0 0 1 15.4 4.4 L 16.52 4.4 L 16.52 16 L 11.2 16"/>',
  },
  // The walking figure (the Pickup mark, the walk lines and the chips), drawn from the reference's 11.6 s frame (12 Nov 2026): a head
  // dot, a torso, two arms and two legs, filling the 20-unit box as the reference's does (about 19 units tall).
  walk: {
    sw: 1.7,
    // The figure is drawn in the reference's proportions and scaled 0.95 across and 0.9 down, about the box's centre, to its 18 px height.
    body: '<g transform="translate(10 10) scale(0.95 0.9) translate(-10 -10)">' +
      '<circle cx="12.3" cy="1.8" r="1.6" style="fill:currentColor;stroke:none"/>' +
      '<path d="M 12 4 L 11.6 10.8 M 11.9 5.2 L 9 7 L 6.6 8.6 M 12 5.2 L 13.5 8.5 L 16.6 9.5 M 11.6 10.8 L 8.4 14.2 L 5.9 18.2 M 11.6 10.8 L 13.6 15.2 L 13.5 19.1"/></g>',
  },
  // The tab bar's home, fitted to the reference's 0.0 s frame (12 Nov 2026): the roof and the eaves, the walls and a closed floor,
  // a filled door inside, and the yellow fill of the body (a token). Its stroke is the tab's 2 px.
  homeTab: {
    sw: 2,
    body: '<path d="M 4.9 9.3 L 1.7 9.3 L 9.8 2.6 L 18.3 9.3 L 15.4 9.3 L 15.4 18.4 L 4.9 18.4 Z" style="fill:var(--color-yellow)"/>' +
      '<path d="M 8.8 18.4 L 8.8 11.8 L 11.7 11.8 L 11.7 18.4 Z" style="fill:currentColor;stroke:none"/>',
  },
};

// The five tab glyphs (23 Nov 2026, the owner's flat-icon reference): heavy black shapes with one yellow accent, rounded ends, friendly. The yellow is a token.
const Y = 'style="stroke:var(--color-yellow)"';
SHOP_GLYPHS.tabHome = {sw: 1.7, body: '<path d="M 3 8.2 L 17 8.2 L 15.5 16.4 C 15.3 17.3 14.6 18 13.7 18 L 6.3 18 C 5.4 18 4.7 17.3 4.5 16.4 Z"/><path d="M 6.6 8.2 C 6.6 4.8 8 3 10 3 C 12 3 13.4 4.8 13.4 8.2"/>' + `<path d="M 10 11.2 L 10 15" ${Y} stroke-width="2"/>`}; // the Grabt basket (17 Dec 2026, Slides item 1)
SHOP_GLYPHS.tabProfile = {sw: 1.7, body: '<path d="M 10 2.8 A 3.8 3.8 0 1 0 10 10.4 A 3.8 3.8 0 1 0 10 2.8 Z"/>' + `<path d="M 8.3 7 C 9.2 7.8 10.8 7.8 11.7 7" ${Y}/>` + '<path d="M 3.2 17.4 C 3.2 14.4 5.8 12.8 10 12.8 C 14.2 12.8 16.8 14.4 16.8 17.4"/>'};

// The same five glyphs filled, for the current tab (23 Nov 2026, the founder's reference: the solid house is the active Home): a solid shape in the ink, the yellow accent kept,
// and any inner detail cut out in the bar's white (the yellow accent is for the outline icons).
const W = 'style="stroke:var(--surface-default)"';
SHOP_GLYPHS.tabHomeOn = {sw: 1.7, body: '<path d="M 3 8.2 L 17 8.2 L 15.5 16.4 C 15.3 17.3 14.6 18 13.7 18 L 6.3 18 C 5.4 18 4.7 17.3 4.5 16.4 Z" style="fill:currentColor"/><path d="M 6.6 8.2 C 6.6 4.8 8 3 10 3 C 12 3 13.4 4.8 13.4 8.2"/>' + `<path d="M 10 11.2 L 10 15" ${W} stroke-width="2"/>`};
SHOP_GLYPHS.tabProfileOn = {sw: 1.7, body: '<path d="M 10 2.8 A 3.8 3.8 0 1 0 10 10.4 A 3.8 3.8 0 1 0 10 2.8 Z" style="fill:currentColor"/>' + `<path d="M 8.3 7 C 9.2 7.8 10.8 7.8 11.7 7" ${W}/>` +
  '<path d="M 3.2 17.4 C 3.2 14.4 5.8 12.8 10 12.8 C 14.2 12.8 16.8 14.4 16.8 17.4 Z" style="fill:currentColor"/>'};

// 17 Dec 2026 (Slides feedback, item 1): Offers is a price tag with two sparks, Stores Map a pin with a leaf, My Orders a receipt with a box.
SHOP_GLYPHS.tabDiscover = {sw: 1.7, body: '<path d="M 3.5 9.6 L 3.5 4.9 C 3.5 3.9 4.3 3.2 5.2 3.2 L 9.9 3.2 L 16.8 10.1 L 10.1 16.8 Z"/>' + `<path d="M 6.8 6.8 L 6.9 6.8" ${Y} stroke-width="2.4"/><path d="M 13.2 2.6 L 14 4.2 M 16.2 5.4 L 17.8 6.2" ${Y} stroke-width="1.5"/>`};
SHOP_GLYPHS.tabDiscoverOn = {sw: 1.7, body: '<path d="M 3.5 9.6 L 3.5 4.9 C 3.5 3.9 4.3 3.2 5.2 3.2 L 9.9 3.2 L 16.8 10.1 L 10.1 16.8 Z" style="fill:currentColor"/>' + `<path d="M 6.8 6.8 L 6.9 6.8" ${W} stroke-width="2.4"/><path d="M 13.2 2.6 L 14 4.2 M 16.2 5.4 L 17.8 6.2" ${Y} stroke-width="1.5"/>`};
SHOP_GLYPHS.tabMap = {sw: 1.7, body: '<path d="M 9.5 18 C 9.5 18 3.5 12.6 3.5 8.4 A 6 6 0 0 1 15.5 8.4 C 15.5 12.6 9.5 18 9.5 18 Z"/>' + `<path d="M 9.5 8.4 L 9.5 8.5" ${Y} stroke-width="3"/><path d="M 13.6 3.4 C 16.2 3 17.6 4.2 17.8 5.8 C 15.6 6.2 14 5.6 13.6 3.4 Z" ${Y} stroke-width="1.2"/>`};
SHOP_GLYPHS.tabMapOn = {sw: 1.7, body: '<path d="M 9.5 18 C 9.5 18 3.5 12.6 3.5 8.4 A 6 6 0 0 1 15.5 8.4 C 15.5 12.6 9.5 18 9.5 18 Z" style="fill:currentColor"/>' + `<path d="M 9.5 8.4 L 9.5 8.5" ${W} stroke-width="3"/><path d="M 13.6 3.4 C 16.2 3 17.6 4.2 17.8 5.8 C 15.6 6.2 14 5.6 13.6 3.4 Z" ${Y} stroke-width="1.2"/>`};
const RECEIPT = 'M 5.5 3 L 14.5 3 C 15.3 3 16 3.7 16 4.5 L 16 17 L 14.5 15.8 L 13 17 L 11.5 15.8 L 10 17 L 8.5 15.8 L 7 17 L 5.5 15.8 L 4 17 L 4 4.5 C 4 3.7 4.7 3 5.5 3 Z';
const BOX = 'M 7 7.6 L 10 6.2 L 13 7.6 L 13 11 L 10 12.4 L 7 11 Z M 7 7.6 L 10 9 L 13 7.6 M 10 9 L 10 12.4';
SHOP_GLYPHS.tabOrders = {sw: 1.7, body: `<path d="${RECEIPT}"/><path d="${BOX}" ${Y} stroke-width="1.3"/>`};
SHOP_GLYPHS.tabOrdersOn = {sw: 1.7, body: `<path d="${RECEIPT}" style="fill:currentColor"/><path d="${BOX}" ${W} stroke-width="1.3"/>`};

// The icons that point along the reading direction (back, forward chevron): they mirror when the page reads right to left (shop.css, .is-dir).
const DIRECTIONAL = ['back', 'chevron'];
export function shopIcon(name) {
  if (SHOP_GLYPHS[name]) {
    return `<svg class="icon${DIRECTIONAL.includes(name) ? ' is-dir' : ''}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">` +
      `<g fill="none" stroke="currentColor" stroke-width="${SHOP_GLYPHS[name].sw}" stroke-linecap="round" stroke-linejoin="round">${SHOP_GLYPHS[name].body}</g></svg>`;
  }
  return `<svg class="icon${DIRECTIONAL.includes(name) ? ' is-dir' : ''}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">` +
    `<path fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" d="${SHOP_ICONS[name]}"/></svg>`;
}
