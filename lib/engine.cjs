"use strict";
// Only source and type affect edits. Count storage containers without retaining payloads.
const limits = {bytes: 12 * 1024 * 1024, cells: 2500, source: 4000000, lines: 1400};

function parseNotebook(raw, inventory=null, payloads=null) {
  let data;
  try { data = JSON.parse(raw.replace(/^\uFEFF/, "")); }
  catch { throw Error("badJSON"); }
  if (!data || data.nbformat !== 4 || !Array.isArray(data.cells)) throw Error("badBook");
  if (data.cells.length > limits.cells) throw Error("bigBook");
  let chars = 0;
  const cells = data.cells.map((row, index) => {
    if (!row || !["code","markdown","raw"].includes(row.cell_type)) throw Error("badCell:" + (index + 1));
    const v = row.source;
    if (!(typeof v === "string" || (Array.isArray(v) && v.every(s => typeof s === "string"))))
      throw Error("badSource:" + (index + 1));
    const text = (Array.isArray(v) ? v.join("") : v).replace(/\r\n?/g,"\n");
    chars += text.length;
    if (chars > limits.source) throw Error("bigBook");
    const id = typeof row.id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(row.id) ? row.id : null;
    if(payloads)payloads.push(Object.hasOwn(row,"outputs") ? row.outputs : []);
    return {index, type: row.cell_type, id, text};
  });
  if(inventory){
    inventory.outputs = data.cells.filter(c=>Array.isArray(c.outputs) && c.outputs.length).length;
    inventory.attachments = data.cells.filter(c=>c.attachments && typeof c.attachments==="object" &&
      !Array.isArray(c.attachments) && Object.keys(c.attachments).length).length;
    inventory.widgets = Boolean(data.metadata && Object.hasOwn(data.metadata,"widgets"));
  }
  return cells;
}

function readNotebook(raw,name) {
  const inventory={};
  return {name,cells:parseNotebook(raw,inventory),inventory};
}
function needsReview(row) {
  return row.status!=="same" || uncertain(row);
}
function uncertain(row) {
  return row.via==="guess" || row.via==="repeat";
}
function includes(row,filter,marked) {
  if(filter==="pending") return needsReview(row) && !marked.has(row);
  if(filter==="ambiguous") return uncertain(row);
  return filter==="all" || (filter==="changes" ? row.status!=="same" : row.status===filter);
}
// The query is literal. It never enters a report or becomes executable markup.
function literalSearch(query) {
  const q=query.trim();
  if(!q)return null;
  return new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"iu");
}
function matchesSource(row,pattern) {
  return !pattern || Boolean((row.a && pattern.test(row.a.text)) || (row.b && pattern.test(row.b.text)));
}
function reviewChecklist(rows,marked) {
  const list=rows.filter(needsReview);
  const done=list.filter(p=>marked.has(p)).length;
  const out=["# Notebook review checklist","",
    done+" / "+list.length+" reviewed. Includes changes, positional guesses and repeated matches.",
    "The list covers both notebooks. Cell positions start at 1.",""];
  for(const p of list){
    const a=p.a?"A"+(p.a.index+1):"—", b=p.b?"B"+(p.b.index+1):"—";
    const type=p.a&&p.b&&p.a.type!==p.b.type ? p.a.type+" → "+p.b.type : (p.b||p.a).type;
    const move=p.moved&&p.edited?" + moved":"";
    out.push("- ["+(marked.has(p)?"x":" ")+"] "+a+" → "+b+" · "+type+" · "+p.status+move+" · "+p.via);
  }
  return out.join("\n")+"\n";
}

function groups(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const k = key(row);
    if (k === null) continue;
    if (!result.has(k)) result.set(k, []);
    result.get(k).push(row);
  }
  return result;
}

// A longest increasing subsequence keeps insertions from looking like moves.
function inOrder(pairs) {
  const tails = [], prev = new Map(), keep = new Set();
  for (const p of pairs) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (tails[mid].a.index < p.a.index) lo = mid + 1;
      else hi = mid;
    }
    if (lo) prev.set(p, tails[lo - 1]);
    tails[lo] = p;
  }
  for (let p = tails[tails.length - 1]; p; p = prev.get(p)) keep.add(p);
  return keep;
}

