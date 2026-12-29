"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync,writeFileSync,mkdtempSync,rmSync,truncateSync}=require("node:fs");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {spawnSync}=require("node:child_process");
const {prepare,verify,decode,limits,CleanError}=require("./lib/clean.cjs");

const example=name=>readFileSync(join(__dirname,"examples",name+".ipynb"),"utf8");
const [staged,clean,wrong]=["staged","clean","wrong-clean"].map(example);
const draft=prepare(staged);
const rejects=(raw,code="invalid")=>assert.throws(()=>prepare(raw),
  e=>e instanceof CleanError&&e.code===code);
function checkLedger(result,raw){
  const s=result.summary;
  assert.equal(s.beforeBytes,Buffer.byteLength(raw));
  assert.equal(s.afterBytes,Buffer.byteLength(result.text));
  const removed=s.beforeBytes-s.afterBytes;
  assert.equal(Object.values(s.parts).reduce((a,b)=>a+b),removed);
  assert.equal(s.rows.reduce((total,row)=>total+row.savedBytes,s.parts.widgets),removed);
  assert.equal(s.rows.reduce((total,row)=>total+row.outputs,0),s.outputBlocks);
  assert.equal(prepare(result.text).text,result.text);
  assert.equal(prepare(result.text).summary.changed,false);
  assert.equal(verify(result,result.text).kind,"exact");
}

test("the two candidates have identical sizes, only the staged copy is correct",()=>{
  assert.equal(Buffer.byteLength(clean),Buffer.byteLength(wrong));
  assert.equal(draft.text,clean);
  assert.deepEqual(verify(draft,wrong),{
    kind:"different",bytes:1369,sourceCells:[2],typeCells:[],idCells:[],dirtyCells:0,widgetState:false
  });
  assert.deepEqual(draft.summary.parts,{outputs:279,counts:-9,timing:399,widgets:139,missing:0});
  assert.equal(draft.summary.attachments,1);
  assert.equal(draft.summary.widgetState,true);
  assert.deepEqual(draft.summary.rows.map(x=>[x.cell,x.savedBytes]),[[2,130],[3,242],[4,297]]);
  assert.deepEqual([draft.summary.beforeBytes,draft.summary.afterBytes],[2177,1369]);
  checkLedger(draft,staged);
});

test("tokens outside edits survive BOM, Unicode, CRLF, escaped names and huge numbers",()=>{
  const raw="\ufeff"+String.raw`{
  "nbformat":4, "c\u0065lls":[
    {"cell_type":"code","source":["🌙\\\n", "X: {\"outputs\":null}"],
      "metadata":{"tags":["实验"],"\u0065xecution":{},"extra":{"execution":77}},
      "outpu\u0074s":[{"text":"}\n  \\[⭐]"}], "execution_count":0}
  ],"metadata":{"scale":1.23000000e+005,"value":0.1234567890123456789,"n":9007199254740993,"wid\u0067ets":null}
}
`.replaceAll("\n","\r\n");
  const exact=raw.replace(String.raw`,"\u0065xecution":{}`,"")
    .replace(String.raw`[{"text":"}\n  \\[⭐]"}]`,"[]")
    .replace('"execution_count":0','"execution_count":null')
    .replace(String.raw`,"wid\u0067ets":null`,"");
  assert.equal(decode(Buffer.from(raw)),raw);
  assert.equal(prepare(raw).text,exact);
  checkLedger(prepare(raw),raw);
  assert.equal(verify(prepare(raw),exact.slice(1).replaceAll("\r\n","\n")).kind,"whitespace");
});

test("preserve clean empty arrays, author metadata, attachments and lookalike keys",()=>{
  const raw='{"nbformat":4,"cells":[{"cell_type":"code","source":"","metadata":{"__proto__":{"execution":true}},"outputs":[  ],"execution_count":null},'+
    '{"cell_type":"markdown","source":[],"metadata":{"execution":null},"attachments":{"a":{"text/plain":"sample"}}},'+
    '{"cell_type":"raw","source":"abc","outputs":[1]}],"metadata":{"other":{"widgets":42}}}  \n';
  const result=prepare(raw);
  assert.equal(result.text,raw);
  assert.equal(result.summary.attachments,1);
  assert.equal(result.summary.changed,false);
  assert.equal(result.summary.outputBlocks,0);
  assert.equal({}.execution,undefined);
  checkLedger(result,raw);
});

