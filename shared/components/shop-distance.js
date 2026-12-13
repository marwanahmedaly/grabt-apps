// Distance for the shop (components/shop-data.js, and the walk tests): the straight-line distance between two points, and the text a card
// shows. Pure functions, no DOM, so the tests can use them. The points are {lat, lng}. Earth's radius is 6371 km.
const EARTH_KM = 6371;
const rad = d => (d * Math.PI) / 180;

// The straight-line distance in km (haversine).
export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(h));
}

// The text a card shows: under 1 km to the nearest 10 m ("500m"), from 1 km with one decimal ("1.2 km").
export function distanceText(km) {
  return km < 1 ? `${Math.round(km * 100) * 10}m` : `${km.toFixed(1)} km`;
}
