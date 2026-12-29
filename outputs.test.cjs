"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const {spawnSync}=require("node:child_process");
const {createHash}=require("node:crypto");
const {readForReview,compare,summary,outputLedger,outputMarkdown}=require("./lib/engine.cjs");
const {blocked}=require("./outputs.cjs");
const key=v=>createHash("sha256").update(JSON.stringify(v)).digest();
const notebook=cells=>JSON.stringify({nbformat:4,nbformat_minor:5,metadata:{},cells});
const code=(outputs,source="x",id="one")=>({id,source,cell_type:"code",outputs});
const stream=(text,name="stdout")=>({output_type:"stream",name,text});
const rich=(data,metadata={})=>({output_type:"display_data",data,metadata});
const result=(data,execution_count)=>({output_type:"execute_result",data,metadata:{},execution_count});
const error=(ename="ValueError")=>({output_type:"error",ename,evalue:"PRIVATE_EXCEPTION",traceback:["PRIVATE_STACK"]});
const read=(cells,digest=key)=>readForReview(notebook(cells),"PRIVATE_FILENAME",digest);
async function review(a,b,guess=true){
  const [first,last]=await Promise.all([read(a),read(b)]);
  const pairs=compare(first.cells,last.cells,guess);
  return outputLedger(pairs);
}
const one=async(a,b,left="x",right="x")=>(await review([code(a,left)],[code(b,right)])).rows[0];
const compact=row=>[row.change,row.sameSource,row.newError,row.retained];
const examples=["examples/river.ipynb","examples/river-revised.ipynb"];
const cli=(...args)=>spawnSync(process.execPath,["outputs.cjs",...args],{cwd:__dirname,encoding:"utf8"});

