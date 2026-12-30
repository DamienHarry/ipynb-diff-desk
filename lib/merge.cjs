"use strict";
// Notebook Diff Desk · three-way merge of clean nbformat 4.5 cells.
const NotebookMerge = ((clean, precedence) => {
  const format = "notebook-diff-desk/merge-1", bundleBytes = 48 * 1024 * 1024;
  const object = x => !!x && typeof x === "object" && !Array.isArray(x);
  const bytes = text => new TextEncoder().encode(text).length;
  const ensure = (condition, code = "schema") => { if (!condition) throw Error(code); };
  const same = (a, b) => a?.signature === b?.signature;

  // CleanReview has already validated the JSON and rejected duplicate keys.
  // Retain raw value tokens. In particular, never send metadata numbers
  // through a Number -> JSON round trip.
  function tokens(text) {
    let at = 0;
    function ws() { while (" \r\n\t".includes(text[at]) && at < text.length) at++; }
    function quoted() {
      const start = at++;
      while (at < text.length && text[at] !== '"') at += text[at] === "\\" ? 2 : 1;
      ensure(at < text.length);
      return text.slice(start, ++at);
    }
    function value() {
      const start = at;
      let depth = 0;
      while (at < text.length) {
        const c = text[at];
        if (!depth && (c === "," || c === "}" || c === "]")) break;
        if (c === '"') { quoted(); continue; }
        if (c === "{" || c === "[") depth++;
        if (c === "}" || c === "]") depth--;
        at++;
      }
      return text.slice(start, at).trimEnd();
    }
    function members(array = false) {
      const out = new Map();
      ws();
      ensure(text[at++] === (array ? "[" : "{"));
      ws();
      while (at < text.length && text[at] !== (array ? "]" : "}")) {
        let key = out.size;
        if (!array) {
          ensure(text[at] === '"');
          key = JSON.parse(quoted());
          ws();
          ensure(text[at++] === ":");
          ws();
        }
        out.set(key, value());
        ws();
        if (text[at] !== ",") break;
        at++;
        ws();
      }
      ensure(text[at] === (array ? "]" : "}"));
      return out;
    }
    return members;
  }

  // Ignore formatting outside strings. Field order or numeric spelling
  // inside metadata can still count as a change. Err toward review.
  function compact(raw) {
    let start = 0, quoted = false;
    const parts = [];
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] === '"') quoted = !quoted;
      else if (quoted && raw[i] === "\\") i++;
      else if (!quoted && " \r\n\t".includes(raw[i])) {
        if (i > start) parts.push(raw.slice(start, i));
        while (i + 1 < raw.length && " \r\n\t".includes(raw[i + 1])) i++;
        start = i + 1;
      }
    }
    parts.push(raw.slice(start));
    return parts.join("");
  }

  function parse(input) {
    const { text, summary } = clean.prepare(input);
    const raw = text.replace(/^\uFEFF/, "");
    const doc = JSON.parse(raw);
    const top = tokens(raw)();
    ensure(top.get("nbformat") === "4" && top.get("nbformat_minor") === "5", "version");
    ensure(top.size === 4 && object(doc.metadata));
    ensure(doc.cells.length <= precedence.maxCells, "limit");
    const meta = top.get("metadata");
    const header = { raw: meta, type: "metadata", text: meta, signature: compact(meta) };
    const list = tokens(top.get("cells"))(true);
    const cells = new Map();
    for (const [i, cell] of doc.cells.entries()) {
      const id = cell.id;
      ensure(typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id) && !cells.has(id), "id");
      const type = cell.cell_type;
      const allowed = type === "code" ? ["outputs", "execution_count"] : ["attachments"];
      ensure(Object.keys(cell).every(k => ["id", "source", "metadata", "cell_type", ...allowed].includes(k)));
      ensure(object(cell.metadata) && (!Object.hasOwn(cell, "attachments") || object(cell.attachments)));
      const source = Array.isArray(cell.source) ? cell.source.join("") : cell.source;
      const piece = list.get(i), fields = tokens(piece)();
      const metadata = fields.get("metadata"), attachments = fields.get("attachments");
      const signature = JSON.stringify([type, source, compact(metadata), attachments && compact(attachments)]);
      cells.set(id, { raw: piece, type, text: source, signature, metadata, attachments, position: i + 1 });
    }
    return { text, summary, cells, header };
  }

  function decide(items, moved) {
    const [base, a, b] = items;
    if (same(a, b)) return [1, same(base, a) ? "same" : a ? "both" : "deleted"];
    if (base && (!a || !b)) {
      const kept = a || b;
      if (same(base, kept) && !moved) return [a ? 2 : 1, "deleted"];
      return [null, "deleteEdit"];
    }
    if (same(base, a)) return [2, "B"];
    if (same(base, b)) return [1, "A"];
    return [null, base ? "changed" : "newId"];
  }

  // A deletion alongside an order change deserves review even when the
  // surviving source is identical. Check all common base pairs.
  function movedIn(original, branch) {
    const moved = new Set();
    const common = [...original.keys()].filter(n => branch.has(n));
    for (let i = 0; i < common.length; i++) {
      for (let j = i + 1; j < common.length; j++) {
        if (branch.get(common[i]) > branch.get(common[j])) {
          moved.add(common[i]);
          moved.add(common[j]);
        }
      }
    }
    return moved;
  }

  function open(inputs) {
    ensure(Array.isArray(inputs) && inputs.length === 3 && inputs.every(x => typeof x === "string"), "inputs");
    const cards = inputs.map(parse);
    const ids = [...new Set(cards.flatMap(item => [...item.cells.keys()]))];
    ensure(ids.length <= precedence.maxCells, "limit");
    // Stable numbers start with the base. A-only then B-only cells follow.
    // Reserve zero for the notebook-level metadata decision.
    const numbers = new Map(ids.map((id, i) => [id, i + 1]));
    const positions = cards.map(c => new Map([...c.cells].map(([id, info]) =>
      [numbers.get(id), info.position - 1])));
    const moves = [movedIn(positions[0], positions[1]), movedIn(positions[0], positions[2])];
    const rows = [null, ...ids].map((id, number) => {
      const versions = cards.map(item => number ? item.cells.get(id) || null : item.header);
      const [pick, why] = decide(versions, moves.some(m => m.has(number)));
      for (const value of versions) if (value) Object.freeze(value);
      return Object.freeze({ number, versions: Object.freeze(versions), pick, why });
    });
    const questions = rows.filter(row => row.pick === null);
    const info = cards.map(item => Object.freeze({
      cells: item.summary.cells, outputs: item.summary.outputBlocks, attachments: item.summary.attachments,
      widgets: item.summary.widgetState, removedTiming: item.summary.parts.timing > 0
    }));

    function review(choices = new Map()) {
      ensure(choices instanceof Map, "choice");
      for (const [i, answer] of choices) {
        ensure(Number.isInteger(i) && rows[i]?.pick === null && (answer === 1 || answer === 2), "choice");
      }
      const unresolved = questions.filter(row => !choices.has(row.number));
      const selected = rows.map(r => r.pick ?? choices.get(r.number));
      const pending = unresolved.some(r => r.why === "deleteEdit");
      const keep = rows.slice(1).filter(row => selected[row.number] === undefined ||
        !!row.versions[selected[row.number]]).map(r => r.number);
      const order = pending ? null : precedence.analyze(keep, positions);
      return { selected, unresolved, keep, order };
    }

    function merge(choices, permutation) {
      const { selected, unresolved, order } = review(choices);
      ensure(!unresolved.length, "unresolved");
      if (permutation === undefined && order.kind === "unique") permutation = order.a;
      ensure(Array.isArray(permutation), "decision");
      const overrides = order.inspect(permutation);
      const winner = i => rows[i].versions[selected[i]];
      const parts = permutation.map(i => winner(i).raw);
      const text = '{\n "cells": [\n' + parts.join(",\n") + '\n ],\n "metadata": ' + winner(0).raw +
        ',\n "nbformat": 4,\n "nbformat_minor": 5\n}\n';
      // Ensure every chosen cell survives in order, with the exact selected
      // clean payload, and cleaning the final notebook is a no-op.
      const out = parse(text);
      ensure(!out.summary.changed && out.header.raw === winner(0).raw &&
        out.cells.size === permutation.length, "verify");
      let i = 0;
      for (const [id, item] of out.cells) {
        ensure(numbers.get(id) === permutation[i] && item.raw === parts[i], "verify");
        i++;
      }
      return { text, overrides: overrides.count };
    }

    // Only the three cleaned notebooks. No Git refs, paths or commit data.
    function pack() {
      const text = JSON.stringify({ format, inputs: cards.map(c => c.text) }) + "\n";
      ensure(bytes(text) <= bundleBytes, "bundleSize");
      return text;
    }

    return Object.freeze({ rows: Object.freeze(rows), questions: Object.freeze(questions),
      info: Object.freeze(info), review, merge, pack });
  }

  function unpack(text) {
    ensure(typeof text === "string" && text.length <= bundleBytes && bytes(text) <= bundleBytes, "bundleSize");
    let doc;
    try { doc = JSON.parse(text); } catch { throw Error("bundle"); }
    ensure(object(doc) && doc.format === format && Array.isArray(doc.inputs) &&
      doc.inputs.length === 3 && doc.inputs.every(x => typeof x === "string"), "bundle");
    // Reject overwritten duplicate properties or extra envelope fields.
    ensure(JSON.stringify({ format, inputs: doc.inputs }) === text.trim(), "bundle");
    return open(doc.inputs);
  }

  function report(model, witness = false) {
    const { keep, order, unresolved } = model.review();
    const data = {
      format: "notebook-diff-desk/merge-report-1",
      inputCells: model.info.map(x => x.cells),
      savedOutputs: model.info.map(x => x.outputs),
      conflicts: unresolved.length,
      keptCells: order ? keep.length : null,
      order: order?.kind ?? "pending",
      loops: order?.loops.length ?? null,
      canMerge: !unresolved.length && order?.kind === "unique"
    };
    if (witness) {
      data.questions = unresolved.map(r => ({ number: r.number, reason: r.why }));
      data.witnesses = order?.loops.map(item => item.edges) ?? [];
      data.tie = order?.tie ?? null;
    }
    return data;
  }

  return Object.freeze({ open, unpack, report, bundleBytes, fileBytes: clean.limits.bytes, maxCells: precedence.maxCells });
})(...(typeof module !== "undefined" && module.exports
  ? [require("./clean.cjs"), require("./precedence.cjs")] : [CleanReview, NotebookPrecedence]));
if (typeof module !== "undefined" && module.exports) module.exports = NotebookMerge;