test("missing fields follow local indentation and count as added bytes",()=>{
  const raw='{"nbformat":4,"cells":[{\n\t"cell_type" : "code",\n\t"source" : []\n}]}';
  const result=prepare(raw);
  assert.equal(result.text,raw.replace('[]','[],\n\t"outputs" : [],\n\t"execution_count" : null'));
  assert.ok(result.summary.parts.missing<0);
  assert.equal(result.summary.changedCells,1);
  assert.deepEqual(result.summary.rows[0].changes,["missing"]);
  checkLedger(result,raw);
});

test("remove first, last, middle or only field from both metadata scopes",()=>{
  for(const keys of [["T"],["T","a"],["a","T"],["a","T","b"]]){
    const fields=key=>Object.fromEntries(keys.map(name=>[name==="T"?key:name,"值"]));
    for(const gap of ["",1,4,"\t"]){
      const obj={nbformat:4,cells:[{cell_type:"code",source:"x()",outputs:[],execution_count:null,
        metadata:fields("execution")}],metadata:fields("widgets")};
      const raw=JSON.stringify(obj,null,gap);
      delete obj.cells[0].metadata.execution;
      delete obj.metadata.widgets;
      const result=prepare(raw);
      assert.equal(result.text,JSON.stringify(obj,null,gap));
      checkLedger(result,raw);
    }
  }
});

test("one more saved run, and widgets alone, both still need cleaning",()=>{
  assert.deepEqual(verify(draft,staged),{
    kind:"remaining",bytes:2177,sourceCells:[],typeCells:[],idCells:[],dirtyCells:3,widgetState:true
  });
  const only='{"cells":[],"nbformat":4,"metadata":{"widgets":{}}}';
  const result=prepare(only);
  assert.equal(result.summary.changedCells,0);
  assert.equal(result.summary.changed,true);
  assert.equal(verify(result,only).kind,"remaining");
  checkLedger(result,only);
});

test("never excuse differences in numeric tokens, ordering, escaping or string whitespace",()=>{
  for(const other of [
    clean.replace("0.1234567890123456789","0.1234567890123456788"),
    clean.replace('"nbformat": 4','"nbformat": 4.00'),
    clean.replace('"intro"','"intr\\u006f"'),
    clean.replace('"nbformat": 4,\n "nbformat_minor": 5','"nbformat_minor": 5,\n "nbformat": 4'),
    clean.replace('gain = 2','gain  = 2')
  ])assert.equal(verify(draft,other).kind,"different");
  assert.deepEqual(verify(draft,clean.replace("gain = 2","gain  = 2")).sourceCells,[2]);
  const spaced="\ufeff   \n"+clean.replaceAll("\n","\r\n   \t");
  assert.equal(verify(draft,spaced).kind,"whitespace");
});

test("position checks distinguish text, cell type, ID and inserted or missing cells",()=>{
  const copy=JSON.parse(clean);
  copy.cells[0].cell_type="raw";
  copy.cells[1].id="next";
  copy.cells[2].source=copy.cells[2].source.join("");
  copy.cells.pop();
  const result=verify(draft,JSON.stringify(copy));
  assert.equal(result.kind,"different");
  assert.deepEqual(result.sourceCells,[4]);
  assert.deepEqual(result.idCells,[2,4]);
  assert.deepEqual(result.typeCells,[1,4]);
  const source=verify(draft,clean.replace("gain = 2\\n","gain = 2\\r\\n"));
  assert.deepEqual(source.sourceCells,[2]);
});

test("duplicate keys at any depth fail before discarding a byte",()=>{
  for(const raw of [
    '{"nbformat":4,"cells":[],"c\\u0065lls":[]}',
    '{"nbformat":4,"cells":[],"metadata":{"__proto__":{},"__proto__":true}}',
    '{"nbformat":4,"cells":[{"cell_type":"code","source":"","outputs":[{"data":{"🌙":1,"\\ud83c\\udf19":2}}]}]}',
    staged.replace('"execution_count": 1','"execution_count": 2,"execution_count": 1')
  ])rejects(raw,"duplicate");
});

