// The group steps of an item or a basket (17 Dec 2026): every item of a market can join its group. The steps are one buyer at the item's own rate, then, for more
// buyers, the better of the item's own steps and the market's default ladder at each number of buyers. A rate counts only when ok(rate) says it is an approved rate
// whose price is below the individual price and not below cost; otherwise the item's own step stands, or the step is left out.
// ladder: [{buyers, rate}] of the default; the market's own ladder wins over the shared "*" one.
export const defaultLadderOf = (group, branch) => {
  const all = (group && group.defaultSteps) || {};
  return (all[branch] || all['*'] || []).map(s => ({buyers: Number(s.buyers), rate: Number(s.rate)}));
};

export function mergeGroupSteps({first, own = [], defaults = [], ok}) {
  const at = (list, n) => list.filter(s => s.buyers <= n).reduce((r, s) => Math.max(r, s.rate), 0);
  const counts = [...new Set([...own, ...defaults].map(s => s.buyers).filter(n => n > 1))].sort((a, b) => a - b);
  const steps = [{buyers: 1, rate: first}];
  for (const n of counts) {
    const mine = at(own, n);
    let rate = Math.max(mine, at(defaults, n));
    if (!ok(rate)) rate = mine;
    if (rate > steps[steps.length - 1].rate && ok(rate)) steps.push({buyers: n, rate});
  }
  return steps;
}
