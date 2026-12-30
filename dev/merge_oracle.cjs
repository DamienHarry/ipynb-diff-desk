"use strict";
// For all pairs of reorderings of five shared cells, enumerate every final
// arrangement independently. Also check the precedence proof edge by edge.
const { analyze } = require("../lib/precedence.cjs");
const assert = require("node:assert/strict");
function permutations(xs) {
  if (!xs.length) return [[]];
  return xs.flatMap(x => permutations(xs.filter(y => x !== y)).map(rest => [x, ...rest]));
}
const base = [1, 2, 3, 4, 5], all = permutations(base);
let cyclic = 0, unique = 0, attempts = 0;
for (const a of all) {
  for (const b of all) {
    // For the complete case, an inversion on either side reverses that pair.
    const requirements = [];
    for (const x of base) for (const y of base) {
      if (x >= y) continue;
      const left = a.indexOf(x) > a.indexOf(y), right = b.indexOf(x) > b.indexOf(y);
      requirements.push(left || right ?
        [y, x, left && right ? "both" : left ? "A" : "B"] : [x, y, "unchanged"]);
    }
    const loss = order => requirements.filter(([x, y]) => order.indexOf(x) > order.indexOf(y)).length;
    const valid = all.filter(candidate => {
      attempts++;
      return requirements.every(([x, y]) => candidate.indexOf(x) < candidate.indexOf(y));
    });
    const positions = [base, a, b].map(order => new Map(order.map((n, i) => [n, i])));
    const result = analyze(base, positions);
    assert.equal(result.constraints, 10);
    for (const order of [result.a, result.b]) {
      assert.equal(result.inspect(order).count, loss(order));
      for (const [x, y] of requirements) {
        if (order.indexOf(x) < order.indexOf(y)) continue;
        assert.ok(result.loops.some(g => g.cells.includes(x) && g.cells.includes(y)));
      }
    }
    if (valid.length) {
      unique++;
      assert.equal(valid.length, 1);
      assert.equal(result.kind, "unique");
      assert.deepEqual(result.a, valid[0]);
      assert.deepEqual(result.b, valid[0]);
    } else {
      cyclic++;
      assert.equal(result.kind, "cycle");
      for (const { edges } of result.loops) {
        assert.ok(edges.length >= 3);
        for (const [i, e] of edges.entries()) {
          assert.equal(e.after, edges[(i + 1) % edges.length].before);
          assert.ok(requirements.some(([x, y, label]) =>
            x === e.before && y === e.after && label === e.source));
        }
      }
    }
  }
}
assert.equal(cyclic, 4670);
console.log(JSON.stringify({ attempts, pairs: all.length ** 2, cyclic, unique }));

// Repeat the check with insertions and absent cells. A pair seen in
// neither branch retains its base relation, when there is one.
function subsets(items) {
  return [[], ...items.flatMap(x => subsets(items.filter(y => x !== y)).map(p => [x, ...p]))];
}
const sets = subsets([1, 2, 3, 4]), counts = { unique: 0, cycle: 0, tie: 0 };
for (let k = 0; k <= 4; k++) for (const a of sets) for (const b of sets) {
  const original = base.slice(0, k), live = [...new Set([...a, ...b])];
  const rel = (s, i, j) => s.includes(i) && s.includes(j) ? (s.indexOf(i) < s.indexOf(j) ? 1 : -1) : 0;
  const rules = [];
  for (const i of live) for (const j of live) {
    if (i >= j) continue;
    const r = rel(original, i, j), l = rel(a, i, j), q = rel(b, i, j);
    const alternatives = [l, q].filter(Boolean);
    if (!alternatives.length && r) alternatives.push(r);
    for (const dir of new Set(alternatives)) {
      if (l && q && l !== q && dir === r) continue;
      rules.push(dir === 1 ? [i, j] : [j, i]);
    }
  }
  const cost = p => rules.filter(([i, j]) => p.indexOf(i) > p.indexOf(j)).length;
  const valid = sets.filter(p => p.length === live.length && live.every(i => p.includes(i)) && !cost(p));
  const result = analyze(live, [original, a, b].map(s => new Map(s.map((n, i) => [n, i]))));
  assert.equal(result.kind, !valid.length ? "cycle" : valid.length > 1 ? "tie" : "unique");
  for (const p of [result.a, result.b]) assert.equal(cost(p), result.inspect(p).count);
  if (result.kind === "tie") assert.notDeepEqual(result.a, result.b);
  counts[result.kind]++;
}
assert.deepEqual(counts, { unique: 10235, cycle: 9400, tie: 1490 });
console.log(JSON.stringify(counts));
