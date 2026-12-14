// The store's rank in its area (owner, 13 Dec 2026): among the stores of the same type in the same city, by the average stars customers gave
// what they bought. A store needs a few ratings before it is ranked. The other stores are sample data (invented names).
import {setRank} from './grabt-link.js';

export const MIN_VOTES = 2;
const AREA = {
  Pharmacy: [['Al Shifa Pharmacy', 4.8, 212], ['Al Dawaa corner', 4.6, 148], ['Sehha Pharmacy', 4.4, 97], ['Al Hayat Pharmacy', 4.1, 64], ['Nour Pharmacy', 3.9, 33], ['Rawda Pharmacy', 3.0, 41], ['Wadi Pharmacy', 2.7, 12]],
  Market: [['Baraka Mart', 4.8, 340], ['Family Basket', 4.6, 188], ['Corner Fresh', 4.3, 121], ['Al Waha Market', 4.1, 96], ['Daily Needs', 3.1, 58], ['Sabah Grocery', 2.7, 27]],
};
export function rankIn(type, city, rating) {
  const others = AREA[type] || AREA.Market;
  if (!rating || rating.count < MIN_VOTES) return {of: others.length, city, text: 'Not ranked yet', note: `Needs ${MIN_VOTES} ratings`};
  const pos = 1 + others.filter(([, average, votes]) => average > Number(rating.average) || (average === Number(rating.average) && votes > rating.count)).length;
  return {pos, of: others.length + 1, city, text: `${pos} of ${others.length + 1}`, note: `${type === 'Pharmacy' ? 'Pharmacies' : 'Stores'} in ${city}, by rating`};
}
// The store app works it out and shares it, so the Brain shows the same place.
export function shareRank(rank) { setRank(rank.pos ? {pos: rank.pos, of: rank.of, city: rank.city} : null); return rank; }
