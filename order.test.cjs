"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {spawnSync}=require("node:child_process");
const O=require("./lib/order.cjs");
const A=require("./lib/arithmetic.cjs");
const H=require("./lib/history.cjs");
const S=require("./lib/order-spine.cjs");
const fixture=name=>readFileSync(join(__dirname,"examples","order",name+".ipynb"),"utf8");
const sample=name=>O.read(fixture(name));
const book=(cells,language="python")=>JSON.stringify({nbformat:4,metadata:{language_info:{name:language}},cells});
const code=(counter,source,text)=>({cell_type:"code",source,execution_count:counter,
  outputs:text===undefined?[]:[{output_type:"execute_result",execution_count:counter,data:{"text/plain":String(text)}}]});
const analyze=(...cells)=>O.analyze(O.read(book(cells)));
const values=run=>[...run.outputs.values()];
const expr=(source,env=new Map())=>A.apply(A.compile(source),env,true);
const swap=(i,text)=>{const doc=JSON.parse(fixture("fare-saved"));doc.cells[i-1].outputs[0].data["text/plain"]=[text];return O.read(JSON.stringify(doc));};

test("increasing counters can hide a repeated edit-free cell even when the total agrees",()=>{
  const i=sample("fare-saved"),r=O.analyze(i),h=r.found;
  assert.deepEqual(i.gaps,[{from:3,to:3}]);
  assert.deepEqual(i.observations,[5,7,8]);
  assert.equal(i.timeline.reversals,0);
  assert.equal(i.order.length,8);
  assert.equal(O.ordered(i),false);
  assert.equal(O.check(r),false);
  assert.deepEqual(r.fresh.changed,[5,7]);
  assert.deepEqual(values(r.fresh.run),[140n,60n,200n]);
  assert.deepEqual([h.minimum,h.ways,h.total],[1,1n,1n]);
  const w=O.witness(r);
  assert.deepEqual(w.path,[1,2,3,3,4,5,6,7,8]);
  assert.deepEqual(values(w.run),[160n,40n,200n]);
  assert.deepEqual(w.run.trace[2].changes,[{line:1,name:"rate",was:12n,value:14n}]);
  assert.deepEqual(w.run.trace[3].changes,[{line:1,name:"rate",was:14n,value:16n}]);
  assert.deepEqual(w.run.trace[4].reads.map(a=>a.value),[10n,16n]);
  assert.equal(O.summary(r).histories.forced,1);
  assert.equal(O.check(O.analyze(sample("fare-fresh"))),true);
});
test("the subset is explicit, counting paths that do not explain withheld outputs",()=>{
  const i=sample("fare-saved");
  for(const selection of [[8],[]]){
    const r=O.analyze(i,selection);
    assert.equal(r.all,false);
    assert.deepEqual(O.summary(r).histories,{compatible:"3",minimum:0,optimal:"1",forced:0});
    assert.equal(O.witness(r).path[2],0);
    assert.deepEqual(r.fresh.changed,[5,7]);
  }
  for(const selection of [[5],[7,8]])assert.equal(O.analyze(i,selection).found.minimum,1);
  assert.throws(()=>O.analyze(i,[2]),RangeError);
  assert.equal(O.check(O.analyze(sample("fare-fresh"),[8])),false);
});
test("the same bytes support different minimum histories with different predictions",()=>{
  const r=O.analyze(sample("points"));
  assert.deepEqual(O.summary(r).histories,{compatible:"2",minimum:1,optimal:"2",forced:0});
  assert.deepEqual(O.witness(r,0n).path,[1,2,2,3,4]);
  assert.deepEqual(O.witness(r,1n).path,[1,3,2,3,4]);
  assert.deepEqual([...r.found.slots[1].choices],[[2,1n],[3,1n]]);
  assert.deepEqual(O.parameter(r),{pos:1,name:"points",value:10n});
  assert.deepEqual(O.probe(r,"10").rows,[{pos:4,left:60n,right:60n}]);
  assert.equal(O.probe(r,"10").distinct,false);
  assert.deepEqual(O.probe(r,"11").rows,[{pos:4,left:62n,right:64n}]);
  assert.deepEqual(O.probe(r,"-1",1n,0n).rows,[{pos:4,left:16n,right:38n}]);
  assert.equal(O.probe(r,"11").distinct,true);
  for(const s of ["-0","01","3.1","2+2","9".repeat(100),"9".repeat(101),"Infinity",""]){
    assert.equal(O.probe(r,s).error,"integer");
  }
  assert.deepEqual(values(O.witness(r).run),[60n]);
  for(const index of [-1n,2n,0])assert.throws(()=>O.witness(r,index),RangeError);
  assert.throws(()=>O.probe(r,"11",1n,1n),RangeError);
  assert.throws(()=>O.probe(O.analyze(sample("tax")),"3"),RangeError);
});
test("one late tax assignment, one uniquely longest subsequence, no missing counters",()=>{
  const i=sample("tax"),r=O.analyze(i);
  assert.deepEqual([i.timeline.unseen,i.timeline.reversals,i.order.omit],[0,1,1]);
  assert.deepEqual(O.conflicts(i.rows,2),[3,4]);
  assert.deepEqual(O.conflicts(i.rows,4),[2]);
  assert.equal(i.order.membership.get(2).role,"none");
  assert.deepEqual(O.witness(r).path,[1,3,4,2,5]);
  assert.deepEqual(values(O.witness(r).run),[10n,110n]);
  assert.deepEqual(values(r.fresh.run),[16n,116n]);
  assert.equal(O.ordered(i),false);
});
test("a contradiction localizes the first incompatible forced step within the model",()=>{
  const i=swap(7,"60"),r=O.analyze(i);
  assert.equal(r.status,"impossible");
  assert.equal(r.found.step,8);
  assert.equal(r.found.cell,7);
  assert.equal(O.analyze(i,[5]).status,"found");
  assert.equal(O.analyze(i,[7]).status,"found");
  assert.equal(O.summary(r).histories.minimum,null);
  assert.throws(()=>O.witness(r),RangeError);
  const stale=analyze(code(1,"21*2","41"));
  assert.equal(O.ordered(stale.input),true);
  assert.equal(O.check(stale),false);
});
test("clean order can stop on a missing name even if recorded order is coherent",()=>{
  const r=analyze(code(2,"units",7),code(1,"units=7"));
  assert.equal(r.status,"found");
  assert.equal(r.fresh.run.error,"undefined");
  assert.equal(r.fresh.run.pos,1);
  assert.deepEqual(O.witness(r).path,[2,1]);
  assert.deepEqual(O.summary(r).fresh,{completed:false,compared:0,changed:0});
  assert.equal(analyze(code(1,"x=1//0")).found.step,1);
  assert.equal(O.check(analyze(code(1,"x=123"))),false);
});
test("a gap cannot repeat a cell whose last counter is already past, including observer cells",()=>{
  const r=analyze(code(1,"x=0"),code(2,"x+=1"),code(4,"x",2));
  assert.equal(r.status,"impossible");
  const t=analyze(code(1,"x=0"),code(2,"x+=1"),code(4,"x",1));
  assert.equal(t.found.total,2n);
  assert.equal(t.found.minimum,0);
  assert.deepEqual(O.witness(t).path,[1,2,0,3]);
  const u=analyze(code(2,"x=1\nx",1));
  assert.equal(u.found.total,2n);
  assert.deepEqual(O.witness(u).path,[0,1]);
});
test("exactly count and address paths beyond the largest safe JS number",()=>{
  const count=120;
  const cells=Array.from({length:count},(_,i)=>code(10+i,"x+=1"));
  const r=analyze(code(1,"x=0"),...cells,code(130,"x",128));
  const ways=120n**8n;
  assert.ok(ways>BigInt(Number.MAX_SAFE_INTEGER));
  assert.equal(r.found.minimum,8);
  assert.equal(r.found.ways,ways);
  assert.equal(O.summary(r).histories.optimal,String(ways));
  assert.equal(r.found.slots[3].choices.get(2),ways/120n);
  assert.deepEqual(O.witness(r,ways-1n).path.slice(1,9),Array(8).fill(121));
  assert.deepEqual(O.witness(r,0n).path.slice(1,9),Array(8).fill(2));
});
test("bounds always return an unknown result, never a negative conclusion",()=>{
  const i=sample("points");
  for(const key of Object.keys(H.limits)){
    const r=O.analyze(i,i.observations,{[key]:0});
    assert.equal(r.status,"bounded",key);
    assert.equal(O.summary(r).histories,null);
  }
  const b=analyze(code(1,"x="+"9".repeat(100)),code(2,"x*=10"));
  assert.equal(b.status,"bounded");
  const c=analyze(code(1,"x=1"),code(3,"x*="+"9".repeat(100)));
  assert.equal(c.status,"bounded");
  assert.equal(analyze(code(10,"a=2")).input.problems.has("size"),true);
  assert.equal(analyze(code(1,"x="+"9".repeat(101))).status,"review");
});

