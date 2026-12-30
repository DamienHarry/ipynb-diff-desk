"use strict";
// A fictional field report. The tools never run the code inside these cells.
const MergeSamples = (() => {
  const names = Object.freeze(["loop", "insert", "edit", "ready"]);
  function make(key = "loop") {
    if (!names.includes(key)) throw Error("example");
    const note = (id, line) => ({ id, cell_type: "markdown", metadata: {}, source: [line] });
    function mean(numbers) {
      const average = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      return {
        id: "observations", cell_type: "code", metadata: {}, execution_count: 3,
        source: ["minutes = [" + numbers.join(", ") + "]\n", "sum(minutes) / len(minutes)"],
        outputs: [{ output_type: "execute_result", data: { "text/plain": [String(average)] },
          metadata: {}, execution_count: 3 }]
      };
    }
    const title = note("question", "# How late was the train?");
    const scope = note("scope", "Weekday trips only.");
    const caveat = note("scope", "Weekday trips only. No holiday service.");
    const initial = mean([2, 4, 6]), revised = mean([2, 4, 6, 8]);
    const base = [title, initial, scope];
    const doc = cells => JSON.stringify({ cells, metadata: {}, nbformat: 4, nbformat_minor: 5 }, null, 1) + "\n";
    const cases = {
      loop: [base, [revised, title, scope], [title, caveat, initial]],
      insert: [base, [title, note("line", "Northbound trains."), initial, scope],
        [title, note("unit", "All times in minutes."), initial, scope]],
      edit: [base, [title, revised], [title, mean([2, 4, 8]), caveat]],
      ready: [base, [title, revised, scope], [title, caveat, initial]]
    };
    return cases[key].map(doc);
  }
  return Object.freeze({ names, make });
})();
if (typeof module !== "undefined" && module.exports) module.exports = MergeSamples;
