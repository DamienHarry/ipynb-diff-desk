/* Each recorded counter fixes the last use of one cell. Missing counters may
 * have done nothing visible, or run a cell that has a later recorded use.
 * Only the last use must match the cell's saved output.
 */
"use strict";
const DeskHistory=(arithmetic=>{
  const limits=Object.freeze({steps:180,gaps:8,states:12000,edges:120000,keyUnits:2500000,work:1800000});
  const bounded=()=>{throw new arithmetic.Bound();};

  function solve(rows,observed,budget={}){
    const left={...limits};
    for(const name of Object.keys(left))if(Number.isInteger(budget[name]))left[name]=Math.min(left[name],budget[name]);
    const charge=(what,cost=1)=>{left[what]-=cost;if(left[what]<0)bounded();};
    const max=Math.max(...rows.map(r=>r.counter));
    if(max>left.steps||max-rows.length>left.gaps)bounded();
    const keys=[...new Set(rows.flatMap(r=>Array.from(r.program.names)))].sort();
    const fixed=new Map(rows.map(r=>[r.counter,r]));
    const signature=env=>{
      charge("work",keys.length+1);
      // Each coordinate is either missing or a signed base-10 integer.
      const result=keys.map(k=>env.get(k)??"").join(",");
      charge("keyUnits",result.length);return result;
    };
    function node(env){
      charge("states");
      return {env,edges:[],min:Infinity,ways:0n,all:0n,suffix:0n};
    }
    const root=node(new Map());
    root.min=0;root.ways=root.all=1n;
    const levels=[[root]],slots=[];
    for(let step=1;step<=max;step++){
      const forced=fixed.get(step),next=new Map();
      // A gap cannot use a cell *after* its recorded final execution.
      const options=forced?[forced]:[null,...rows.filter(r=>r.counter>step)];
      slots.push({step,fixed:forced?.pos??null,choices:new Map()});
      for(const from of levels.at(-1)){
        for(const row of options){
          charge("work",1+(row?.program.tokens||0)+from.env.size);
          let env=from.env;
          if(row){
            const effect=arithmetic.apply(row.program,env);
            if(effect.error)continue;
            if(forced && observed.has(row.pos) && effect.output!==row.saved)continue;
            env=effect.env;
          }
          const key=signature(env);
          if(!next.has(key))next.set(key,node(env));
          const to=next.get(key);
          const extra=!forced && row?1:0;
          const cost=from.min+extra;
          // Equal states have identical continuations. Keep the count of
          // every prefix, and separately the cheapest prefixes and their cost.
          to.all+=from.all;
          if(cost<to.min){to.min=cost;to.ways=0n;}
          if(cost===to.min)to.ways+=from.ways;
          charge("edges");
          from.edges.push({pos:row?.pos??0,to,extra});
        }
        // Traversing a witness later starts with a clean environment.
        from.env=null;
      }
      if(!next.size)return {status:"impossible",step,cell:forced?.pos??null,ways:0n,total:0n};
      levels.push([...next.values()]);
    }
    const last=levels.at(-1),minimum=Math.min(...last.map(n=>n.min));
    let total=0n,ways=0n;
    for(const n of last){
      total+=n.all;n.env=null;
      if(n.min===minimum){ways+=n.ways;n.suffix=1n;}
    }
    // Prune edges off optimal paths. For a given edge any minimum prefix
    // can precede any minimum suffix. Their product counts that choice.
    for(let k=max-1;k>=0;k--){
      const counts=slots[k].choices;
      for(const n of levels[k]){
        n.edges=n.edges.filter(e=>e.to.min===n.min+e.extra && e.to.suffix>0n);
        for(const {pos,to} of n.edges){
          n.suffix+=to.suffix;
          counts.set(pos,(counts.get(pos)||0n)+n.ways*to.suffix);
        }
      }
    }
    if(root.suffix!==ways)throw Error("path count");
    function path(index=0n){
      if(typeof index!=="bigint"||index<0n||index>=ways)throw RangeError("history index");
      let n=root;
      return slots.map(()=>{
        for(const edge of n.edges){
          if(index<edge.to.suffix){n=edge.to;return edge.pos;}
          index-=edge.to.suffix;
        }
        throw Error("missing path");
      });
    }
    return {status:"found",minimum,total,ways,slots,path};
  }

  function run(rows,path,seed=null){
    let env=new Map();
    const byPos=new Map(rows.map(r=>[r.pos,r])),trace=[],outputs=new Map();
    for(const [k,pos] of path.entries()){
      const row=byPos.get(pos);
      if(pos===0){trace.push({step:k+1,pos});continue;}
      if(!row)throw RangeError("unknown cell");
      const override=seed?.pos===pos?seed.value:null;
      if(override!==null&&!arithmetic.constant(row.program))throw RangeError("expected a single literal assignment");
      const result=arithmetic.apply(row.program,env,true,override);
      if(result.error)return {trace,outputs,error:result.error,pos,step:k+1,name:result.name,line:result.line};
      env=result.env;
      const {reads,changes,output}=result;
      if(output!==null)outputs.set(pos,output);
      trace.push({step:k+1,pos,reads,changes,output});
    }
    return {trace,outputs};
  }
  return Object.freeze({solve,run,limits});
})(typeof module!=="undefined"&&module.exports?require("./arithmetic.cjs"):DeskArithmetic);
if(typeof module!=="undefined"&&module.exports)module.exports=DeskHistory;
