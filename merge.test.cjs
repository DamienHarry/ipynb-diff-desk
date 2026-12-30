"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const M = require("./lib/merge.cjs");
const S = require("./lib/merge-samples.cjs");
const P = require("./lib/precedence.cjs");
const doc = (cells, metadata = {}) => JSON.stringify({ cells, nbformat: 4, nbformat_minor: 5, metadata });
const md = (id, source = id, metadata = {}) => ({ id, cell_type: "markdown", metadata, source });
const read = text => JSON.parse(text).cells;
const ids = result => read(result.text).map(c => c.id);
const fail = (run, why) => assert.throws(run, e => (e.code || e.message) === why);
const make = key => M.open(S.make(key));
const map = (...pairs) => new Map(pairs);
const order = (s, a, b) => M.open([s, a, b].map(text => doc([...text].map(k => md(k)))));
const positions = (...arrays) => arrays.map(p => new Map(Array.from(p, (x, i) => [x, i])));

test("the order loop has three witnesses and no conflicting content", () => {
  const m = make(), { order: g } = m.review();
  assert.equal(g.kind, "cycle");
  assert.equal(g.constraints, 3);
  assert.equal(m.questions.length, 0);
  assert.deepEqual(g.loops[0].edges, [
    { before: 1, after: 3, source: "unchanged" }, { before: 3, after: 2, source: "B" },
    { before: 2, after: 1, source: "A" }
  ]);
  fail(() => m.merge(), "decision");
  assert.deepEqual(g.a, [2, 1, 3]);
  assert.deepEqual(g.b, [1, 3, 2]);
  for (const choice of [g.a, g.b, [3, 2, 1]]) {
    const out = m.merge(map(), choice);
    assert.equal(out.overrides, 1);
    const cells = read(out.text);
    assert.ok(cells.some(c => c.source[0].includes(", 8]")));
    assert.ok(cells.some(c => c.source[0].includes("No holiday")));
    assert.deepEqual(cells.find(c => c.cell_type === "code").outputs, []);
    assert.doesNotMatch(out.text, /execute_result/);
  }
});

test("two notes in the same gap are unordered, and neither is discarded", () => {
  const m = make("insert"), { order: g } = m.review();
  assert.equal(g.kind, "tie");
  assert.deepEqual(g.tie, [4, 5]);
  assert.deepEqual(g.a, [1, 4, 5, 2, 3]);
  assert.deepEqual(g.b, [1, 5, 4, 2, 3]);
  for (const choice of [g.a, g.b]) {
    assert.equal(m.merge(map(), choice).overrides, 0);
    assert.equal(g.inspect(choice).count, 0);
  }
  fail(() => m.merge(), "decision");
});

test("two independent loops keep unrelated moves and explain every reversal", () => {
  const m = order("abcdefgh", "bacedfhg", "acbdfegh");
  const { order: g } = m.review();
  assert.deepEqual(g.loops.map(x => x.cells), [[1, 2, 3], [4, 5, 6]]);
  for (const choice of [g.a, g.b]) {
    assert.deepEqual(choice.slice(-2), [8, 7]);
    assert.equal(g.inspect(choice).count, 2);
    assert.deepEqual(g.inspect(choice, 1, 1).list, g.inspect(choice).list.slice(1));
  }
  assert.equal(g.inspect([8, 7, 6, 5, 4, 3, 2, 1], 0, 0).list.length, 0);
});

test("opposed orders without a base relation produce a two-edge cycle", () => {
  const { order: g } = order("", "ab", "ba").review();
  assert.equal(g.kind, "cycle");
  assert.deepEqual(g.loops[0].edges.map(e => e.source), ["A", "B"]);
  assert.equal(g.inspect(g.a).count, 1);
  assert.equal(g.inspect(g.b).count, 1);
});

test("a single unambiguous merge combines changes without stale outputs", () => {
  const m = make("ready");
  assert.equal(M.report(m).canMerge, true);
  const merged = m.merge();
  assert.equal(merged.overrides, 0);
  assert.deepEqual(ids(merged), ["question", "scope", "observations"]);
  const row = read(merged.text).at(-1);
  assert.equal(row.execution_count, null);
  assert.equal(row.source[0], "minutes = [2, 4, 6, 8]\n");
  assert.match(merged.text, /holiday/);
});

