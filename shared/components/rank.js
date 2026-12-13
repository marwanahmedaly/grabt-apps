// The store's rank in its area (owner, 13 Dec 2026): among the stores of the same type in the same city, by the share of customers who liked
// what they bought. A store needs a few ratings before it is ranked. The other stores are sample data (invented names).
import {setRank} from './grabt-link.js';

export const MIN_VOTES = 2;
const AREA = {
  Pharmacy: [['Al Shifa Pharmacy', 96, 212], ['Al Dawaa corner', 91, 148], ['Sehha Pharmacy', 86, 97], ['Al Hayat Pharmacy', 79, 64], ['Nour Pharmacy', 74, 33], ['Rawda Pharmacy', 46, 41], ['Wadi Pharmacy', 38, 12]],
  Market: [['Baraka Mart', 95, 340], ['Family Basket', 90, 188], ['Corner Fresh', 84, 121], ['Al Waha Market', 77, 96], ['Daily Needs', 45, 58], ['Sabah Grocery', 37, 27]],
};
export function rankIn(type, city, rating) {
  const others = AREA[type] || AREA.Market;
  if (!rating || rating.count < MIN_VOTES) return {of: others.length, city, text: 'Not ranked yet', note: `Needs ${MIN_VOTES} ratings`};
  const pos = 1 + others.filter(([, percent, votes]) => percent > rating.percent || (percent === rating.percent && votes > rating.count)).length;
  return {pos, of: others.length + 1, city, text: `${pos} of ${others.length + 1}`, note: `${type === 'Pharmacy' ? 'Pharmacies' : 'Stores'} in ${city}, by rating`};
}
// The store app works it out and shares it, so the Brain shows the same place.
export function shareRank(rank) { setRank(rank.pos ? {pos: rank.pos, of: rank.of, city: rank.city} : null); return rank; }
