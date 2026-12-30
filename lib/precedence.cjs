"use strict";
// Merge the relative positions of stable cell IDs, independently of contents.
// A matrix stores the source of every precedence constraint. Missing is zero.
const NotebookPrecedence = (() => {
  const maxCells = 500;
  const sources = ["", "unchanged", "A", "B", "both", "base"];
  const requireValid = value => { if (!value) throw new Error("order"); };

  function graph(numbers, positions) {
    const size = numbers.length;
    requireValid(size <= maxCells && new Set(numbers).size === size);
    const edges = new Uint8Array(size * size);
    function record(i, j, direction, source) {
      if (direction) edges[direction > 0 ? i * size + j : j * size + i] = source;
    }
    function direction(pos, i, j) {
      const a = pos.get(numbers[i]), b = pos.get(numbers[j]);
      return a === undefined || b === undefined ? 0 : Math.sign(b - a);
    }
    for (let i = 0; i < size; i++) {
      for (let j = i + 1; j < size; j++) {
        const original = direction(positions[0], i, j);
        const a = direction(positions[1], i, j), b = direction(positions[2], i, j);
        if (a && a === b) record(i, j, a, a === original ? 1 : 4);
        else if (!a && !b) record(i, j, original, 5);
        else if (!a) record(i, j, b, 3);
        else if (!b) record(i, j, a, 2);
        else if (original) {
          // Exactly one branch reversed the original relation.
          if (a === original) record(i, j, b, 3);
          else record(i, j, a, 2);
        } else {
          // Both sides introduce the relation but disagree. Neither wins.
          record(i, j, a, 2);
          record(i, j, b, 3);
        }
      }
    }
    return edges;
  }

  // Strong components isolate incompatible orders from unrelated moves.
  // At most 500 vertices, so the recursion has a small, known bound.
  function components(edges, size) {
    const visit = new Uint16Array(size), low = new Uint16Array(size);
    const active = new Uint8Array(size), stack = [], groups = [];
    let clock = 0;
    function dfs(i) {
      visit[i] = low[i] = ++clock;
      active[i] = 1;
      stack.push(i);
      for (let j = 0; j < size; j++) {
        if (!edges[i * size + j]) continue;
        if (!visit[j]) {
          dfs(j);
          low[i] = Math.min(low[i], low[j]);
        } else if (active[j]) {
          low[i] = Math.min(low[i], visit[j]);
        }
      }
      if (low[i] === visit[i]) {
        const group = [];
        let j;
        do {
          j = stack.pop();
          active[j] = 0;
          group.push(j);
        } while (j !== i);
        groups.push(group.sort((a, b) => a - b));
      }
    }
    for (let i = 0; i < size; i++) if (!visit[i]) dfs(i);
    return groups.sort((a, b) => a[0] - b[0]);
  }

  function analyze(input, positions) {
    const cells = Array.from(input), size = cells.length;
    const edges = graph(cells, positions);
    const groups = components(edges, size);
    function pair(i, j) {
      return { before: cells[i], after: cells[j], source: sources[edges[i * size + j]] };
    }

    // A shortest closed path through the first member of this group.
    function witness(group) {
      const start = group[0], queue = [start], parent = new Map([[start, -1]]);
      for (const i of queue) {
        for (const j of group) {
          if (!edges[i * size + j]) continue;
          if (j === start) {
            const path = [pair(i, start)];
            for (let now = i; now !== start; now = parent.get(now)) {
              path.push(pair(parent.get(now), now));
            }
            return path.reverse();
          }
          if (!parent.has(j)) {
            queue.push(j);
            parent.set(j, i);
          }
        }
      }
      throw new Error("order");
    }
    const loops = groups.filter(g => g.length > 1).map(g => ({
      cells: g.map(i => cells[i]), edges: witness(g)
    }));
    const part = new Uint16Array(size);
    groups.forEach((group, g) => { for (const i of group) part[i] = g; });
    const outgoing = groups.map(() => new Set());
    const degree = new Uint16Array(groups.length);
    let constraints = 0;
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        if (!edges[i * size + j]) continue;
        constraints++;
        const u = part[i], v = part[j];
        if (u === v || outgoing[u].has(v)) continue;
        outgoing[u].add(v);
        degree[v]++;
      }
    }
    let tie = null;
    function propose(prefer) {
      const primary = positions[prefer], other = positions[3 - prefer];
      function rank(i) {
        const number = cells[i];
        return primary.get(number) ?? (maxCells + (other.get(number) ?? (maxCells + i)));
      }
      const byRank = (i, j) => rank(i) - rank(j) || i - j;
      const sorted = groups.map(g => g.slice().sort(byRank));
      const ready = [], pending = degree.slice(), result = [];
      for (let i = 0; i < pending.length; i++) if (!pending[i]) ready.push(i);
      while (ready.length) {
        if (ready.length > 1 && !tie) tie = ready.slice(0, 2).map(i => cells[sorted[i][0]]);
        let pos = 0;
        for (let i = 1; i < ready.length; i++) {
          if (byRank(sorted[ready[i]][0], sorted[ready[pos]][0]) < 0) pos = i;
        }
        const [current] = ready.splice(pos, 1);
        for (const i of sorted[current]) result.push(cells[i]);
        for (const j of outgoing[current]) if (!--pending[j]) ready.push(j);
      }
      requireValid(result.length === size);
      return result;
    }
    const a = propose(1), b = propose(2);
    const lookup = new Map(cells.map((x, i) => [x, i]));
    // Return a window of all reversed requirements. Bound allocation even
    // when the requested order is the reverse of a large notebook.
    function inspect(order, offset = 0, limit = 8) {
      requireValid(Array.isArray(order) && order.length === size && new Set(order).size === size);
      requireValid(Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(limit) && limit >= 0);
      const pos = new Uint16Array(size);
      for (let i = 0; i < size; i++) {
        requireValid(lookup.has(order[i]));
        pos[lookup.get(order[i])] = i;
      }
      const list = [];
      let count = 0;
      for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
          if (edges[i * size + j] && pos[i] > pos[j]) {
            if (count >= offset && list.length < limit) list.push(pair(i, j));
            count++;
          }
        }
      }
      return { count, list };
    }
    const kind = loops.length ? "cycle" : tie ? "tie" : "unique";
    return { kind, loops, tie, constraints, a, b, inspect };
  }

  return Object.freeze({ maxCells, analyze });
})();
if (typeof module !== "undefined" && module.exports) module.exports = NotebookPrecedence;