test("an edit or deletion waits for its own choice before order is computed", () => {
  const m = make("edit");
  assert.deepEqual(m.questions.map(q => q.why), ["changed", "deleteEdit"]);
  assert.equal(m.review().order, null);
  fail(() => m.merge(), "unresolved");
  fail(() => m.merge(map([2, 1])), "unresolved");
  const takeA = m.merge(map([2, 1], [3, 1]));
  assert.deepEqual(ids(takeA), ["question", "observations"]);
  const takeB = m.merge(map([2, 2], [3, 2]));
  assert.deepEqual(ids(takeB), ["question", "observations", "scope"]);
  assert.equal(read(takeB.text)[1].source[0], "minutes = [2, 4, 8]\n");
  assert.equal(m.review().unresolved.length, 2);
});

test("a deletion against a moved cell is a decision even with matching source", () => {
  const m = order("abc", "ac", "bac");
  assert.deepEqual(m.questions.map(x => [x.number, x.why]), [[2, "deleteEdit"]]);
  assert.deepEqual(ids(m.merge(map([2, 1]))), ["a", "c"]);
  assert.deepEqual(ids(m.merge(map([2, 2]))), ["b", "a", "c"]);
  assert.deepEqual(ids(order("abc", "ac", "abc").merge()), ["a", "c"]);
  assert.deepEqual(ids(order("ab", "", "").merge()), []);
  assert.deepEqual(ids(order("", "", "").merge()), []);
});

test("one ID invented on both sides cannot hide differing cells", () => {
  const m = M.open([doc([]), doc([md("constructor", "L")]), doc([md("constructor", "R")])]);
  assert.equal(m.questions[0].why, "newId");
  assert.equal(read(m.merge(map([1, 1])).text)[0].source, "L");
  assert.equal(read(m.merge(map([1, 2])).text)[0].source, "R");
  const other = M.open([doc([]), doc([md("__proto__", ["x", "y"])]), doc([md("__proto__", "xy")])]);
  assert.equal(other.questions.length, 0);
  assert.equal(read(other.merge().text)[0].id, "__proto__");
});

test("JSON strings, source arrays, exact numbers, attachments and output cleanup", () => {
  const line = 'raw "quote", \\\\ backslash }\n{ "k" : "not a key" } ] \u00a0 🧪';
  const note = { ...md("math", line), attachments: { "p.png": { "image/png": "YWJj" } } };
  const code = { id: "code", source: ["x = 2\n"], cell_type: "code", execution_count: 15,
    outputs: [{ output_type: "stream", name: "stdout", text: "private payload" }],
    metadata: { tags: ["kept"], execution: { start: "then" } } };
  const raw = doc([note, code], { custom: { n: 123, value: "🇨🇳" }, widgets: { state: "remove" } })
    .replace('"n":123', '"n":9007199254740993');
  const a = "\ufeff\n " + raw + "\n";
  const b = raw.replace('"cells":', '"\\u0063ells" : \r\n ');
  const m = M.open([raw, a, b]), merged = m.merge();
  assert.equal(m.questions.length, 0);
  assert.match(merged.text, /9007199254740993/);
  assert.deepEqual(read(merged.text)[0], note);
  assert.deepEqual(read(merged.text)[1].metadata, { tags: ["kept"] });
  assert.deepEqual(read(merged.text)[1].outputs, []);
  assert.doesNotMatch(merged.text + m.pack(), /private payload|widgets|remove/);
  assert.equal(M.unpack(m.pack()).merge().text, merged.text);
});

test("metadata with differing large integers is never silently rounded", () => {
  const text = n => doc([md("a", "same", { n: 123 })], { n: 123 }).replaceAll("123", n);
  const m = M.open(["1e-60", "9007199254740992", "9007199254740993"].map(text));
  assert.deepEqual(m.questions.map(q => q.number), [0, 1]);
  const result = m.merge(map([0, 1], [1, 2]));
  assert.match(result.text, /9007199254740992/);
  assert.match(result.text, /9007199254740993/);
});

