/* Language-independent notebook order. These calculations concern only
 * the recorded execution counters. They make no claim about freshness.
 */
"use strict";
const CounterSpine=(()=>{
  const combine=(a,b)=>a.length>b.length?a:a.length<b.length?b:
    {length:a.length,ways:a.ways+b.ways};
  function measure(rows) {
    const items=rows.filter(r=>r.counter!==null);
    const sorted=Array.from(new Set(items.map(r=>r.counter))).sort((a,b)=>a-b);
    const ranks=new Map(sorted.map((n,i)=>[n,i+1]));
    const width=sorted.length;
    // Prefix maxima with a sum for ties. Each increasing chain has one
    // last row, even when several positions carry the same counter.
    function scan(order,reverse) {
      const best=Array.from({length:width+1},()=>({length:0,ways:0n}));
      const out=new Map();
      for(const row of order){
        const rank=ranks.get(row.counter),key=reverse?width+1-rank:rank;
        let prior={length:0,ways:1n};
        for(let j=key-1;j>0;j-=j&-j)prior=combine(prior,best[j]);
        const value={length:prior.length+1,ways:prior.ways};
        out.set(row.pos,value);
        for(let j=key;j<=width;j+=j&-j)best[j]=combine(best[j],value);
      }
      return out;
    }
    const first=scan(items,false),last=scan(items.slice().reverse(),true);
    const top=Array.from(first.values()).reduce(combine,{length:0,ways:1n});
    const membership=new Map();
    let every=0,some=0,none=0;
    for(const row of items){
      const p=first.get(row.pos),q=last.get(row.pos);
      const ways=p.length+q.length-1===top.length?p.ways*q.ways:0n;
      const role=ways===top.ways?"every":ways===0n?"none":"some";
      if(role==="every")every++;else if(role==="some")some++;else none++;
      membership.set(row.pos,{ways,role});
    }
    return {length:top.length,ways:top.ways,omit:items.length-top.length,every,some,none,membership};
  }
  function conflicts(rows,pos){
    const selected=rows.find(row=>row.pos===pos);
    if(!selected||selected.counter===null)return [];
    return rows.filter(r=>r.counter!==null&&r.pos!==pos&&
      (r.pos<pos?r.counter>=selected.counter:r.counter<=selected.counter)).map(r=>r.pos);
  }
  return Object.freeze({measure,conflicts});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=CounterSpine;