test("require exact nbformat 4, valid cell shapes, UTF-8 and finite numeric values",()=>{
  for(const token of ["4","4.0","4e+00","0.0400e2","400.0E-2"]){
    const raw='{"nbformat":'+token+',"cells":[]}';
    assert.equal(prepare(raw).text,raw);
  }
  for(const token of ["4.0000000000000001","3.99999999999999999","41e-1","3","null",'"4"'])
    rejects('{"nbformat":'+token+',"cells":[]}');
  for(const invalid of ["","\ufeff\ufeff"+staged,"null","[]",'"{bad}"',undefined,
    '{"nbformat":4,"cells":[],"metadata":[]}',clean.replace('"markdown"','"future"'),
    clean.replace('"outputs": []','"outputs": 1'),clean.replace('"metadata": {}','"metadata": "bad"'),
    '{"nbformat":4,"cells":[{"cell_type":"code","source":[3]}]}'])rejects(invalid);
  rejects('{"nbformat":4,"cells":[],"n":1e999}',"number");
  assert.throws(()=>decode(Buffer.from([0xf0,0x28,0x8c,0xbc])),/invalid/);
});

test("size, cell count, source, depth and both input and output value limits",()=>{
  assert.throws(()=>decode(Buffer.alloc(limits.bytes+1)),/limit/);
  rejects("好".repeat(limits.bytes/3+1),"limit");
  rejects(JSON.stringify({nbformat:4,cells:Array(limits.cells+1).fill({cell_type:"raw",source:"x"})}),"limit");
  rejects(JSON.stringify({nbformat:4,cells:[{cell_type:"raw",source:"x".repeat(limits.source+1)}]}),"limit");
  const deep="[".repeat(limits.depth)+"0"+"]".repeat(limits.depth);
  rejects('{"nbformat":4,"cells":[],"x":'+deep+'}',"limit");
  const fill=count=>"["+"0,".repeat(count-1)+"0]";
  rejects('{"nbformat":4,"cells":[],"x":'+fill(limits.values)+'}',"limit");
  // 7 fixed nodes plus the array contents, before adding outputs and execution_count.
  rejects('{"nbformat":4,"cells":[{"cell_type":"code","source":""}],"x":'+fill(limits.values-7)+'}',"limit");
});

function run(args,cwd=__dirname){
  return spawnSync(process.execPath,[join(__dirname,"verify-clean.cjs"),...args],
    {cwd,encoding:"utf8",timeout:15000});
}
test("CLI reports match the engine and keep pass, review and input failure distinct",()=>{
  const a="examples/staged.ipynb";
  for(const [file,expected,copy] of [["clean",0,clean],["wrong-clean",1,wrong],["staged",1,staged]]){
    const child=run([a,"examples/"+file+".ipynb"]);
    assert.equal(child.status,expected,child.stderr);
    assert.equal(child.stderr,"");
    assert.deepEqual(JSON.parse(child.stdout),{...draft.summary,verification:verify(draft,copy)});
  }
  assert.equal(run(["--help"]).status,0);
  for(const args of [[],[a],[a,a,a],["--unknown",a,a],["--allow-whitespace","--allow-whitespace",a,a]]){
    const child=run(args);
    assert.equal(child.status,2);
    assert.equal(child.stdout,"");
  }
});
test("CLI handles dash-prefixed files, confidential data, missing and oversize inputs",t=>{
  const cwd=mkdtempSync(join(tmpdir(),"check-clean-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const a="-PRIVATE-a.ipynb",b="PRIVATE-b.ipynb";
  const label=x=>x.replaceAll("gain","PRIVATE_CODE").replace("step-3","PRIVATE_ID")
    .replace("calibration","PRIVATE_META").replace("8.0","PRIVATE_OUTPUT");
  const path=join(cwd,b);
  writeFileSync(join(cwd,a),label(staged));
  writeFileSync(path,"\ufeff \t"+label(clean));
  for(const [args,code] of [[[],1],[["--allow-whitespace"],0]]){
    const child=run([...args,"--",a,b],cwd);
    assert.equal(child.status,code,child.stderr);
    assert.equal(JSON.parse(child.stdout).verification.kind,"whitespace");
    assert.doesNotMatch(child.stdout+child.stderr,/PRIVATE/);
  }
  const invalid=name=>{
    const child=run(["--",a,name],cwd);
    assert.equal(child.status,2);
    assert.equal(child.stdout,"");
    assert.match(child.stderr,/candidate/);
    assert.doesNotMatch(child.stderr,/PRIVATE/);
  };
  invalid("PRIVATE-missing.ipynb");
  invalid(".");
  writeFileSync(path,Buffer.from([0x80]));
  invalid(b);
  writeFileSync(path,'{"PRIVATE":');
  invalid(b);
  truncateSync(path,limits.bytes+1);
  invalid(b);
  assert.equal(readFileSync(join(cwd,a),"utf8"),label(staged));
});