test("unsupported schema, missing IDs and duplicate JSON keys fail closed", () => {
  const valid = doc([md("x")]);
  for (const invalid of [doc([md("x"), md("x")]), doc([md("a b")]), doc([md("")]),
    doc([md("d".repeat(65))]), doc([{ ...md("x"), id: 123 }]), doc([{ ...md("x"), id: undefined }])]) {
    fail(() => M.open([valid, invalid, valid]), "id");
  }
  fail(() => M.open([valid, valid, valid.replace("minor\":5", "minor\":4")]), "version");
  fail(() => M.open([valid, valid, valid.replace("minor\":5", "minor\":5.000000000000001")]), "version");
  fail(() => M.open([valid, valid, valid.replace('"id"', '"\\u0069d":"x","id"')]), "duplicate");
  fail(() => M.open([valid, valid, '<<<<<<< HEAD\n' + valid]), "invalid");
  fail(() => M.open([valid, valid, doc([{ ...md("x"), attachments: 3 }])]), "schema");
  fail(() => M.open([valid, valid, doc([{ ...md("x"), other: "data" }])]), "schema");
});

test("custom ordering requires every selected cell exactly once", () => {
  const m = make();
  for (const bad of [[1], [1, 2, 2], [2, 3, 4], [1, 3, "2"], [1, 2, 3, 3], [1, 2, 0], [1, 2, NaN]]) {
    fail(() => m.merge(map(), bad), "order");
  }
  for (const bad of [map([1, 1]), map(["2", 2]), map([2, "A"]), map([99, 1]), map([2, 0]), {}]) {
    fail(() => make("edit").review(bad), "choice");
  }
  assert.throws(() => { m.rows[1].versions[0].raw = "new"; });
  m.review().order.a.pop();
  assert.equal(m.review().order.a.length, 3);
});

test("reports contain only numbers, states and labels, bundles remain private", () => {
  const inputs = S.make().map(raw => raw.replaceAll("observations", "PRIVATE_ID")
    .replaceAll("Weekday", "PRIVATE_TEXT"));
  const model = M.open(inputs);
  const text = JSON.stringify(M.report(model, true));
  assert.doesNotMatch(text, /PRIVATE|minutes|holiday/);
  assert.match(model.pack(), /PRIVATE_TEXT/);
  for (const bad of [model.pack().replace("merge-1", "merge-2"), model.pack().replace("{", '{"format":"bad",'),
    model.pack().replace("{", '{"path":"x",'), "<html>", "{}"]) fail(() => M.unpack(bad), "bundle");
});

test("a 500-cell chain and one large loop stay in bounds", () => {
  const base = Array.from({ length: P.maxCells }, (_, i) => i + 1);
  const plain = P.analyze(base, positions(base, base, base));
  assert.equal(plain.kind, "unique");
  assert.equal(plain.constraints, 124750);
  assert.deepEqual(plain.a, base);
  const a = base.map(i => i % 2 ? i + 1 : i - 1);
  const b = base.map(i => i === 1 || i === 500 ? i : i % 2 ? i - 1 : i + 1);
  const result = P.analyze(base, positions(base, a, b));
  assert.equal(result.kind, "cycle");
  assert.equal(result.loops[0].cells.length, 500);
  const full = doc(base.map(i => md("x" + i)));
  fail(() => M.open([full, full, doc([md("new")])]), "limit");
});

