"use strict";
// Run against the shipped file with Node 18+ and no network or dependencies.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const vm = require("node:vm");
const page = readFileSync(join(__dirname, "index.html"), "utf8");
const engine = page.split('<script id="engine">')[1].split("</script>")[0];
const ui = page.split("<script>")[1].split("</script>")[0];
new vm.Script(ui);
const {parseNotebook: parse, compare, summary, lineDiff, sideBySide, markdown, readNotebook, needsReview, includes, literalSearch, matchesSource, reviewChecklist} = vm.runInNewContext(
  engine + "\n" + ui.slice(ui.indexOf("function markdown("),ui.indexOf('$("example").onclick')) +
  "\n({parseNotebook,compare,summary,lineDiff,sideBySide,markdown,readNotebook,needsReview,includes,literalSearch,matchesSource,reviewChecklist})"
);
const plain = a => JSON.parse(JSON.stringify(a));
const cell = (id, source, cell_type = "code") => ({id, cell_type, source});
const book = cells => JSON.stringify({nbformat:4, nbformat_minor:5, metadata:{},cells});
const diff = (left,right,guess=true) => compare(parse(book(left)),parse(book(right)),guess);
const flags = changes => Array.from(changes,p => p.status);

test("string lists, BOM, Unicode and line endings are normalized without removing spaces",()=>{
  const a = parse("\uFEFF"+book([cell("x",["甲","乙\r\n","  x "])]));
  assert.equal(a[0].text,"甲乙\n  x ");
  assert.deepEqual(flags(diff([cell("a","x ")],[cell("a","x")])),["edited"]);
});

test("execution counts, outputs and metadata never reach the report",()=>{
  const a = {...cell("abc","x=1"),execution_count:1,outputs:[{data:"secret"}]};
  const b = {...a, execution_count:20,outputs:[],metadata:{label:"secret"}};
  const rows = diff([a],[b]);
  assert.deepEqual(flags(rows),["same"]);
  for (const report of [JSON.stringify(summary(rows)),markdown(rows)])
    for (const needle of ["x=1","abc","secret"]) assert.ok(!report.includes(needle));
});

test("id pairing distinguishes a type change from unchanged text",()=>{
  const [p] = diff([cell("same-id","hello")],[cell("same-id","hello","markdown")]);
  assert.equal(p.status,"edited");
  assert.equal(p.via,"id");
});

test("prepending does not move every cell",()=>{
  const cells = [cell("a","A"),cell("b","B")];
  assert.deepEqual(flags(diff(cells,[cell("c","C"),...cells])),["added","same","same"]);
});
test("edited cells can also move",()=>{
  const a = [cell("a","1"),cell("b","2"),cell("c","3")];
  const rows = diff(a,[a[1],a[2],cell("a","updated")]);
  assert.equal(rows[2].moved,true);
  assert.equal(rows[2].edited,true);
  assert.match(markdown(rows),/edited \+ moved/);
});
test("missing and repeated IDs fall back to source, including duplicates",()=>{
  const a = [cell("dupe","item"),cell("dupe","item"),cell(null,"other")];
  const b = [cell("new","item"),cell(null,"other")];
  const r = diff(a,b,false);
  assert.deepEqual(flags(r),["same","same","removed"]);
  assert.equal(r[0].via,"repeat");
  assert.equal(r[1].via,"source");
  assert.equal(r[2].a.index,1);
});
test("uncertain pairing is reversible and only applies in balanced gaps",()=>{
  const a = [cell(null,"old")], b = [cell(null,"new")];
  assert.equal(diff(a,b)[0].via,"guess");
  assert.deepEqual(flags(diff(a,b,false)),["added","removed"]);
  assert.deepEqual(flags(diff(a,[...b,cell(null,"2")])),["added","added","removed"]);
  assert.deepEqual(flags(diff(a,[cell(null,"new","raw")])),["added","removed"]);
});
test("malformed or excessive input is rejected with a specific reason",()=>{
  assert.throws(()=>parse("{"),/badJSON/);
  assert.throws(()=>parse('{"nbformat":3,"cells":[]}'),/badBook/);
  assert.throws(()=>parse(book([null])),/badCell:1/);
  assert.throws(()=>parse(book([cell("a",["ok",3])])),/badSource:1/);
  assert.throws(()=>parse(book(Array(2501).fill(cell("a","x")))),/bigBook/);
  assert.deepEqual(flags(diff([],[])),[]);
});
test("cell source stays inert in the UI, even when it contains markup",()=>{
  const value = '<img src=x>\n~~~\n| private |';
  const rows=diff([],[cell("hello",value)]);
  assert.equal(rows[0].b.text,value);
  assert.doesNotMatch(markdown(rows),/private|img|~~~/);
  assert.doesNotMatch(ui,/innerHTML\s*=|insertAdjacentHTML|document\.write\(|\beval\(/);
  assert.match(page,/connect-src 'none'/);
});

function checkLines(a,b) {
  const {ops,coarse} = lineDiff(a,b);
  const str = (ops,skip) => ops.filter(o=>o && o.kind!==skip).map(o=>o.s).join("\n");
  assert.equal(str(ops,"+"),a);
  assert.equal(str(ops,"-"),b);
  const pairs=sideBySide(ops);
  assert.equal(str(pairs.map(p=>p[0]),"+"),a);
  assert.equal(str(pairs.map(p=>p[1]),"-"),b);
  return coarse;
}
test("both diff views reconstruct blank, trailing and repeated lines",()=>{
  for (const x of ["","\n","a","a\nb\na","\n\n尾\n"])
    for(const y of ["b","a\n","x\nb\nx","",x]) checkLines(x,y);
});
test("large edits use the bounded fallback, with no lost lines",()=>{
  assert.equal(checkLines("a\n".repeat(600),"b\n".repeat(600)),true);
});
test("seeded review invariants across insertions, duplicates and reorderings",()=>{
  let seed = 487;
  const rand = n => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) % n);
  for (let k=0; k<300; k++) {
    const make = () => Array.from({length:rand(20)},()=>cell(rand(3)?String(rand(12)):null,String(rand(8))));
    const a = make(), b = make();
    const rows = plain(summary(diff(a,b,Boolean(k%2)))).cells;
    for (const [side,cells] of [["before",a],["after",b]]) {
      const got=rows.map(c=>c[side]).filter(Boolean).sort((x,y)=>x-y);
      assert.deepEqual(got,cells.map((_,i)=>i+1));
    }
    checkLines(a.map(x=>x.source).join("\n"), b.map(x=>x.source).join("\n"));
  }
});

