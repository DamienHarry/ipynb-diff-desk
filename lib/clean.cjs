/* Notebook Diff Desk · MIT · independent byte-preserving cleanup for nbformat 4. */
"use strict";
const CleanReview=(()=>{
  const encoder=new TextEncoder();
  const bytes=text=>encoder.encode(text).length;
  const limits=Object.freeze({bytes:12*1024*1024,cells:2500,source:4000000,depth:80,values:500000});
  class CleanError extends Error{
    constructor(code){super(code);this.code=code;}
  }
  function ensure(valid,code="invalid"){
    if(!valid)throw new CleanError(code);
  }
  const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const blank=c=>c===" "||c==="\n"||c==="\r"||c==="\t";
  const string=text=>typeof text==="string"||
    Array.isArray(text)&&text.every(line=>typeof line==="string");
  const source=cell=>Array.isArray(cell.source)?cell.source.join(""):cell.source;
  function decode(data){
    ensure(data.byteLength<=limits.bytes,"limit");
    try{
      // Preserve an existing BOM as a literal character in the cleaned copy.
      return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(data);
    }catch{throw new CleanError("invalid");}
  }
  function parse(raw){
    let doc;
    try{doc=JSON.parse(raw.replace(/^\uFEFF/,""));}
    catch{throw new CleanError("invalid");}
    ensure(object(doc)&&doc.nbformat===4&&Array.isArray(doc.cells));
    ensure(doc.cells.length<=limits.cells,"limit");
    ensure(!Object.hasOwn(doc,"metadata")||object(doc.metadata));
    let chars=0;
    for(const cell of doc.cells){
      ensure(object(cell)&&["code","markdown","raw"].includes(cell.cell_type)&&string(cell.source));
      ensure(!Object.hasOwn(cell,"metadata")||object(cell.metadata));
      if(cell.cell_type==="code"&&Object.hasOwn(cell,"outputs"))ensure(Array.isArray(cell.outputs));
      chars+=source(cell).length;
      ensure(chars<=limits.source,"limit");
    }
    return doc;
  }
  // Check the original token. For example, 4.0000000000000001 rounds to 4
  // in binary floating point but is not nbformat 4. Accept 4.0 and 40e-1.
  function exactFour(token){
    const [base,exponent="0"]=token.split(/[eE]/);
    const [whole,fraction=""]=base.split(".");
    const digits=whole+fraction;
    return /^0*40*$/.test(digits)&&digits.indexOf("4")+1-whole.length===Number(exponent);
  }
  function endString(raw,p){
    while(++p<raw.length){
      if(raw[p]==='"')return p+1;
      if(raw[p]==="\\")p++;
    }
    throw new CleanError("invalid");
  }

  // JSON.parse already checked the syntax. Walk raw tokens once to reject
  // even escaped duplicate keys and record offsets, without reserializing
  // sources, attachments, line endings, high-precision numbers or other fields.
  function editsFor(raw,doc,counters=null){
    const edits=[];
    let pos=raw.startsWith("\uFEFF")?1:0,values=0;
    const ws=()=>{while(blank(raw[pos]))pos++;};
    function edit(a,b,value,part,index){
      edits.push({a,b,value,part,index});
    }
    function drop(fields,key,start,index,part){
      if(!fields.has(key))return;
      const keys=[...fields.keys()],k=keys.indexOf(key);
      if(keys.length===1)edit(start+1,pos-1,"",part,index);
      else if(k===0)edit(fields.get(key).start,fields.get(keys[1]).start,"",part,index);
      else edit(fields.get(keys[k-1]).end,fields.get(key).end,"",part,index);
    }
    function code(fields,start,index){
      const cell=doc.cells[index],absent=[];
      for(const [key,value,part] of [["outputs","[]","outputs"],["execution_count","null","counts"]]){
        const span=fields.get(key);
        if(!span)absent.push([key,value]);
        else if(key==="outputs"?cell.outputs.length>0:cell.execution_count!==null)
          edit(span.value,span.end,value,part,index);
      }
      if(absent.length){
        const spans=[...fields.values()],first=spans[0],end=spans.at(-1).end;
        const gap=raw.slice(start+1,first.start),colon=raw.slice(first.keyEnd,first.value);
        const additions=absent.map(([key,value])=>","+gap+JSON.stringify(key)+colon+value).join("");
        edit(end,end,additions,"missing",index);
      }
    }
    function walk(role,index,depth){
      ensure(++values<=limits.values&&depth<=limits.depth,"limit");
      ws();
      const start=pos,token=raw[pos];
      if(token==='"'){pos=endString(raw,pos);return;}
      if(token==="["){
        pos++;ws();
        let n=0;
        while(raw[pos]!=="]"){
          const item=role==="cells"&&doc.cells[n]?.cell_type==="code"?"code":
            counters&&role==="outputs"?"output":"other";
          walk(item,n++,depth+1);ws();
          if(raw[pos]===","){pos++;ws();}
        }
        pos++;return;
      }
      if(token==="{"){
        pos++;ws();
        const fields=new Map();
        while(raw[pos]!=="}"){
          const offset=pos,keyEnd=endString(raw,pos);
          const key=JSON.parse(raw.slice(pos,keyEnd));
          ensure(!fields.has(key),"duplicate");
          pos=keyEnd;ws();pos++;ws(); // colon
          const value=pos;
          let next="other";
          if(role==="root"&&key==="cells")next="cells";
          if(role==="root"&&key==="metadata")next="rootMeta";
          if(role==="code"&&key==="metadata")next="cellMeta";
          if(counters&&role==="code"&&key==="outputs")next="outputs";
          walk(next,index,depth+1);
          if(role==="root"&&key==="nbformat")ensure(exactFour(raw.slice(value,pos)));
          fields.set(key,role==="other"?null:{start:offset,keyEnd,value,end:pos});
          ws();
          if(raw[pos]===","){pos++;ws();}
        }
        pos++;
        if(counters){
          // Do not trust a rounded count such as 3.00000000000000001.
          // An invalid spelling cannot be used as an ordering constraint.
          if((role==="code"||role==="output")&&fields.has("execution_count")){
            const m=fields.get("execution_count");
            const literal=raw.slice(m.value,m.end);
            if(!/^(?:0|[1-9]\d*|null)$/.test(literal)){
              if(role==="code")counters.invalid.add(index);
              else counters.result=true;
            }
          }
          return;
        }
        if(role==="rootMeta")drop(fields,"widgets",start,-1,"widgets");
        if(role==="cellMeta")drop(fields,"execution",start,index,"timing");
        if(role==="code")code(fields,start,index);
        return;
      }
      while(pos<raw.length&&!blank(raw[pos])&&!",]}".includes(raw[pos]))pos++;
      const literal=raw.slice(start,pos);
      ensure(["true","false","null"].includes(literal)||Number.isFinite(Number(literal)),"number");
    }
    walk("root",-1,0);
    ws();ensure(pos===raw.length);
    return edits.sort((a,b)=>a.a-b.a);
  }

  function prepare(raw){
    ensure(typeof raw==="string");
    ensure(raw.length<=limits.bytes,"limit");
    const beforeBytes=bytes(raw);
    ensure(beforeBytes<=limits.bytes,"limit");
    const doc=parse(raw),edits=editsFor(raw,doc);
    const rows=new Map(),parts={outputs:0,counts:0,timing:0,widgets:0,missing:0};
    const segments=[];
    let pos=0;
    for(const {a,b,value,part,index} of edits){
      ensure(a>=pos&&b>=a&&b<=raw.length,"boundary");
      const delta=bytes(raw.slice(a,b))-bytes(value);
      parts[part]+=delta;
      if(index>=0){
        if(!rows.has(index))rows.set(index,{cell:index+1,outputs:0,changes:[],savedBytes:0});
        const row=rows.get(index);
        row.changes.push(part);
        row.savedBytes+=delta;
        if(part==="outputs")row.outputs=doc.cells[index].outputs.length;
      }
      segments.push(raw.slice(pos,a),value);
      pos=b;
    }
    segments.push(raw.slice(pos));
    const text=segments.join(""),afterBytes=bytes(text);
    ensure(afterBytes<=limits.bytes,"limit");
    const widgetState=!!doc.metadata&&Object.hasOwn(doc.metadata,"widgets");
    if(widgetState)delete doc.metadata.widgets;
    let codeCells=0,outputBlocks=0,attachments=0;
    for(const cell of doc.cells){
      if(object(cell.attachments)&&Object.keys(cell.attachments).length)attachments++;
      if(cell.cell_type!=="code")continue;
      codeCells++;
      outputBlocks+=cell.outputs?.length||0;
      cell.outputs=[];
      cell.execution_count=null;
      if(cell.metadata)delete cell.metadata.execution;
    }
    // Check the byte ledger and a separate object-level transform.
    ensure(Object.values(parts).reduce((a,b)=>a+b,0)===beforeBytes-afterBytes,"boundary");
    const checked=parse(text);
    ensure(JSON.stringify(doc)===JSON.stringify(checked),"boundary");
    // Adding missing fields can push a borderline document beyond the value
    // budget. Refuse any result that we cannot read back and clean again.
    if(parts.missing)ensure(editsFor(text,checked).length===0,"boundary");
    const summary={format:"notebook-clean-review/1",cells:doc.cells.length,codeCells,
      changedCells:rows.size,outputBlocks,widgetState,attachments,beforeBytes,afterBytes,
      changed:edits.length>0,parts,rows:[...rows.values()]};
    return {text,summary};
  }

  // Ignore only JSON whitespace outside strings and the leading BOM. Do
  // not conflate two numeric spellings, normalize source, or reorder keys.
  function compact(raw){
    const pieces=[];
    let i=raw.startsWith("\uFEFF")?1:0,start=i;
    while(i<raw.length){
      if(raw[i]==='"'){i=endString(raw,i);continue;}
      if(!blank(raw[i])){i++;continue;}
      if(i>start)pieces.push(raw.slice(start,i));
      while(blank(raw[i]))i++;
      start=i;
    }
    pieces.push(raw.slice(start));
    return pieces.join("");
  }
  function verify(draft,copy){
    const candidate=prepare(copy);
    const a=parse(draft.text),b=parse(copy);
    const kind=candidate.summary.changed?"remaining":draft.text===copy?"exact":
      compact(draft.text)===compact(copy)?"whitespace":"different";
    const sourceCells=[],typeCells=[],idCells=[];
    for(let i=0;i<Math.max(a.cells.length,b.cells.length);i++){
      const x=a.cells[i],y=b.cells[i];
      if(!x||!y||source(x)!==source(y))sourceCells.push(i+1);
      if(!x||!y||x.cell_type!==y.cell_type)typeCells.push(i+1);
      if(!x||!y||JSON.stringify(x.id)!==JSON.stringify(y.id))idCells.push(i+1);
    }
    return {kind,bytes:candidate.summary.beforeBytes,sourceCells,typeCells,idCells,
      dirtyCells:candidate.summary.changedCells,widgetState:candidate.summary.widgetState};
  }
  // Reuse the notebook envelope and duplicate-key checks for order review.
  // No output removal or serialization on this read-only path.
  function orderedInput(raw){
    ensure(typeof raw==="string");
    ensure(raw.length<=limits.bytes&&bytes(raw)<=limits.bytes,"limit");
    const doc=parse(raw),counters={invalid:new Set(),result:false};
    editsFor(raw,doc,counters);
    return {doc,invalidCounters:counters.invalid,invalidResult:counters.result};
  }
  return Object.freeze({prepare,verify,decode,limits,CleanError,orderedInput});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=CleanReview;