function workspace(run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "desk-fixture-"));
  try {
    fs.copyFileSync(path.join(__dirname, "merge.cjs"), path.join(tmp, "merge.cjs"));
    const env = { ...process.env, HOME: tmp, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: os.devNull };
    for (const key of ["GIT_INDEX_FILE", "GIT_DIR", "GIT_WORK_TREE", "GIT_OBJECT_DIRECTORY",
      "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_COMMON_DIR", "GIT_CONFIG_COUNT"]) delete env[key];
    function execute(cmd, args, status = 0, input = "") {
      const result = spawnSync(cmd, args, { cwd: tmp, encoding: "utf8", timeout: 20000, input, env });
      assert.equal(result.status, status, result.stderr);
      return result;
    }
    const git = (args, status, input) => execute("git",
      ["-c", "user.name=Fixture", "-c", "user.email=test@example.invalid",
        "-c", "core.autocrlf=false", ...args], status, input).stdout;
    const cli = (args, status = 0) => {
      const res = execute(process.execPath, ["merge.cjs", ...args], status);
      assert.doesNotMatch(res.stdout + res.stderr, /PRIVATE|desk-fixture-|observations|train\?|holiday/);
      if (status === 2) {
        assert.ok(res.stderr.length && !res.stdout);
        return res.stderr;
      }
      assert.equal(res.stderr, "");
      return JSON.parse(res.stdout);
    };
    run(tmp, cli, git);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test("standalone CLI refuses to write conflicts and overwrite existing files", () => workspace((dir, cli) => {
  const load = name => fs.readFileSync(path.join(dir, name), "utf8");
  const out = "PRIVATE-target.ipynb", bundle = "PRIVATE-case.nbmerge.json";
  assert.equal(cli(["--demo", "--check"], 1).canMerge, false);
  assert.equal(cli(["--demo", "insert", "--out", out], 1).order, "tie");
  assert.equal(fs.existsSync(path.join(dir, out)), false);
  const report = cli(["--demo", "edit", "--bundle", bundle, "--witness"]);
  assert.equal(report.written, "bundle");
  assert.equal(report.questions.length, 2);
  const original = load(bundle);
  assert.equal(cli(["--open", bundle]).order, "pending");
  cli(["--demo", "--bundle", bundle], 2);
  assert.equal(load(bundle), original);
  assert.equal(cli(["--demo", "ready", "--out", out]).written, "notebook");
  assert.equal(load(out), make("ready").merge().text);
  cli(["--demo", "ready", "--out", out], 2);
  assert.equal(load(out), make("ready").merge().text);
  for (const args of [[], ["--demo", "unknown"], ["--open", bundle, "--git", out],
    ["--demo", "--check", "--check"], ["--demo", "ready", "--out", "PRIVATE.json"],
    ["--demo", "--bundle", "PRIVATE.ipynb"], ["--open", "PRIVATE-missing"], ["--demo", "--match", bundle],
    ["--git", "PRIVATE.txt"], ["1", "2"], ["--open", bundle, "--out", out, "--bundle", bundle]]) cli(args, 2);
}));

test("three paths are equivalent to the built-in case, including non-ASCII and spaces", () => workspace((dir, cli) => {
  const paths = ["PRIVATE 共同版本.ipynb", "PRIVATE-A.ipynb", "PRIVATE-B.ipynb"];
  for (const [i, s] of S.make().entries()) fs.writeFileSync(path.join(dir, paths[i]), s);
  assert.deepEqual(cli([...paths, "--witness"]), cli(["--demo", "loop", "--witness"]));
  fs.writeFileSync(path.join(dir, paths[1]), Buffer.of(0xff, 0xfe));
  cli(paths, 2);
}));

test("read real Git stages and detect a same-size change without touching a conflict", () => workspace((dir, cli, git) => {
  git(["init", "-q", "--initial-branch=main", "--template="]);
  const file = "PRIVATE test [1].ipynb", p = path.join(dir, file);
  const inputs = S.make();
  function commit(i) {
    fs.writeFileSync(p, inputs[i]);
    git(["--literal-pathspecs", "add", "--", file]);
    git(["commit", "-qm", "Test " + i]);
  }
  commit(0);
  git(["branch", "second"]);
  commit(1);
  git(["switch", "-q", "second"]);
  commit(2);
  git(["switch", "-q", "main"]);
  cli(["--git", file], 2);
  git(["merge", "--no-edit", "second"], 1);
  const state = () => [fs.readFileSync(p), fs.readFileSync(path.join(dir, ".git/index"))];
  const snapshot = state();
  assert.match(snapshot[0].toString(), /<<<<<<< /);
  const name = "PRIVATE.nbmerge.json";
  const result = cli(["--git", file, "--bundle", name, "--witness", "--check"], 1);
  assert.equal(result.order, "cycle");
  assert.equal(result.witnesses[0].length, 3);
  assert.equal(fs.readFileSync(path.join(dir, name), "utf8"), make().pack());
  assert.equal(cli(["--git", file, "--match", name]).sameCleanInputs, true);
  assert.deepEqual(state(), snapshot);

  // Replace the stage-2 object in this disposable repository only.
  const replacement = inputs[1].replace("2, 4, 6, 8", "2, 4, 6, 9");
  assert.equal(replacement.length, inputs[1].length);
  assert.notEqual(replacement, inputs[1]);
  const oid = git(["hash-object", "-w", "--stdin"], 0, replacement).trim();
  git(["update-index", "--index-info"], 0, "100644 " + oid + " 2\t" + file + "\n");
  const changed = state();
  assert.equal(cli(["--git", file, "--match", name], 1).sameCleanInputs, false);
  assert.deepEqual(state(), changed);
}));