function compare(A, B, guess = true) {
  const byA = new Map(), byB = new Map();
  function link(a, b, via) {
    const p = {a, b, via, moved: false};
    byA.set(a.index, p);
    byB.set(b.index, p);
  }
  const idsA = groups(A, c => c.id), idsB = groups(B, c => c.id);
  for (const [id, left] of idsA) {
    const right = idsB.get(id);
    if (left.length === 1 && right?.length === 1) link(left[0], right[0], "id");
  }
  const fingerprint = c => c.type + "\0" + c.text;
  const left = groups(A.filter(c => !byA.has(c.index)), fingerprint);
  const right = groups(B.filter(c => !byB.has(c.index)), fingerprint);
  for (const [key, x] of left) {
    const y = right.get(key);
    if (!y) continue;
    const repeat = x.length > 1 || y.length > 1;
    for (let k = 0; k < Math.min(x.length, y.length); k++) link(x[k], y[k], repeat ? "repeat" : "source");
  }
  const pairs = [...byB.values()].sort((x,y) => x.b.index - y.b.index);
  const anchors = inOrder(pairs);
  for (const p of pairs) p.moved = !anchors.has(p);

  // Only guess inside stable gaps. Never turn an unbalanced gap into a chain of edits.
  if (guess) {
    let i = 0, j = 0;
    for (const stop of [...pairs.filter(p => anchors.has(p)), {a:{index:A.length}, b:{index:B.length}}]) {
      const aa = A.slice(i, stop.a.index).filter(c => !byA.has(c.index));
      const bb = B.slice(j, stop.b.index).filter(c => !byB.has(c.index));
      if (aa.length === bb.length && aa.every((c,k) => c.type === bb[k].type))
        aa.forEach((a,k) => link(a, bb[k], "guess"));
      i = stop.a.index + 1;
      j = stop.b.index + 1;
    }
  }
  const changes = B.map(b => byB.get(b.index) || {a:null,b,via:"none",moved:false});
  for (const a of A) if (!byA.has(a.index)) changes.push({a,b:null,via:"none",moved:false});
  for (const p of changes) {
    const {a,b} = p;
    p.edited = Boolean(a && b && (a.text !== b.text || a.type !== b.type));
    p.status = !a ? "added" : !b ? "removed" : p.edited ? "edited" : p.moved ? "moved" : "same";
  }
  return changes;
}

function summary(rows) {
  return {
    format: "ipynb-diff-desk/1",
    scope: "Cell source and type only. CRLF and CR normalized to LF. Positions are 1-based.",
    cells: rows.map(({a,b,via,status,moved,edited}) => ({
      before:a ? a.index + 1 : null, after:b ? b.index + 1 : null,
      beforeType:a?.type ?? null, afterType:b?.type ?? null, status, moved, edited, via
    }))
  };
}

function lines(text) { return text === null || text === "" ? [] : text.split("\n"); }

// Strip common ends before filling the LCS table. The fallback is exact, but not minimal.
function lineDiff(before, after) {
  const a = lines(before), b = lines(after), ops = [];
  let i = 0, j = 0, n = a.length, m = b.length;
  function emit(kind) {
    const l = kind !== "+" ? ++i : null, r = kind !== "-" ? ++j : null;
    ops.push({kind,l,r,s:l ? a[l-1] : b[r-1]});
  }
  while (i < n && j < m && a[i] === b[j]) emit("=");
  while (n > i && m > j && a[n - 1] === b[m - 1]) { n--; m--; }
  const h = n - i, w = m - j, stride = w + 1;
  const coarse = h * w > 300000;
  if (!coarse && h && w) {
    const table = new Uint16Array((h+1) * stride);
    for (let y = h - 1; y >= 0; --y) {
      for (let x = w - 1; x >= 0; --x) {
        const k = y * stride + x;
        table[k] = a[i+y] === b[j+x] ? 1 + table[k+stride+1] : Math.max(table[k+stride],table[k+1]);
      }
    }
    let y = 0, x = 0;
    while (i < n && j < m) {
      const k = y * stride + x;
      if (a[i] === b[j]) { emit("="); y++; x++; }
      else if (table[k+stride] >= table[k+1]) { emit("-"); y++; }
      else { emit("+"); x++; }
    }
  }
  while (i < n) emit("-");
  while (j < m) emit("+");
  while (i < a.length) emit("=");
  return {ops,coarse};
}