test("recorded order survives unsupported languages, gaps and ambiguous ties",()=>{
  const doc=book([code(2,"select 2;"),{cell_type:"raw",source:"x"},code(1,"select 1;"),
    code(3,"q"),code(3,"q"),code(null,"#Unknown"),code(null,"  ")],"sql");
  const i=O.read(doc),s=i.order;
  assert.equal(O.analyze(i).status,"review");
  assert.deepEqual([...i.problems.keys()],["language","duplicate","missing"]);
  assert.deepEqual([s.length,s.ways,s.omit,s.every,s.some,s.none],[2,4n,2,0,4,0]);
  assert.deepEqual([...s.membership.values()].map(e=>e.ways),[2n,2n,2n,2n]);
  assert.deepEqual(i.rows.map(r=>r.pos),[1,3,4,5,6]);
  assert.deepEqual(O.conflicts(i.rows,5),[4]);
  assert.deepEqual(O.conflicts(i.rows,6),[]);
  assert.equal(i.rows[2].repeated,true);
  assert.equal(i.rows[3].repeated,true);
  assert.equal(i.timeline.empty,1);
  assert.equal(O.ordered(O.read(book([code(1,"select 1;")],"sql"))),true);
  assert.equal(O.ordered(O.read(book([]))),false);
  assert.equal(S.measure([]).ways,1n);
  const ordered=O.read(book([code(null,"# Note"),{cell_type:"markdown",source:["x"]},code(1,"20",20)]));
  assert.deepEqual(ordered.observations,[3]);
  assert.equal(O.ordered(ordered),true);
});
test("large counter intervals are never expanded and invalid spellings never get rounded into evidence",()=>{
  const n=Number.MAX_SAFE_INTEGER,i=O.read(book([code(n,"s=1")]));
  assert.deepEqual(i.gaps,[{from:1,to:n-1}]);
  assert.equal(i.timeline.unseen,n-1);
  assert.ok(i.problems.has("size"));
  for(const literal of ["1.0000000000000000001","1.0","10e-1","-1","0","false",'"1"',"9007199254740993"]){
    const raw=book([code(1,"x=9"),code(2,"x",9)]).replace('"execution_count":1','"execution_count":'+literal);
    const input=O.read(raw);
    assert.equal(input.rows[0].counter,null,literal);
    assert.equal(input.timeline.invalid,1,literal);
    assert.equal(input.timeline.unseen,1,literal);
    assert.equal(input.order.length,1);
    assert.ok(input.problems.has("counter"));
    assert.equal(O.ordered(input),false);
  }
  const raw=book([code(1,"1",1)]);
  const wrong=raw.replace('"execution_count":1,"data"','"execution_count":1.0,"data"');
  assert.ok(O.read(wrong).problems.has("resultCounter"));
  assert.equal(O.ordered(O.read(wrong)),false);
  assert.throws(()=>O.read(raw.replace('"text/plain"','"t\\u0065xt/plain":{}, "text/plain"')),{code:"duplicate"});
  assert.throws(()=>O.read(raw.replace('"nbformat":4','"nbformat":4.0000000000000001')),{code:"invalid"});
  assert.equal(O.check(O.analyze(O.read("\ufeff"+raw))),true);
});
test("saved integer streams are exact and rich output, errors or mixed kernel hints cause review",()=>{
  const c=code(1,["n=999999999999999999\n","print(n)"]);
  c.outputs=[{output_type:"stream",name:"stdout",text:["999999999","999999999\n"]}];
  assert.equal(O.check(analyze(c)),true);
  const bad=code(1,"2+2",4);
  for(const item of [
    {...bad.outputs[0],data:{"text/plain":"4","text/html":"<em>4</em>"}},
    {output_type:"stream",text:"4\n",name:"stdout"},null,{},false,
    {...bad.outputs[0],execution_count:2}
  ])assert.ok(analyze({...bad,outputs:[item]}).input.problems.has("output"));
  for(const text of ["4\n","4 "," 4","04","0.4e1","4.0","+4","-0","<script>"]){
    assert.equal(analyze(code(1,"2+2",text)).status,"review");
  }
  for(const text of ["4","4\n\n","4\r\n",42])assert.equal(analyze({...c,outputs:[{output_type:"stream",name:"stdout",text}]}).status,"review");
  assert.equal(analyze({...c,outputs:[{output_type:"error"}]}).input.timeline.errors,1);
  assert.equal(analyze({...bad,outputs:undefined}).status,"review");
  const doc=JSON.parse(book([bad]));doc.metadata.kernelspec={language:"r"};
  assert.ok(O.read(JSON.stringify(doc)).problems.has("language"));
  delete doc.metadata;
  assert.ok(O.read(JSON.stringify(doc)).problems.has("language"));
});
test("integer operators follow Python precedence, floor division and exact signs",()=>{
  for(const [src,expected] of Object.entries({
    "2 + 3 * 7 - 8 // 2":19,"2*(3+4) // -3":-5,"7-3-2":2,"--10 * -2":-20,
    "-5 // 2":-3,"5//-2":-3,"-5 // -2":2,"5%-2":-1,"-5 % 2":1,"-5%-2":-1,
    "3*-2%-4":-2,"5 + +3*(-2- -2)":5,"0 % -3":0,"14 // 3 % 3":1,
    "x=8\r\nx += 1\nx //= -2\nx %= 3\nx*=10\nx-=2\nprint(x) # end":8
  }))assert.equal(expr(src).output,BigInt(expected),src);
  const env=new Map([["x",5n]]),a=expr("x+=3\nx",env);
  assert.equal(a.output,8n);assert.equal(env.get("x"),5n);
  assert.equal(expr("constructor=9007199254740993\nconstructor+1").output,9007199254740994n);
  assert.equal(expr("new=5\nnew % 0").error,"zero");
  assert.equal(expr("unknown += 1").error,"undefined");
});
test("closed source grammar accepts no calls except a single final integer print",()=>{
  for(const src of ["1/2","2**3","print = 4","exit","class=1","True","_","In=1","00","3.2",
    "x[1]","print('x')","f(1)","x=print(1)","x = y = 3","1\nx=2","1;2",
    "import os","!ls","%time x","x=2 #\0","中文=2"," x=1","123abc","(1",")","a, b = 1,2",
    "x and 3","2$3","1 +","__import__('os')","a.b","x=='#'","# empty"]){
    assert.throws(()=>A.compile(src),A.Unsupported,src);
  }
  for(const s of ["1".repeat(101),"1+" .repeat(90)+"1","(".repeat(25)+"1"+")".repeat(25),
      "x=0\n".repeat(21),"#".repeat(2500)])assert.throws(()=>A.compile(s),A.Bound);
});
test("summary and CLI emit no source, labels, paths, filenames or output text",()=>{
  const line="secretMarker=9876543210123456789\nsecretMarker";
  const raw=book([code(1,line,"9876543210123456789")]);
  function run(args,input=raw){
    const r=spawnSync(process.execPath,[join(__dirname,"order.cjs"),...args],{input,encoding:"utf8",cwd:__dirname});
    assert.doesNotMatch(r.stdout+r.stderr,/9876543210123456789|secretMarker|secret\.ipynb/);
    return r;
  }
  const result=run(["--check","-"]);
  assert.equal(result.status,0);
  assert.deepEqual(JSON.parse(result.stdout),O.summary(O.analyze(O.read(raw))));
  assert.equal(run(["--check-order","examples/order/fare-saved.ipynb"]).status,1);
  assert.equal(run(["--check","examples/order/fare-fresh.ipynb"]).status,0);
  assert.equal(run(["--check","-"],book([code(1,"import os")])).status,1);
  assert.equal(run(["--check-order","-"],book([code(1,"import os")])).status,0);
  assert.equal(run(["-"],book([code(1,"import os")])).status,0);
  for(const args of [["secret.ipynb"],["--check","--check-order","-"],["--unknown","-"],[],["-","-"]]){
    assert.equal(run(args).status,2);
  }
  assert.equal(run(["-"],Buffer.from([0xff,0xfe])).status,2);
  assert.equal(run(["--help"]).status,0);
});

test("omit just one gap on a fixed path and trace exactly which outputs would change",()=>{
  const report=O.analyze(sample("fare-saved"),[7,8]);
  assert.deepEqual(O.omit(report,3),{changes:[
    {pos:5,before:160n,after:140n,selected:false},
    {pos:7,before:40n,after:60n,selected:true}
  ]});
  assert.equal(O.omit(O.analyze(sample("fare-saved"),[8]),3).idle,true);
  for(const step of [0,1,2,3.1,10])assert.throws(()=>O.omit(report,step),RangeError);
  for(const k of [0n,1n]){
    const r=O.analyze(sample("points"));
    assert.deepEqual(O.omit(r,2,k).changes,[{pos:4,before:60n,after:40n,selected:true}]);
    assert.equal(O.witness(r,k).run.outputs.get(4),60n);
  }
  const r=analyze(code(3,"x=9"),code(2,"x",9));
  assert.equal(r.status,"found");
  assert.deepEqual(O.omit(r,1),{error:"undefined",step:2,pos:2});
});
