"use strict";
/* Independent checks on small instances. The oracle enumerates every counter
 * subset, then separately builds complete execution strings before testing
 * their last appearances. It uses no production grammar or DP for predictions.
 */
const assert=require("node:assert/strict");
const S=require("../lib/order-spine.cjs");
const O=require("../lib/order.cjs");
let state=0x633fe217;
function pick(n){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return Math.floor(state*n/0x100000000);
}
function verifyChain(rows){
  const measured=S.measure(rows);
  let longest=0,ways=0,hits=new Map();
  for(let mask=0;mask<1<<rows.length;mask++){
    let prior=0;
    const used=[];
    for(const [k,r] of rows.entries()){
      if(!(mask&(1<<k)))continue;
      if(!(r.counter>prior)){prior=-1;break;}
      prior=r.counter;
      used.push(r.pos);
    }
    if(prior<0||used.length<longest)continue;
    if(used.length>longest){ways=0;longest=used.length;hits.clear();}
    ways++;
    for(const pos of used)hits.set(pos,(hits.get(pos)||0)+1);
  }
  assert.equal(measured.length,longest);
  assert.equal(measured.ways,BigInt(ways));
  for(const r of rows){
    if(!r.counter){assert.equal(measured.membership.has(r.pos),false);continue;}
    const n=hits.get(r.pos)||0;
    assert.deepEqual(measured.membership.get(r.pos),{ways:BigInt(n),role:n===ways?"every":n?"some":"none"});
    const conflicts=rows.filter(other=>{
      if(other.pos===r.pos||!other.counter)return false;
      return (other.pos-r.pos)*(other.counter-r.counter)<=0;
    }).map(row=>row.pos);
    assert.deepEqual(S.conflicts(rows,r.pos),conflicts);
  }
}
const operations=[
  ["n=1",()=>1],["n=-3",()=>-3],["n+=2",n=>n+2],["n*=2",n=>2*n],
  ["n-=1",n=>n-1],["n=3-n",n=>3-n],["n //= -2",n=>Math.floor(n/-2)],
  ["n=18 // n",n=>Math.floor(18/n)],["n%=3",n=>n-3*Math.floor(n/3)],
  ["n=n",n=>n]
];
function run(path,cells){
  let n=NaN;
  const actual=new Map();
  for(const pos of path){
    if(!pos)continue;
    const c=cells[pos-1];
    n=c.op[1](n);
    if(!Number.isSafeInteger(n))return null;
    if(c.observe)actual.set(pos,n);
  }
  return actual;
}
const key=path=>path.join("");
function histories(cells,last){
  const paths=[];
  // Generate *all* fillings, even illegal uses after a final counter.
  const template=Array.from({length:last},(_,k)=>cells.find(c=>c.counter===k+1)?.pos??null);
  function fill(index){
    if(index===last){
      for(const cell of cells)if(template.lastIndexOf(cell.pos)+1!==cell.counter)return;
      const result=run(template,cells);
      if(result)paths.push({path:template.slice(),result,extra:template.filter(Boolean).length-cells.length});
      return;
    }
    if(template[index]!==null){fill(index+1);return;}
    for(let pos=0;pos<=cells.length;pos++){
      template[index]=pos;
      fill(index+1);
    }
    template[index]=null;
  }
  fill(0);
  return paths;
}
const tally={chains:0,histories:0,compatible:0,impossible:0,ambiguous:0,observations:0,witnesses:0};
function verifyHistory(){
  const n=1+pick(6),last=n+pick(4);
  const pool=Array.from({length:last-1},(_,j)=>j+1);
  const counts=[last];
  while(counts.length<n)counts.splice(pick(counts.length+1),0,pool.splice(pick(pool.length),1)[0]);
  const cells=counts.map((counter,j)=>({pos:j+1,counter,op:operations[pick(operations.length)],observe:!!pick(2)}));
  if(pick(4))cells.find(c=>c.counter===Math.min(...counts)).op=operations[pick(2)];
  const paths=histories(cells,last);
  const saved=paths[pick(paths.length)]?.result||new Map();
  const chosen=new Set();
  const doc={nbformat:4,metadata:{kernelspec:{language:"python"}},cells:cells.map(c=>{
    const outputs=[];
    if(c.observe){
      const value=(saved.get(c.pos)||0)+(pick(6)?0:1);
      c.value=value;
      outputs.push({output_type:"execute_result",execution_count:c.counter,data:{"text/plain":String(value)}});
      if(pick(4))chosen.add(c.pos);
    }
    return {cell_type:"code",execution_count:c.counter,source:c.op[0]+(c.observe?"\nn":""),outputs};
  })};
  const i=O.read(JSON.stringify(doc)),report=O.analyze(i,chosen);
  assert.equal(i.problems.size,0);
  tally.histories++;
  tally.observations+=chosen.size;
  const valid=paths.filter(p=>[...chosen].every(pos=>p.result.get(pos)===cells[pos-1].value));
  const h=report.found;
  assert.equal(h.total,BigInt(valid.length));
  const fresh=run(cells.map(c=>c.pos),cells);
  if(!fresh)assert.ok(report.fresh.run.error);
  else {
    assert.equal(report.fresh.run.error,undefined);
    for(const [pos,value] of fresh)assert.equal(report.fresh.run.outputs.get(pos),BigInt(value));
  }
  if(!valid.length){
    tally.impossible++;
    assert.equal(report.status,"impossible");
    return;
  }
  tally.compatible++;
  const cost=Math.min(...valid.map(p=>p.extra));
  const least=valid.filter(p=>p.extra===cost);
  if(least.length>1)tally.ambiguous++;
  assert.equal(report.status,"found");
  assert.equal(h.minimum,cost);
  assert.equal(h.ways,BigInt(least.length));
  const unique=new Set(least.map(p=>key(p.path)));
  for(let k=0n;k<h.ways;k++){
    const w=O.witness(report,k);
    assert.ok(unique.delete(key(w.path)));
    const expected=run(w.path,cells);
    for(const [pos,value] of expected)assert.equal(w.run.outputs.get(pos),BigInt(value));
    tally.witnesses++;
  }
  assert.equal(unique.size,0);
  h.slots.forEach((s,k)=>{
    const counts=new Map();
    for(const p of least){
      const x=p.path[k];
      counts.set(x,(counts.get(x)||0n)+1n);
    }
    assert.deepEqual(s.choices,counts);
  });
}
const runs=Number(process.argv[2]||1000);
if(!Number.isSafeInteger(runs)||runs<1||runs>100000)throw RangeError("choose 1–100000 cases");
for(let j=0;j<runs;j++){
  verifyChain(Array.from({length:pick(11)},(_,k)=>({pos:k+1,counter:pick(9)||null})));
  tally.chains++;
  verifyHistory();
}
console.log(tally);