test("the two example notebooks put source and saved results on independent axes",async()=>{
  const [a,b]=await Promise.all(examples.map(p=>readForReview(fs.readFileSync(path.join(__dirname,p),"utf8"),p,key)));
  const pairs=compare(a.cells,b.cells);
  const ledger=outputLedger(pairs);
  assert.deepEqual(ledger.counts,{total:4,changed:3,sameSource:2,newError:1,retained:1,cleared:1,unknown:0});
  assert.deepEqual(ledger.rows.map(r=>[r.before,r.after,r.source,r.change]),[
    [3,3,"edited","same"],[7,5,"same","appeared"],[5,6,"moved","different"],[4,null,"removed","cleared"]
  ]);
  assert.equal(summary(pairs).format,"ipynb-diff-desk/1");
  assert.doesNotMatch(JSON.stringify(summary(pairs)),/river|output|error|plot|chart/);
  assert.equal(outputLedger(compare(b.cells,a.cells)).counts.newError,0);
  assert.doesNotMatch(outputMarkdown(ledger),/AssertionError|series|daily|Mon|stdout.*day/);
});
test("normalization ignores stream splits and line-fragment boundaries without changing channels",async()=>{
  const split=[stream(["a","\r\n"]),stream("b"),stream("x","stderr")];
  const combined=[stream("a\r\nb"),stream("x","stderr")];
  const row=await one(split,combined);
  assert.equal(row.change,"same");
  assert.equal(row.old.blocks,2);
  assert.deepEqual(row.now.kinds,["stderr","stdout"]);
  assert.equal((await one(combined,[stream("a\nb"),stream("x","stderr")])).change,"different");
  assert.equal((await one(combined,[stream("a\r\nbx")])).change,"different");
  assert.equal((await one([stream("error","stderr")],[])).newError,false);
});
test("compare every MIME alternative, ignore execution numbers and metadata, and preserve JSON types",async()=>{
  const a=[result({"text/plain":["one\n","two"],"image/png":"AAAA"},1),rich({"application/json":{b:1,a:[2,"x"]}},{"height":23})];
  const b=[result({"image/png":["AA","AA"],"text/plain":"one\ntwo"},71),rich({"application/json":{a:[2,"x"],b:1}},{"height":42})];
  assert.deepEqual(compact(await one(a,b)),["same",false,false,false]);
  assert.deepEqual(compact(await one(a,b,"x","x+0")),["same",false,false,true]);
  b[0].data["image/png"]="AAAB";
  const row=await one(a,b);
  assert.deepEqual(row.old.kinds,["image","json","text"]);
  assert.deepEqual(compact(row),["different",true,false,false]);
  for(const value of [{b:"1",a:[2,"x"]},{b:1,a:["x",2]},[["a",[2,"x"]],["b",1]],{b:1}]){
    assert.equal((await one([a[1]],[rich({"application/json":value})])).change,"different");
  }
  assert.equal((await one([rich({"application/vnd.demo+json":["x","y"]})],[rich({"application/vnd.demo+json":"xy"})])).change,"different");
  const dangerous=JSON.parse('{"__proto__":{"inherited":true},"a":3}');
  assert.equal((await one([rich({"application/json":dangerous})],[rich({"application/json":{a:3}})])).change,"different");
  assert.equal({}.inherited,undefined);
});
test("added and deleted cells, errors, changed errors and empty notebooks have precise semantics",async()=>{
  assert.equal((await one([],[])),undefined);
  assert.equal((await review([],[])).counts.total,0);
  const added=(await review([],[code([error()])])).rows[0];
  assert.deepEqual(compact(added),["appeared",false,true,false]);
  assert.deepEqual(compact(await one([rich({"image/png":"AA=="})],[error()])),["different",true,true,false]);
  assert.deepEqual(compact(await one([error()],[error("IndexError")])),["different",true,false,false]);
  assert.deepEqual(compact(await one([error()],[])),["cleared",true,false,false]);
  const gone=(await review([code([error()])],[])).rows[0];
  assert.deepEqual(compact(gone),["cleared",false,false,false]);
  assert.equal(gone.after,null);
});
test("opaque payloads and identifiers never leak into results, reports or retained source records",async()=>{
  const mime=[rich({"text/html":"<script>PRIVATE_BODY</script>","application/PRIVATE_KIND":"PRIVATE_BYTES",
    "application/json":{"PRIVATE_KEY":"PRIVATE_VALUE"}},{title:"PRIVATE_METADATA"})];
  const a=await read([code(mime,"SAFE_QUERY","PRIVATE_ID")]);
  const b=await read([code([error()],"SAFE_QUERY","PRIVATE_ID")]);
  const pairs=compare(a.cells,b.cells),ledger=outputLedger(pairs);
  for(const s of [JSON.stringify(a),JSON.stringify(pairs)])assert.doesNotMatch(s,/PRIVATE_(?:KEY|KIND|BODY|VALUE|BYTES|STACK|EXCEPTION|METADATA)/);
  for(const s of [JSON.stringify(ledger),outputMarkdown(ledger)]){
    assert.doesNotMatch(s,/PRIVATE|SAFE_QUERY|<script>|ValueError|[0-9a-f]{64}|digest|fingerprint/);
  }
  assert.deepEqual(ledger.rows[0].old.kinds,["json","other","rich"]);
  ledger.rows[0].old.kinds.length=0;
  assert.equal(outputLedger(pairs).rows[0].old.kinds.length,3);
});
test("unknown or malformed results stay visible and fail all checks",async()=>{
  let deep=1;
  for(let i=0;i<60;i++)deep={n:deep};
  for(const bad of [null,"foo",{},[null],[{output_type:"custom"}],[stream(null)],[stream("x","not-a-channel")],
    [{output_type:"error",ename:3}],[rich([])],[rich({})],[rich({"text/html":17})],[rich({"application/json":deep})],
    [rich({"application/json":Number.MAX_SAFE_INTEGER+1})],[rich({"application/json":Array(100001).fill(0)})],
    Array(10001).fill(stream(""))]){
    const ledger=await review([code(bad)],[code([error()])]);
    assert.equal(ledger.counts.total,1);
    assert.deepEqual(compact(ledger.rows[0]),["unknown",false,false,false]);
    for(const mode of ["errors","changes","review"])assert.equal(blocked(ledger.counts,mode),true);
    assert.equal(blocked(ledger.counts,null),false);
  }
  const cells=[code([stream("secret")])];
  for(const fail of [()=>{throw Error("no digest");},()=>null]){
    const a=await read(cells,fail),b=await read(cells);
    assert.equal(outputLedger(compare(a.cells,b.cells)).counts.unknown,1);
  }
  await assert.rejects(readForReview(notebook(cells),"",key,()=>true),/cancelled/);
});
test("ambiguous pairings carry their match method and respond to --no-guess",async()=>{
  const left=[code([stream("A")],"first",undefined)],right=[code([stream("A")],"next",undefined)];
  delete left[0].id;delete right[0].id;
  const paired=await review(left,right);
  assert.equal(paired.rows[0].via,"guess");
  assert.equal(paired.counts.retained,1);
  const separate=await review(left,right,false);
  assert.equal(separate.counts.total,2);
  assert.equal(separate.counts.retained,0);
  assert.equal(separate.counts.cleared,1);
  assert.equal((await review(left.concat(left),left.concat(left))).rows[0].via,"repeat");
});
test("600 seeded notebook pairs agree with an independent oracle based on stable cell IDs",async()=>{
  let seed=761241;
  const random=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>6)%n;
  const output=k=>[[],[stream("hello")],[stream(["he","ll","o"])],[error()],[stream("changed")]][k];
  const group=k=>[0,1,1,2,3][k];
  for(let i=0;i<600;i++){
    const left=[],right=[],expected={total:0,changed:0,sameSource:0,newError:0,retained:0,cleared:0,unknown:0};
    for(let n=0;n<1+random(15);n++){
      const id="c"+n,a=random(5),b=random(5),edited=random(4)===0;
      left.push(code(output(a),"print("+n+")",id));
      right.unshift(code(output(b),"print("+(n+(edited?1:0))+")",id));
      if(!a&&!b)continue;
      expected.total++;
      if(group(a)!==group(b)){
        expected.changed++;
        if(!edited)expected.sameSource++;
      }else if(edited)expected.retained++;
      if(b===3&&a!==3)expected.newError++;
      if(!b)expected.cleared++;
    }
    assert.deepEqual((await review(left,right)).counts,expected);
  }
});
test("CLI checks keep report bytes identical and use exit codes 0, 1, 2 without exposing input paths",()=>{
  const plain=cli(...examples);
  assert.equal(plain.status,0);
  assert.equal(JSON.parse(plain.stdout).counts.changed,3);
  assert.equal(plain.stdout,fs.readFileSync(path.join(__dirname,"docs/outputs.json"),"utf8"));
  for(const mode of ["errors","review","changes"]){
    const check=cli(...examples,"--check",mode);
    assert.equal(check.status,1);
    assert.equal(plain.stdout,check.stdout);
    assert.equal(cli(examples[0],examples[0],"--check",mode).status,0);
  }
  const md=cli(...examples,"--format","md","--no-guess");
  assert.equal(md.stdout,outputMarkdown(JSON.parse(plain.stdout)));
  assert.equal(cli("--help").status,0);
  for(const args of [["--check"],["--format","pdf"],["--no-guess","--no-guess"],["--unknown"]]){
    assert.equal(cli(...examples,...args).status,2);
  }
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"desk-"));
  try{
    const input=path.join(tmp,"PRIVATE_FILE.ipynb");
    for(const bad of [Buffer.from([0xff]),"PRIVATE_TEXT",JSON.stringify({nbformat:3,cells:[]})]){
      fs.writeFileSync(input,bad);
      const attempt=cli(input,examples[1]);
      assert.equal(attempt.status,2);
      assert.equal(attempt.stdout,"");
      assert.doesNotMatch(attempt.stderr,/PRIVATE/);
    }
    fs.writeFileSync(input,notebook([code([stream("hi")])]));
    const after=path.join(tmp,"after.ipynb");
    fs.writeFileSync(after,notebook([code([stream("bye")])]));
    assert.equal(cli(input,after,"--check","errors").status,0);
    assert.equal(cli(input,after,"--check","review").status,1);
    assert.equal(cli(input,after,"--check","changes").status,1);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