test("search covers either version, treats metacharacters literally and preserves case",()=>{
  const [row]=diff([cell("a","原始 f(X) [.*]")],[cell("a","下一版 🐈 $1")]);
  assert.ok(matchesSource(row,literalSearch("  F(x) ")));
  assert.ok(matchesSource(row,literalSearch("[.*]")));
  assert.ok(matchesSource(row,literalSearch("🐈 $1")));
  assert.ok(matchesSource(row,literalSearch("")));
  assert.equal(matchesSource(row,literalSearch("^原始")),false);
  assert.equal(matchesSource(row,literalSearch("f(.)")),false);
  for(const s of ["[","]","\\","?","*","+","^","$","(",")","|","}",".","{"]){
    const re=literalSearch(s);
    assert.ok(re.test(s));assert.ok(!re.test("Z"));
  }
  assert.equal(row.a.text,"原始 f(X) [.*]");
});
test("only the checklist reflects progress and matching uncertainty",()=>{
  const a=[cell(null,"same"),cell(null,"same"),cell(null,"SECRET_BEFORE"),cell("keep","untouched")];
  const b=[cell(null,"same"),cell(null,"same"),cell(null,"SECRET_AFTER"),cell("keep","untouched")];
  const rows=diff(a,b), reviewed=new Set([rows[0],rows[2]]);
  assert.equal(rows.filter(needsReview).length,3);
  assert.equal(rows.filter(p=>includes(p,"ambiguous",reviewed)).length,3);
  assert.equal(rows.filter(p=>includes(p,"pending",reviewed)).length,1);
  assert.deepEqual(flags(rows.filter(p=>includes(p,"changes",reviewed))),["edited"]);
  const out=reviewChecklist(rows,reviewed);
  assert.match(out,/2 \/ 3 reviewed/);
  assert.match(out,/- \[x\] A3 → B3 · code · edited · guess/);
  assert.match(out,/- \[ \] A2 → B2 · code · same · repeat/);
  assert.doesNotMatch(out,/SECRET|untouched|A4|keep/);
  assert.doesNotMatch(markdown(rows),/\[x\]/);
  assert.doesNotMatch(JSON.stringify(summary(rows)),/reviewed|SECRET/);
  assert.match(reviewChecklist(diff(a,b),reviewed),/0 \/ 3 reviewed/);
});
test("sharing hint counts cells and widget metadata without retaining original payloads",()=>{
  const raw={nbformat:4,metadata:{widgets:{id:"SECRET_ID"}},cells:[
    {...cell("shown","x"),outputs:[{text:"PRIVATE_VALUE"},{text:"SECOND"}]},
    {...cell("note","ok","markdown"),attachments:{"PRIVATE_NAME":{"image/png":"PAYLOAD"}}},
    {...cell("empty","blank"),outputs:[],attachments:{}}
  ]};
  const data=readNotebook(JSON.stringify(raw),"before.ipynb");
  assert.deepEqual(plain(data.inventory),{outputs:1,attachments:1,widgets:true});
  assert.doesNotMatch(JSON.stringify(data),/SECRET|PRIVATE|SECOND|PAYLOAD/);
  const same=readNotebook(book(raw.cells.map(({source,id,cell_type})=>cell(id,source,cell_type))),"after.ipynb");
  assert.deepEqual(flags(compare(data.cells,same.cells)),["same","same","same"]);
  assert.deepEqual(plain(same.inventory),{outputs:0,attachments:0,widgets:false});
});
test("the checklist covers moved edits once and omits unambiguous unchanged cells",()=>{
  const a=[cell("a","private"),cell("b","private2"),cell("c","private3")];
  const rows=diff(a,[a[1],a[2],cell("a","revised","markdown")]);
  const out=reviewChecklist(rows,new Set());
  assert.match(out,/0 \/ 1 reviewed/);
  assert.match(out,/code → markdown · edited \+ moved/);
  assert.doesNotMatch(out,/revised|private/);
  assert.match(reviewChecklist([],new Set()),/0 \/ 0 reviewed/);
});
