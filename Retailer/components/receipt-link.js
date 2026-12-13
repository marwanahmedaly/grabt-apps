// The receipt a customer opens on their phone (owner, 13 Dec 2026). Their phone has none of the store's data, so the whole receipt travels in
// the address the QR code holds.
const pack = data => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function unpack(text) {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); } catch (e) { return null; }
}
// data: {s: store, n: receipt number, v: VAT number, w: when, l: [[name, units, amount]], x: [[label, value]], t: total, f: footer}
export const receiptUrl = data => `${new URL('../areas/sales/receipt.html', import.meta.url)}#${pack(data)}`;

// The driver's side of a handover (owner, 13 Dec 2026). The code proves the driver in front of the counter is the one Grabt chose.
export const handoverCode = (order, driver) => String([...`${order}|${driver}`].reduce((a, c) => (a * 131 + c.charCodeAt(0)) % 1000000007, 7) % 900000 + 100000);
export const driverCodeUrl = data => `${new URL('../areas/delivery/driver-code.html', import.meta.url)}#${pack(data)}`;
