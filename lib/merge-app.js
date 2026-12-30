"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const text = Array.from(document.querySelectorAll("[data-zh]"), el => [el, el.textContent]);
  const M = NotebookMerge;
  const lanes = [1, 0, 2];
  const names = ["base", "a", "b"];
  let zh = false, mode = "loop", model, review, selected = 1;
  let preference = "", sequence, draft = false, edgeOffset = 0, loopIndex = 0;
  let generation = 0, busy = false, error = "", status = "", bundled = false;
  const choices = new Map();
  const t = (en, cn) => zh ? cn : en;
  const title = i => [t("Base", "原版"), t("Branch A", "分支 A"), t("Branch B", "分支 B")][i];
  const alias = i => i ? "C" + i : t("Metadata", "元数据");
  const input = i => $("file" + i);
  const el = (tag, cls, words) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (words !== undefined) node.textContent = words;
    return node;
  };
  function button(words, click, cls) {
    const b = el("button", cls, words);
    b.onclick = click;
    return b;
  }
  function chip(n) { return el("span", "token t" + ((n - 1) % 4), alias(n)); }
  function type(item) {
    return item ? ({
      code: t("Code", "代码"), markdown: "Markdown", raw: t("Raw", "原始文本"), metadata: t("Metadata", "元数据")
    })[item.type] : t("Absent", "无");
  }
  function snippet(version) {
    return version.text.slice(0, 105).replace(/^\s*#+\s*/, "").replace(/\s+/g, " ").trim() ||
      t("Empty", "空白");
  }

  function story() {
    const description = {
      loop: ["A puts the result first. B puts the caveat before the result. Can you keep both moves and the original title before the caveat?",
        "A 把结果移到开头，B 把说明放到结果之前。保留这两处调整后，标题还能排在说明前吗？"],
      insert: ["Two people added notes in the same gap. Both notes fit, but nobody decided which should come first.",
        "两人都在同一处插入批注。两条都可以保留，但先后顺序没有定论。"],
      edit: ["A and B changed the calculation differently. A also deleted a note B edited. Choose each cell’s content before saving.",
        "A 和 B 分别改了计算。A 还删除了 B 修改过的说明。请逐项选择。"],
      ready: ["A adds an observation. B moves and edits a note. The two changes can coexist. Check the new order and save a clean copy.",
        "A 增加了一次观测。B 移动并修订了一条说明。两处修改可以共存，检查顺序后可保存。"]
    };
    $("story").textContent = mode !== "files" ? t(...description[mode]) : bundled ?
      t("Review bundle loaded. The three cleaned versions omit saved outputs. Recheck the index before using the result.",
        "已打开比对包。三个版本都已清除输出。使用结果前请重新核对 Git 索引。") :
      t("The first file is the common base. A and B have equal priority until you choose an order.",
        "第一份文件是共同原版。选择顺序前，A 与 B 的优先级相同。");
  }

  function active() {
    for (const b of $("flow").querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(Number(b.dataset.n) === selected));
    }
    for (const p of $("flow").querySelectorAll("path")) {
      p.classList.toggle("on", Number(p.dataset.n) === selected);
    }
  }

  function inspect(number, navigate = false) {
    selected = number;
    active();
    $("details").open = false;
    content();
    if (navigate) $("focusCell").focus();
  }

  function flow() {
    const area = $("flow");
    const previous = area.scrollTop;
    area.replaceChildren();
    const max = Math.max(...model.info.map(s => s.cells));
    const palette = ["var(--green)", "var(--blue)", "var(--rust)", "var(--violet)"];
    const svg = tag => document.createElementNS("http://www.w3.org/2000/svg", tag);
    function draw(from, to) {
      const lines = svg("svg");
      lines.setAttribute("class", "flow-lines");
      lines.setAttribute("aria-hidden", "true");
      lines.setAttribute("viewBox", "0 0 100 " + max * 57);
      lines.setAttribute("preserveAspectRatio", "none");
      lines.setAttribute("height", String(max * 57));
      for (const { number, versions } of model.rows.slice(1)) {
        const start = versions[from]?.position, end = versions[to]?.position;
        if (!start || !end) continue;
        const a = (start - 1) * 57 + 24, b = (end - 1) * 57 + 24;
        const path = svg("path");
        path.setAttribute("stroke", palette[(number - 1) % palette.length]);
        path.setAttribute("d", "M0 " + a + " C58 " + a + " 42 " + b + " 100 " + b);
        path.dataset.n = String(number);
        lines.append(path);
      }
      return lines;
    }
    if (!max) {
      area.append(el("small", "", t("No cells", "没有单元格")));
      return;
    }
    for (let i = 0; i < lanes.length; i++) {
      const branch = lanes[i], lane = el("div", "lane");
      const ordered = model.rows.slice(1).filter(r => r.versions[branch])
        .sort((a, b) => a.versions[branch].position - b.versions[branch].position);
      for (const { number, versions } of ordered) {
        const version = versions[branch];
        const cell = button("", () => inspect(number, matchMedia("(max-width:990px)").matches), "track-cell");
        cell.dataset.n = String(number);
        const location = el("span", "visually-hidden", [title(branch), version.position, type(version)].join(" · "));
        const short = el("span", "snip", snippet(version));
        short.dir = "auto";
        cell.append(location, chip(number), short);
        lane.append(cell);
      }
      area.append(lane);
      if (i < 2) area.append(draw(branch, lanes[i + 1]));
    }
    area.scrollTop = previous;
    active();
  }

  const reasons = {
    same: ["All versions agree", "三个版本一致"],
    both: ["Both branches supply the same change", "两边改动一致"],
    A: ["Use the change from A", "采用 A 的修改"],
    B: ["Use the change from B", "采用 B 的修改"],
    deleted: ["Removal accepted", "采用删除"],
    changed: ["Different edits", "两边改法不同"],
    newId: ["Different cells use the same new ID", "新增单元格的 ID 相同，内容不同"],
    deleteEdit: ["Deletion versus an edit or a move", "一边删除，另一边编辑或移动"]
  };

  function drawRaw() {
    $("raw").replaceChildren();
    if (!model || !$("details").open) return;
    for (const index of lanes) {
      const value = model.rows[selected].versions[index];
      if (value) $("raw").append(el("h3", "", title(index)), el("pre", "", value.raw));
    }
  }

  function content() {
    const row = model.rows[selected];
    const winner = review.selected[selected];
    const remaining = review.unresolved.length;
    const total = model.rows.length - 1, deleted = total - review.keep.length;
    $("summary").textContent = t(total + " cells · " + deleted + " removed", total + " 个单元格 · 删除 " + deleted + " 个");
    $("focusCell").value = String(selected);
    $("unresolved").hidden = !remaining;
    $("remaining").textContent = t(remaining + " unresolved", "待处理 " + remaining + " 项");
    $("remaining").classList.toggle("attention", !!remaining);
    $("versions").replaceChildren();
    $("choose").replaceChildren();
    const action = winner === undefined ? t("Choose a version", "请选择") :
      row.versions[winner] ? title(winner) : t("Delete", "删除");
    $("decision").replaceChildren(el("strong", "", alias(selected) + " · " + t(...reasons[row.why])),
      row.pick === null ? " · " + action : "");
    for (const i of lanes) {
      const value = row.versions[i];
      const picked = winner === i || (row.why === "both" && i !== 0);
      const block = el("section", picked && row.why !== "same" ? "winner" : "");
      block.append(el("h3", "", title(i) + " · " + type(value)));
      if (value) {
        const shown = value.text.length > 6400 ? value.text.slice(0, 6400) +
          t("\n… Full text in JSON", "\n… 完整内容见 JSON") : value.text;
        block.append(el("pre", "", shown || t("(empty)", "（空白）")));
      }
      $("versions").append(block);
    }
    if (row.why !== "same") {
      const actual = row.versions.filter(Boolean);
      const sameText = actual.length > 1 && actual.every(v => v.text === actual[0].text);
      if (sameText && (new Set(actual.map(v => v.signature)).size > 1)) {
        $("decision").append(el("p", "", t("Source matches. Check the cell type, metadata and attachments in the JSON.",
          "源码相同，请在 JSON 中检查类型、元数据和附件。")));
      }
    }
    if (row.pick === null) {
      const answer = option => {
        const previous = review.keep.join();
        if (option) choices.set(selected, option);
        else choices.delete(selected);
        review = model.review(choices);
        if (previous !== review.keep.join() || !review.order) resetOrder();
        changed();
        $("focusCell").focus();
      };
      for (const side of [1, 2]) {
        const label = row.versions[side] ? t("Keep ", "保留 ") + title(side) :
          t("Delete ", "删除 ") + alias(selected);
        const b = button(label, () => answer(side));
        b.dataset.branch = String(side);
        b.setAttribute("aria-pressed", String(winner === side));
        $("choose").append(b);
      }
      if (winner) $("choose").append(button(t("Undo choice", "撤销选择"), () => answer(0)));
    }
    drawRaw();
  }

  function showEdges(items) {
    const ol = el("ol", "edges");
    const origin = {
      unchanged: ["Unchanged", "沿用原版"], both: ["A and B", "两边一致"],
      A: ["From A", "来自 A"], B: ["From B", "来自 B"], base: ["Base only", "仅原版"]
    };
    for (const item of items) {
      const li = el("li");
      const arrow = el("span", "", "→");
      arrow.setAttribute("aria-hidden", "true");
      li.append(chip(item.before), arrow, el("span", "visually-hidden", t("before", "在前")),
        chip(item.after), el("small", "", t(...origin[item.source])));
      ol.append(li);
    }
    return ol;
  }

  function proof() {
    const { order } = review;
    const kind = order?.kind || "pending";
    $("kind").textContent = ({
      cycle: t("Order loop", "顺序循环"), tie: t("Multiple orders", "多种顺序"),
      unique: t("One order", "顺序唯一"), pending: t("Pending", "等待选择")
    })[kind];
    $("kind").classList.toggle("attention", kind !== "unique");
    $("options").hidden = kind === "unique" || kind === "pending";
    const panel = $("proof");
    panel.replaceChildren();
    const explain = (en, cn) => panel.append(el("p", "", t(en, cn)));
    if (kind === "pending") {
      explain("Choose whether to keep the disputed cells first.", "请先确定是否保留存在删除争议的单元格。");
    } else if (kind === "unique") {
      explain("All relative positions fit one order. Check it before saving.", "所有先后关系只对应一种顺序。保存前请核对。");
    } else if (kind === "cycle") {
      explain("These requirements form a loop. Each arrow means “must come before”. At least one requirement must give way.",
        "这些要求形成了循环。箭头从必须在前的单元格指向排在后面的单元格。至少需要放弃一项要求。");
      if (order.loops.length > 1) {
        const picker = el("select");
        picker.setAttribute("aria-label", t("Inspect an order loop", "查看顺序循环"));
        order.loops.forEach((loop, i) => {
          const opt = el("option", "", t("Loop ", "循环 ") + (i + 1) + " / " + order.loops.length);
          opt.value = String(i);
          picker.append(opt);
        });
        picker.value = String(loopIndex);
        picker.onchange = () => { loopIndex = Number(picker.value); proof(); $("proof").querySelector("select").focus(); };
        panel.append(picker);
      }
      panel.append(showEdges(order.loops[loopIndex].edges));
      explain("Prefer one branch inside conflicting groups, or specify the full order. Your content choices stay separate.",
        "可以在冲突组内优先采用某个分支的顺序，也可以手动指定整体顺序。内容选择不会随之改变。");
    }
    if (order?.tie) {
      const [x, y] = order.tie.map(alias);
      explain("Both " + x + " and " + y + " could come first at the same step. Check the suggested orders.",
        x + " 和 " + y + " 在同一步都可以排在前面。请核对建议顺序。");
    }
  }

  function resetOrder() {
    preference = "";
    sequence = undefined;
    loopIndex = 0;
    edgeOffset = 0;
    draft = false;
    $("numbers").value = "";
    $("orderError").textContent = "";
  }

  function preview() {
    const { order, unresolved, keep } = review;
    const unique = order?.kind === "unique";
    if (unique) sequence = order.a.slice();
    $("preferA").setAttribute("aria-pressed", String(preference === "A"));
    $("preferB").setAttribute("aria-pressed", String(preference === "B"));
    $("custom").setAttribute("aria-expanded", String(draft));
    $("manual").hidden = !draft;
    $("result").replaceChildren();
    $("overrides").replaceChildren();
    $("sequence").replaceChildren();
    $("kept").textContent = order ? t(keep.length + " cells", keep.length + " 个单元格") : "";
    if (sequence && order) {
      const { count, list } = order.inspect(sequence, edgeOffset);
      const result = count ?
        t(count + " of " + order.constraints + " requirements reversed", "共 " + order.constraints + " 项要求，逆转 " + count + " 项") :
        t("All " + order.constraints + " requirements satisfied", "全部 " + order.constraints + " 项要求均满足");
      $("result").append(el("strong", "", result));
      if (count) {
        $("overrides").append(el("p", "", t("Your preview reverses the arrows below.", "下列箭头表示预览中被逆转的原要求。")), showEdges(list));
        if (count > 8) {
          const row = el("div", "row");
          const page = delta => { edgeOffset += delta; preview(); $("kind").focus(); };
          const prev = button(t("Back", "上一页"), () => page(-8));
          const more = button(t("More", "下一页"), () => page(8));
          prev.disabled = edgeOffset === 0;
          more.disabled = edgeOffset + 8 >= count;
          row.append(prev, el("small", "", (edgeOffset + 1) + "–" + (edgeOffset + list.length) + " / " + count), more);
          $("overrides").append(row);
        }
      }
      for (const n of sequence) {
        const cell = button("", () => inspect(n, true));
        cell.append(chip(n));
        $("sequence").append(cell);
      }
    }
    $("save").disabled = !sequence || !order || draft || !!unresolved.length;
    $("cause").textContent = draft ? t("Apply or cancel the draft order.", "请应用或取消草拟顺序。") :
      unresolved.length ? t("Resolve the remaining content decisions.", "请先处理内容冲突。") :
      !sequence ? t("Choose an order to preview the result.", "请先选择顺序，再预览结果。") :
      !sequence.length ? t("All cells will be removed.", "结果中没有任何单元格。") :
        t("Select a cell above to check its content.", "点击上方单元格核对内容。");
  }

  function changed() {
    status = "";
    error = "";
    alerts();
    document.querySelector(".workspace").classList.toggle("pending", !!review.unresolved.length);
    content();
    proof();
    preview();
  }

  function useOrder(order, name) {
    sequence = order.slice();
    preference = name;
    draft = false;
    edgeOffset = 0;
    $("orderError").textContent = "";
    status = "";
    error = "";
    alerts();
    preview();
  }

  const messages = {
    id: ["Cell IDs must be present, unique and at most 64 ASCII letters, digits, dashes or underscores.",
      "每个单元格必须有唯一 ID，最长 64 位，只能含英文字母、数字、横线和下划线。"],
    version: ["Use nbformat 4.5 notebooks with stable cell IDs.", "请使用含稳定单元格 ID 的 nbformat 4.5 笔记本。"],
    limit: ["A file, source or structure exceeds a limit. Try a smaller notebook.", "输入文件、源码或结构超出限制。请尝试较小的笔记本。"],
    invalid: ["Use UTF-8 notebook JSON without conflict markers. To review Git stages, open a review bundle.",
      "请使用没有冲突标记的 UTF-8 笔记本 JSON。查看 Git 暂存版本时请使用比对包。"],
    duplicate: ["Duplicate JSON key. Check the source files.", "JSON 键有重复，请检查文件。"],
    schema: ["Check notebook metadata, cell fields and attachments.", "请核对笔记本元数据、单元格字段和附件。"],
    bundle: ["Use an original .nbmerge.json review bundle.", "请选择原始 .nbmerge.json 比对包。"],
    bundleSize: ["Review bundles must fit in 48 MiB.", "比对包最大 48 MiB。"],
    read: ["Could not read the input. Check all three versions or the bundle.", "读取失败。请检查三个版本或比对包。"],
    output: ["Cannot verify or save the merged file. Check the size and choices.", "无法验证或保存合并结果。请检查文件大小和选择。"]
  };
  const notices = {
    loading: ["Checking the versions…", "正在检查各个版本…"],
    saved: ["Prepared merged.ipynb. Check the contents before opening it in Jupyter.", "已生成 merged.ipynb。请先检查内容，再使用 Jupyter 打开。"],
    report: ["Prepared the report without paths, source, IDs or outputs.", "已生成报告，不含路径、源代码、ID 或输出。"]
  };

  function alerts() {
    $("error").textContent = error ? t(...messages[error]) : "";
    $("status").textContent = status ? t(...notices[status]) : "";
  }
  function refresh() {
    $("inputs").hidden = mode !== "files";
    $("desk").hidden = !model;
    $("sample").value = mode;
    $("pick").textContent = mode === "files" ? t("Try example", "体验示例") : t("Open files", "打开文件");
    for (const [i, name] of names.entries()) {
      const has = !!input(i).files.length;
      $(name).classList.toggle("active", has);
      $(name).querySelector("small").textContent = has ? t("Selected · Replace", "已选 · 更换") : t("Choose .ipynb", "选择 .ipynb");
    }
    $("compare").disabled = busy || names.some((_, i) => !input(i).files.length);
    alerts();
    if (!model) return;
    story();
    $("focusCell").replaceChildren();
    const shortcuts = {
      both: t("Both", "两边一致"), A: "A", B: "B", deleted: t("Deleted", "删除"),
      changed: t("Conflict", "内容冲突"), deleteEdit: t("Delete or keep", "删除或保留"), newId: t("ID conflict", "ID 冲突")
    };
    for (const row of model.rows) {
      const option = el("option", "", alias(row.number) + (row.why === "same" ? "" : " · " + shortcuts[row.why]));
      option.value = String(row.number);
      $("focusCell").append(option);
    }
    document.querySelector(".workspace").classList.toggle("pending", !!review.unresolved.length);
    flow();
    content();
    proof();
    preview();
  }
  function localize() {
    document.documentElement.lang = t("en", "zh");
    document.title = t("Merge notebooks", "合并笔记本") + " · Notebook Diff Desk";
    for (const [node, en] of text) node.textContent = t(en, node.dataset.zh);
    $("lang").textContent = t("中文", "English");
    $("lang").lang = t("zh", "en");
    $("kind").tabIndex = -1;
    if ($("orderError").textContent) orderWarning();
    refresh();
  }

  function discard(clearFiles) {
    generation++;
    busy = false;
    bundled = false;
    error = "";
    status = "";
    model = review = undefined;
    choices.clear();
    resetOrder();
    $("details").open = false;
    for (const id of ["flow", "focusCell", "decision", "versions", "choose", "raw", "proof",
        "result", "overrides", "sequence", "summary", "remaining", "cause", "kept"]) $(id).replaceChildren();
    if (clearFiles) for (const i of names.keys()) input(i).value = "";
    $("bundleFile").value = "";
    $("save").disabled = true;
  }
  function show(m) {
    model = m;
    review = model.review();
    const edited = model.rows.find(row => row.number && row.why !== "same");
    selected = model.questions[0]?.number ?? edited?.number ?? (model.rows.length > 1 ? 1 : 0);
  }
  function changeMode(key) {
    discard(true);
    mode = key;
    if (mode !== "files") show(M.open(MergeSamples.make(mode)));
    localize();
  }
  function readHash() {
    const hash = location.hash.slice(1);
    const key = hash.replace(/-zh$/, "");
    zh = hash === "zh" || hash.endsWith("-zh");
    const next = [...MergeSamples.names, "files"].includes(key) ? key : "loop";
    if (next === mode && (model || next === "files")) localize();
    else changeMode(next);
  }
  function markHash() {
    const value = "#" + mode + (zh ? "-zh" : "");
    try { history.replaceState(null, "", value); }
    catch { if (location.hash !== value) location.hash = value; }
  }

  async function read(file, pack) {
    if (file.size > (pack ? M.bundleBytes : M.fileBytes)) throw Error(pack ? "bundleSize" : "limit");
    const data = await file.arrayBuffer();
    if (!pack) return CleanReview.decode(data);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(data); }
    catch { throw Error("bundle"); }
  }
  async function load(file) {
    discard(!!file);
    const turn = generation;
    busy = true;
    status = "loading";
    refresh();
    try {
      const contents = file ? await read(file, true) :
        await Promise.all(names.map((_, i) => read(input(i).files[0], false)));
      if (turn !== generation) return;
      bundled = !!file;
      show(file ? M.unpack(contents) : M.open(contents));
    } catch (err) {
      if (turn !== generation) return;
      const code = err.code || err.message;
      error = Object.hasOwn(messages, code) ? code : "read";
    } finally {
      if (turn === generation) {
        busy = false;
        status = "";
        refresh();
        $(error ? "error" : "flowTitle").focus();
      }
    }
  }
  function save(name, value, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([value], { type }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  }
  function orderWarning() {
    $("orderError").textContent = t("Use each retained cell number exactly once. Check for missing or repeated numbers.",
      "请检查缺项和重复项，每个保留的单元格编号都要出现一次。");
  }
  $("sample").onchange = () => { changeMode($("sample").value); markHash(); };
  $("pick").onclick = () => { changeMode(mode === "files" ? "loop" : "files"); markHash(); };
  $("lang").onclick = () => { zh = !zh; markHash(); localize(); };
  $("focusCell").onchange = () => inspect(Number($("focusCell").value));
  $("unresolved").onclick = () => {
    const rows = review.unresolved;
    const next = rows.find(r => r.number > selected) || rows[0];
    if (next) inspect(next.number, true);
  };
  $("details").ontoggle = drawRaw;
  for (const [i, name] of names.entries()) {
    $(name).onclick = () => input(i).click();
    input(i).onchange = () => { discard(false); refresh(); };
  }
  $("bundle").onclick = () => $("bundleFile").click();
  $("bundleFile").onchange = () => {
    const file = $("bundleFile").files[0];
    if (file) load(file);
  };
  $("clear").onclick = () => { discard(true); refresh(); $("base").focus(); };
  $("compare").onclick = () => load(null);
  $("preferA").onclick = () => useOrder(review.order.a, "A");
  $("preferB").onclick = () => useOrder(review.order.b, "B");
  $("custom").onclick = () => {
    draft = true;
    $("numbers").value = (sequence || review.order.a).map(alias).join(" ");
    $("orderError").textContent = "";
    preview();
    $("numbers").focus();
  };
  $("cancel").onclick = () => {
    draft = false;
    $("orderError").textContent = "";
    preview();
    $("custom").focus();
  };
  $("apply").onclick = () => {
    const parts = $("numbers").value.trim().toUpperCase().split(/\s+/);
    try {
      if (parts.some(word => !/^C?[1-9]\d{0,2}$/.test(word))) throw Error("order");
      const numbers = parts.map(word => Number(word.replace(/^C/, "")));
      review.order.inspect(numbers);
      useOrder(numbers, "custom");
      $("custom").focus();
    } catch { orderWarning(); }
  };
  $("save").onclick = () => {
    if ($("save").disabled || !model) return;
    error = status = "";
    try {
      const output = model.merge(choices, sequence);
      save("merged.ipynb", output.text, "application/x-ipynb+json");
      status = "saved";
    } catch { error = "output"; $("error").focus(); }
    alerts();
  };
  $("report").onclick = () => {
    if (!model) return;
    const state = { ...M.report(model, true),
      review: { unresolved: review.unresolved.length, currentOrder: review.order?.kind ?? "pending",
        orderSource: draft ? "draft" : preference || (sequence ? "unique" : null),
        reversed: sequence && !draft ? review.order.inspect(sequence).count : null,
        ready: !$("save").disabled } };
    save("notebook-merge-report.json", JSON.stringify(state, null, 2) + "\n", "application/json");
    error = "";
    status = "report";
    alerts();
  };
  window.addEventListener("hashchange", readHash);
  window.addEventListener("pagehide", () => { discard(true); refresh(); });
  window.addEventListener("pageshow", e => { if (e.persisted) readHash(); });
  readHash();
})();
