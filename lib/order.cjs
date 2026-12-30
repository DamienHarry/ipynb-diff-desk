/* Read saved evidence without executing notebook source or rendering outputs. */
"use strict";
const NotebookOrder=((clean,math,history,spine)=>{
  const object=o=>o!==null && typeof o==="object" && !Array.isArray(o);
  const value=v=>typeof v==="string"?v:Array.isArray(v)&&v.every(s=>typeof s==="string")?v.join(""):null;
  const valid=n=>Number.isSafeInteger(n)&&n>0;
  const blank=s=>s.split("\n").every(line=>/^[ \t]*(?:#.*)?$/.test(line));
  const outputsOf=c=>Array.isArray(c.outputs)?c.outputs:[];
  const integer=text=>{
    if(typeof text!=="string"||!/^(-?[1-9][0-9]*|0)$/.test(text)||text.length>math.limits.digits+1)return null;
    return math.integer(BigInt(text));
  };
  function observedValue(row,cell) {
    if(!Array.isArray(cell.outputs))return null;
    const outputs=cell.outputs;
    if(row.program.mode==="none")return outputs.length?null:{saved:null};
    if(outputs.length!==1||!object(outputs[0]))return null;
    const item=outputs[0];
    let text;
    if(row.program.mode==="display"){
      if(item.output_type!=="execute_result"||item.execution_count!==cell.execution_count||
        !object(item.data)||Object.keys(item.data).length!==1||!Object.hasOwn(item.data,"text/plain"))return null;
      text=value(item.data["text/plain"]);
    }else{
      if(item.output_type!=="stream"||item.name!=="stdout")return null;
      text=value(item.text);
      if(!text?.endsWith("\n"))return null;
      text=text.slice(0,-1);
    }
    const saved=integer(text);
    return saved===null?null:{saved};
  }
  function read(raw){
    const {doc,invalidCounters,invalidResult}=clean.orderedInput(raw);
    const rows=[],problems=new Map(),byCount=new Map();
    const issue=(code,pos=0)=>{if(!problems.has(code))problems.set(code,pos);};
    const languages=[doc.metadata?.language_info?.name,doc.metadata?.kernelspec?.language].filter(x=>x!==undefined);
    const python=languages.length>0 && languages.every(x=>typeof x==="string"&&/^python(?:3)?$/i.test(x));
    if(!python)issue("language");
    if(invalidResult)issue("resultCounter");
    let empty=0,missing=0,invalid=0,duplicates=0,reversals=0,displayCells=0,errors=0;
    let previous=0;
    for(const [index,cell] of doc.cells.entries()){
      if(cell.cell_type!=="code")continue;
      const pos=index+1,counter=cell.execution_count,outputs=outputsOf(cell);
      const source=value(cell.source).replace(/\r\n?/g,"\n");
      if(counter==null && !outputs.length && (python?blank(source):/^[ \t\n]*$/.test(source))){empty++;continue;}
      const hasError=outputs.some(o=>o?.output_type==="error");
      const row={pos,source,outputs:outputs.length,hasError,counter:valid(counter)&&!invalidCounters.has(index)?counter:null,
        repeated:false,backwards:false,saved:null,program:null};
      rows.push(row);
      if(hasError){errors++;issue("error",pos);}
      if(outputs.length)displayCells++;
      if(counter==null){missing++;issue("missing",pos);}
      else if(row.counter===null){invalid++;issue("counter",pos);}
      else{
        if(byCount.has(counter)){
          duplicates++;issue("duplicate",pos);
          row.repeated=byCount.get(counter).repeated=true;
        }
        if(counter<previous){reversals++;row.backwards=true;}
        previous=counter;byCount.set(counter,row);
      }
      if(outputs.some(o=>o?.output_type==="execute_result"&&o.execution_count!==counter))issue("resultCounter",pos);
      if(!python||rows.length>history.limits.steps)continue;
      try{
        row.program=math.compile(source);
        const saved=observedValue(row,cell);
        if(!saved)issue("output",pos);
        else row.saved=saved.saved;
      }catch(err){
        if(err instanceof math.Bound)issue("size",pos);
        else if(err instanceof math.Unsupported)issue("syntax",pos);
        else throw err;
      }
    }
    if(!rows.length)issue("empty");
    const counters=Array.from(byCount.keys()).sort((a,b)=>a-b);
    let end=0;
    const gaps=[];
    for(const n of counters){
      if(n>end+1)gaps.push({from:end+1,to:n-1});
      end=n;
    }
    const unseen=end-counters.length;
    if(end>history.limits.steps || rows.length>history.limits.steps || unseen>history.limits.gaps)issue("size");
    const timeline={cells:doc.cells.length,code:rows.length,empty,displayCells,errors,recorded:rows.length-missing-invalid,
      missing,invalid,duplicates,reversals,unseen,last:end};
    const order=spine.measure(rows);
    return {rows,python,gaps,timeline,order,problems,observations:rows.filter(r=>r.saved!==null).map(r=>r.pos)};
  }

  function fresh(rows){
    const run=history.run(rows,rows.map(r=>r.pos));
    const changed=rows.filter(r=>r.saved!==null && run.outputs.has(r.pos) &&
      run.outputs.get(r.pos)!==r.saved).map(r=>r.pos);
    return {run,changed};
  }
  function analyze(input,selected=input.observations,limits={}){
    const observed=new Set(selected);
    if([...observed].some(n=>!input.observations.includes(n)))throw RangeError("invalid evidence selection");
    const base={input,observed,checked:observed.size,all:observed.size===input.observations.length};
    if(input.problems.size)return {...base,status:"review"};
    let freshRun;
    try{
      freshRun=fresh(input.rows);
      const found=history.solve(input.rows,observed,limits);
      return {...base,fresh:freshRun,status:found.status,found};
    }catch(e){
      if(e instanceof math.Bound)return {...base,fresh:freshRun,status:"bounded"};
      throw e;
    }
  }
  function witness(report,index=0n,seed=null){
    if(report.status!=="found")throw RangeError("no witness");
    const path=report.found.path(index);
    const run=history.run(report.input.rows,path,seed);
    return {path,run};
  }
  // Remove one optional execution while keeping all other choices fixed.
  // This is a local sensitivity check, not a statement about every path.
  function omit(report,step,index=0n){
    if(report.status!=="found"||!Number.isInteger(step)||report.found.slots[step-1]?.fixed!==null)
      throw RangeError("expected a missing counter");
    const {path,run}=witness(report,index);
    if(path[step-1]===0)return {idle:true};
    path[step-1]=0;
    let without;
    try{without=history.run(report.input.rows,path);}
    catch(error){if(error instanceof math.Bound)return {error:"bound"};throw error;}
    if(without.error)return {error:without.error,step:without.step,pos:without.pos};
    const changes=[];
    for(const pos of report.input.observations){
      const before=run.outputs.get(pos),after=without.outputs.get(pos);
      if(before!==after)changes.push({pos,before,after,selected:report.observed.has(pos)});
    }
    return {changes};
  }

  function parameter(report){
    const row=report.input.rows.find(r=>r.counter===1);
    if(report.status!=="found"||report.found.ways<2n || !row)return null;
    const first=math.constant(row.program);
    return first?{pos:row.pos,...first}:null;
  }

  // A counterfactual reuses two fixed histories and changes one initial
  // integer. It is not an inference about what happened in the original.
  function probe(report,test,left=0n,right=1n){
    const start=parameter(report);
    if(!start||left===right)throw RangeError("probe needs two distinct paths");
    try{
      const v=integer(test);
      if(v===null)return {error:"integer"};
      const seed={pos:start.pos,value:v};
      const a=witness(report,left,seed).run,b=witness(report,right,seed).run;
      if(a.error||b.error)return {error:"undefined"};
      const rows=report.input.observations.map(pos=>({pos,left:a.outputs.get(pos),right:b.outputs.get(pos)}));
      return {start,value:v,rows,distinct:rows.some(row=>row.left!==row.right)};
    }catch(e){
      if(e instanceof math.Bound)return {error:"integer"};
      throw e;
    }
  }

  function summary(report){
    const {timeline,problems,observations}=report.input;
    const {cells,code,empty,displayCells,errors,recorded,missing,invalid,duplicates,reversals,unseen,last}=timeline;
    const h=report.found,f=report.fresh,o=report.input.order;
    return {format:"ipynb-diff-desk/order-1",status:report.status,
      timeline:{cells,code,empty,displayCells,errors,recorded,missing,invalid,duplicates,reversals,unseen,last},
      order:o?{longest:o.length,ways:o.ways.toString(),omit:o.omit,every:o.every,some:o.some,none:o.none}:null,
      diagnostics:problems.size,observations:observations.length,checked:report.checked,
      fresh:f?{completed:!f.run.error,compared:f.run.outputs.size,changed:f.changed.length}:null,
      histories:h?{compatible:h.total.toString(),minimum:h.minimum??null,optimal:h.ways.toString(),
        forced:h.slots?h.slots.filter(s=>!s.fixed&&s.choices.size===1&&!s.choices.has(0)).length:null}:null};
  }
  function ordered(input){
    const t=input.timeline;
    return !!input.order&&t.code>0&&t.recorded===t.code&&!t.duplicates&&!t.unseen&&!t.reversals&&
      !input.problems.has("resultCounter");
  }
  function check(r){
    const t=r.input.timeline;
    return r.status==="found"&&r.all&&r.checked>0&&!r.fresh.run.error&&!r.fresh.changed.length&&
      !t.unseen&&!t.reversals;
  }
  return Object.freeze({read,analyze,summary,check,ordered,witness,omit,parameter,probe,conflicts:spine.conflicts,limits:history.limits});
})(...(typeof module!=="undefined"&&module.exports?
  [require("./clean.cjs"),require("./arithmetic.cjs"),require("./history.cjs"),require("./order-spine.cjs")]:
  [CleanReview,DeskArithmetic,DeskHistory,CounterSpine]));
if(typeof module!=="undefined"&&module.exports)module.exports=NotebookOrder;