function sideBySide(ops) {
  const result = [], left = [], right = [];
  const flush = () => {
    for (let i = 0; i < Math.max(left.length,right.length); i++) result.push([left[i],right[i]]);
    left.length = 0; right.length = 0;
  };
  for (const op of ops) {
    if (op.kind === "=") { flush(); result.push([op,op]); }
    else (op.kind === "-" ? left : right).push(op);
  }
  flush();
  return result;
}

// Only fixed categories enter the saved-output report. Keep comparison data private to the cell.
const outputMemory = new WeakMap();
const absent = Object.freeze({state:"empty",blocks:0,kinds:[]});
const unresolved = Object.freeze({state:"unknown",blocks:null,kinds:[]});
const record = v => v !== null && typeof v === "object" && !Array.isArray(v);
function requirePart(condition) { if(!condition)throw Error("unsupportedOutput"); }
function multiLine(v){
  if(typeof v==="string")return v;
  requirePart(Array.isArray(v)&&v.every(s=>typeof s==="string"));
  return v.join("");
}
// Preserve JSON types and array order. Sorted key/value pairs avoid inherited and special keys.
function stableJson(v,budget,depth=0){
  requirePart(depth<50&&--budget.nodes>=0);
  if(Array.isArray(v)){
    requirePart(v.length<=budget.nodes);
    return ["array",v.map(x=>stableJson(x,budget,depth+1))];
  }
  if(record(v)){
    const keys=Object.keys(v);
    requirePart(keys.length<=budget.nodes);
    return ["object",keys.sort().map(k=>[k,stableJson(v[k],budget,depth+1)])];
  }
  if(typeof v==="number")requirePart(Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER);
  return v;
}
function normalizedOutput(outputs){
  requirePart(Array.isArray(outputs)&&outputs.length<=10000);
  const blocks=[],kinds=new Set(),budget={nodes:100000};
  for(const item of outputs){
    requirePart(record(item));
    const type=item.output_type;
    if(type==="stream"){
      requirePart(item.name==="stdout"||item.name==="stderr");
      const text=multiLine(item.text),previous=blocks.at(-1);
      // Frontends may split one write across several stream objects.
      if(previous?.[0]==="stream"&&previous[1]===item.name)previous[2].push(text);
      else blocks.push([type,item.name,[text]]);
      kinds.add(item.name);
    }else if(type==="error"){
      requirePart(typeof item.ename==="string"&&typeof item.evalue==="string"&&Array.isArray(item.traceback)&&
        item.traceback.every(line=>typeof line==="string"));
      blocks.push([type,item.ename,item.evalue,item.traceback]);
      kinds.add("error");
    }else if(type==="display_data"||type==="execute_result"){
      requirePart(record(item.data));
      const keys=Object.keys(item.data);
      requirePart(keys.length>0&&keys.length<=128);
      const bundle=keys.sort().map(mime=>{
        const value=item.data[mime];
        requirePart(mime.length<=256&&mime.includes("/"));
        if(mime==="application/json"||mime.endsWith("+json")){
          kinds.add("json");
          return [mime,stableJson(value,budget)];
        }
        const data=multiLine(value);
        if(mime.startsWith("image/"))kinds.add("image");
        else if(mime==="text/plain")kinds.add("text");
        else if(["text/html","text/markdown","text/latex"].includes(mime))kinds.add("rich");
        else kinds.add("other");
        return [mime,data];
      });
      // Output metadata and execute_result.execution_count do not belong to the displayed data.
      blocks.push([type,bundle]);
    }else throw Error("unsupportedOutput");
  }
  for(const block of blocks)if(block[0]==="stream")block[2]=block[2].join("");
  return {blocks,kinds:[...kinds].sort()};
}
async function outputKey(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value));
  const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
  return new Uint8Array(digest);
}
async function attachOutput(cell,outputs,key){
  if(Array.isArray(outputs)&&outputs.length===0)return;
  try{
    requirePart(cell.type==="code");
    const {blocks,kinds}=normalizedOutput(outputs);
    const value=await key(blocks);
    requirePart(value instanceof Uint8Array&&value.length===32);
    outputMemory.set(cell,{state:"saved",blocks:blocks.length,kinds,value});
  }catch{
    // An unsupported shape or unavailable digest is never silently treated as an empty/equal result.
    outputMemory.set(cell,unresolved);
  }
}
async function readForReview(raw,name,key=outputKey,cancel=()=>false){
  const inventory={},payloads=[],cells=parseNotebook(raw,inventory,payloads);
  for(let i=0;i<cells.length;i+=8){
    if(cancel())throw Error("cancelled");
    await Promise.all(cells.slice(i,i+8).map((cell,j)=>attachOutput(cell,payloads[i+j],key)));
    payloads.fill(null,i,i+8);
  }
  return {name,cells,inventory};
}
function outputView(item){
  return {state:item.state,blocks:item.blocks,kinds:[...item.kinds]};
}
function outputLedger(pairs){
  const rows=[],counts={total:0,changed:0,sameSource:0,newError:0,retained:0,cleared:0,unknown:0};
  for(const pair of pairs){
    const {a,b,edited,status,via,moved}=pair;
    const old=outputMemory.get(a)||absent,now=outputMemory.get(b)||absent;
    if(old===absent&&now===absent)continue;
    let change;
    if(old===unresolved||now===unresolved)change="unknown";
    else if(old===absent)change="appeared";
    else if(now===absent)change="cleared";
    else change=old.value.every((byte,i)=>byte===now.value[i])?"same":"different";
    const changed=["appeared","cleared","different"].includes(change);
    const sameSource=Boolean(a&&b&&!edited&&changed);
    const retained=Boolean(edited&&change==="same");
    const newError=change!=="unknown"&&!old.kinds.includes("error")&&now.kinds.includes("error");
    const row={before:a?a.index+1:null,after:b?b.index+1:null,via,source:status,moved,
      change,sameSource,newError,retained,old:outputView(old),now:outputView(now)};
    rows.push(row);
    counts.total++;
    for(const [key,val] of Object.entries({changed,sameSource,newError,retained,cleared:change==="cleared",unknown:change==="unknown"}))
      if(val)counts[key]++;
  }
  return {format:"ipynb-diff-desk/outputs-1",counts,rows};
}
function outputMarkdown(report){
  const {counts:c,rows}=report;
  const lines=["# Saved output review","",
    "Cells in review · "+c.total+"  ", "Changed results · "+c.changed+"  ",
    "Changes with identical source · "+c.sameSource+"  ", "Newly visible errors · "+c.newError+"  ",
    "Edits retaining the same result · "+c.retained+"  ", "Unable to compare · "+c.unknown,"",
    "These flags overlap. A retained result can be valid. Cleared output does not prove a fix. Check guessed and repeated matches.","",
    "| Cell | Match | Source | Before | After | Saved output |","| --- | --- | --- | --- | --- | --- |"];
  const kinds=item=>item.state==="saved"?item.kinds.join(", "):item.state;
  for(const r of rows){
    const ref=(r.before?"A"+r.before:"–")+" → "+(r.after?"B"+r.after:"–");
    const flags=[r.change,r.newError?"new error":"",r.sameSource?"same source":"",r.retained?"check rerun":""].filter(Boolean);
    lines.push("| "+[ref,r.via,r.source+(r.moved&&r.source!=="moved"?" + moved":""),kinds(r.old),kinds(r.now),flags.join(" · ")].join(" | ")+" |");
  }
  return lines.join("\n")+"\n";
}
if(typeof module==="object"&&module.exports)module.exports={limits,parseNotebook,readForReview,compare,summary,outputLedger,outputMarkdown};
