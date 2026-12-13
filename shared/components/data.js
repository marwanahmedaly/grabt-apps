// Loads a fixture from the fixtures folder (path relative to fixtures/). Each file is fetched once and shared by the pages. A file that names
// the branch it shows (the catalog and others) names the place chosen in the branch menu.
import {MAIN, HERE, hereName} from './place.js';
import {categoryNames} from './alert-days.js';
import {skin} from './workspace.js';
// The product categories are those of this business (its type, or its own).
const here = d => { if (d && d.products && d.categories) d.categories = categoryNames(); if (HERE !== MAIN && d && d.branch === 'Al Olaya branch') d.branch = hereName(); return d; };
const loaded = new Map();
export function loadJson(name, {raw = false} = {}) {
  // raw: the food sample as written, for code that looks its rows up by code before renaming them.
  const key = raw ? `raw:${name}` : name;
  if (!loaded.has(key)) {
    loaded.set(key, fetch(new URL('../fixtures/' + name, import.meta.url)).then(res => {
      if (!res.ok) throw new Error(name + ' failed to load: ' + res.status);
      return res.json().then(d => here(raw ? d : skin(d)));
    }));
  }
  return loaded.get(key);
}
