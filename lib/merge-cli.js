"use strict";
// This body is appended to the same modules as the offline browser app.
(() => {
  const fs = require("node:fs"), path = require("node:path");
  const { spawnSync } = require("node:child_process");
  const M = NotebookMerge;
  const usage = `Notebook Diff Desk · merge three nbformat 4.5 notebooks
Usage
  node merge.cjs --demo [loop|insert|edit|ready] [--witness]
  node merge.cjs base.ipynb a.ipynb b.ipynb [options]
  node merge.cjs --git notebook.ipynb [options]
  node merge.cjs --open review.nbmerge.json [options]
Options
  --check           Exit 1 if an order or content decision is required
  --witness         Include cell numbers and conflicting order constraints
  --bundle PATH     Create a new .nbmerge.json for review in merge.html
  --out PATH        Create a new .ipynb only for an unambiguous merge
  --match PATH      Compare the current cleaned Git inputs to a review bundle
  --help            Show these instructions
Use only in a trusted repository. --git reads unmerged stages 1, 2 and 3.
The tool never stages files or executes notebook content. Keep bundles
private. They still contain code, Markdown, metadata and attachments.
The notebooks written by this tool have their saved outputs cleared.`;
  const messages = {
    options: "Choose one input mode and at most one output. See --help.",
    missing: "Could not read a regular input file.",
    stage: "Expected one conflicted notebook with all three Git stages. Run in a trusted worktree.",
    changed: "The conflict changed while it was being read. Try again.",
    bundle: "Choose an original .nbmerge.json from this tool.",
    bundleSize: "Review bundles must fit in 48 MiB.",
    write: "Could not create a new file. Choose a new filename in a writable directory.",
    limit: "Limit exceeded. Check notebook, cell, source and JSON sizes.",
    version: "Use nbformat 4.5 with stable cell IDs.",
    id: "A cell ID is missing, repeated, too long or invalid.",
    duplicate: "An input contains a duplicate JSON key.",
    schema: "Check metadata, attachments and notebook fields.",
    invalid: "Use UTF-8 notebook JSON. Read a conflict using --git instead of opening conflict markers."
  };
  function ensure(value, code = "options") { if (!value) throw Error(code); }
  function decode(bytes, bundle = false) {
    if (!bundle) return CleanReview.decode(bytes);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { throw Error("bundle"); }
  }
  function read(file, bundle = false) {
    const size = bundle ? M.bundleBytes : M.fileBytes;
    let stat;
    try { stat = fs.statSync(file); } catch { throw Error("missing"); }
    ensure(stat.isFile(), "missing");
    ensure(stat.size <= size, bundle ? "bundleSize" : "limit");
    let raw;
    try { raw = fs.readFileSync(file); } catch { throw Error("missing"); }
    ensure(raw.length <= size, bundle ? "bundleSize" : "limit");
    return decode(raw, bundle);
  }

  // Plain blobs only. Never parse the working copy, invoke a merge driver,
  // run notebook code, look up missing remote objects or refresh the index.
  function stages(file) {
    ensure(/\.ipynb$/i.test(file) && !file.includes("\0"), "stage");
    const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0",
      GIT_NO_REPLACE_OBJECTS: "1", GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" };
    function git(...args) {
      const result = spawnSync("git", ["--no-pager", "--literal-pathspecs", "-c",
        "core.fsmonitor=false", ...args], {
        env, stdio: ["ignore", "pipe", "pipe"], maxBuffer: M.fileBytes + 1024, timeout: 20000,
        windowsHide: true
      });
      if (result.error?.code === "ENOBUFS") throw Error("limit");
      ensure(!result.error && result.status === 0, "stage");
      return result.stdout;
    }
    const listing = () => git("ls-files", "-z", "--unmerged", "--", file);
    const snapshot = listing();
    const records = snapshot.toString("utf8").split("\0");
    ensure(records.length === 4 && records.pop() === "", "stage");
    let name;
    const inputs = records.map((record, index) => {
      const m = /^100(?:644|755) ([a-f0-9]{40}|[a-f0-9]{64}) ([123])\t([\s\S]+)$/.exec(record);
      ensure(m && Number(m[2]) === index + 1 && (!index || m[3] === name), "stage");
      name = m[3];
      ensure(Number(git("cat-file", "-s", m[1]).toString()) <= M.fileBytes, "limit");
      return decode(git("cat-file", "blob", m[1]));
    });
    ensure(snapshot.equals(listing()), "changed");
    return inputs;
  }

  function write(file, text) {
    ensure(!path.resolve(file).split(path.sep).some(p => p.toLowerCase() === ".git"), "write");
    try {
      fs.writeFileSync(file, text, { flag: "wx", mode: 0o600 });
    } catch { throw Error("write"); }
  }

  function main(args) {
    if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
      console.log(usage);
      return;
    }
    const params = new Map(), names = [];
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === "--") { names.push(...args.slice(i + 1)); break; }
      if (!arg.startsWith("-")) { names.push(arg); continue; }
      ensure(!params.has(arg));
      if (["--check", "--witness"].includes(arg)) params.set(arg, true);
      else if (arg === "--demo") {
        const key = args[i + 1]?.startsWith("-") || !args[i + 1] ? "loop" : args[++i];
        ensure(MergeSamples.names.includes(key));
        params.set(arg, key);
      } else {
        ensure(["--git", "--open", "--bundle", "--out", "--match"].includes(arg));
        const value = args[++i];
        ensure(value && !value.startsWith("-"));
        params.set(arg, value);
      }
    }
    const opt = name => params.get("--" + name);
    ensure([opt("demo"), opt("git"), opt("open"), names.length].filter(Boolean).length === 1);
    ensure(!names.length || names.length === 3);
    ensure([opt("out"), opt("bundle"), opt("match")].filter(Boolean).length <= 1);
    ensure(!opt("out") || /\.ipynb$/i.test(opt("out")));
    ensure(!opt("bundle") || /\.nbmerge\.json$/i.test(opt("bundle")));
    ensure(!opt("match") || opt("git"));
    const model = opt("open") ? M.unpack(read(opt("open"), true)) :
      M.open(opt("demo") ? MergeSamples.make(opt("demo")) :
        opt("git") ? stages(opt("git")) : names.map(file => read(file)));
    const report = M.report(model, !!opt("witness"));
    if (opt("match")) {
      const snapshot = M.unpack(read(opt("match"), true));
      report.sameCleanInputs = snapshot.pack() === model.pack();
      if (!report.sameCleanInputs) process.exitCode = 1;
    }
    if (opt("bundle")) {
      write(opt("bundle"), model.pack());
      report.written = "bundle";
    }
    if (opt("out") && report.canMerge) {
      write(opt("out"), model.merge().text);
      report.written = "notebook";
    }
    if ((opt("check") || opt("out")) && !report.canMerge) process.exitCode = 1;
    console.log(JSON.stringify(report, null, 2));
  }

  try { main(process.argv.slice(2)); }
  catch (err) {
    const key = err.code || err.message;
    console.error(Object.hasOwn(messages, key) ? messages[key] :
      "Could not validate this notebook or build a clean merge.");
    process.exitCode = 2;
  }
})();
