/* A closed arithmetic grammar, independent of the host language and runtime.
 * The only operations are reads, integer writes, unary signs and + - * // %.
 * No code evaluation, object access, calls, imports or user-defined functions.
 */
"use strict";
const DeskArithmetic=(()=>{
  const reserved=new Set(("False None True and as assert async await break class continue def del elif "+
    "else except finally for from global if import in is lambda nonlocal not or pass raise return try "+
    "while with yield print In Out exit quit get_ipython").split(" "));
  const limits=Object.freeze({source:2400,statements:20,tokens:140,nesting:24,digits:100});
  class Unsupported extends Error{constructor(){super("syntax");}}
  class Bound extends Error{constructor(){super("bound");}}
  const ensure=ok=>{if(!ok)throw new Unsupported();};
  const limit=ok=>{if(!ok)throw new Bound();};
  const max=10n**BigInt(limits.digits);
  const integer=n=>{limit(n<max && n> -max);return n;};
  const name=s=>/^[a-zA-Z][a-zA-Z0-9_]*$/.test(s) && !reserved.has(s);
  const precedence=new Map([["+",1],["-",1],["*",2],["//",2],["%",2]]);
  function compile(source) {
    limit(source.length<=limits.source);
    ensure(!source.includes("\0"));
    const statements=[],names=new Set();
    let tokens=0,mode="none";
    function expression(text) {
      const parts=[],ops=[];
      const grammar=/[ \t]+|[a-zA-Z][a-zA-Z_0-9]*|[0-9]+|\/\/|[-+*%()]/y;
      while(grammar.lastIndex<text.length){
        const match=grammar.exec(text);
        ensure(match);
        if(/^[ \t]/.test(match[0]))continue;
        limit(++tokens<=limits.tokens);
        parts.push(match[0]);
      }
      let at=0;
      function read(min,depth) {
        limit(depth<=limits.nesting);
        const word=parts[at++];
        ensure(word!==undefined);
        if(word==="+"||word==="-"){
          read(3,depth+1);
          if(word==="-")ops.push({op:"neg"});
        }else if(word==="("){
          read(1,depth+1);ensure(parts[at++]===")");
        }else if(/^(?:0|[1-9][0-9]*)$/.test(word)){
          limit(word.length<=limits.digits);
          ops.push({op:"const",value:BigInt(word)});
        }else{
          ensure(name(word));names.add(word);ops.push({op:"load",name:word});
        }
        while(precedence.get(parts[at])>=min){
          const op=parts[at++];
          read(precedence.get(op)+1,depth+1);ops.push({op});
        }
      }
      read(1,0);ensure(at===parts.length);
      return ops;
    }
    const lines=source.replace(/\r\n?/g,"\n").split("\n");
    for(const [index,line] of lines.entries()){
      const body=line.split("#",1)[0].replace(/[ \t]+$/,"");
      if(!body)continue;
      ensure(!/^[ \t]/.test(body) && mode==="none" && !body.includes("\0"));
      limit(statements.length<limits.statements);
      const set=/^([a-zA-Z][a-zA-Z0-9_]*)[ \t]*(=|\+=|-=|\*=|\/\/=|%=)(.+)$/.exec(body);
      const print=/^print[ \t]*\((.*)\)$/.exec(body);
      const target=set?.[1]??null;
      if(target){ensure(name(target));names.add(target);}
      const ops=expression(set?set[3]:print?print[1]:body);
      if(!target)mode=print?"stdout":"display";
      if(set && set[2]!=="="){
        ops.unshift({op:"load",name:target});ops.push({op:set[2].slice(0,-1)});
      }
      statements.push({line:index+1,target,ops});
    }
    ensure(statements.length);
    return {statements,names,mode,tokens};
  }
  function binary(a,b,op) {
    if(op==="+")return integer(a+b);
    if(op==="-")return integer(a-b);
    if(op==="*")return integer(a*b);
    ensure(op==="//"||op==="%");
    if(!b)return null;
    // BigInt division truncates toward zero. Python rounds down, so its
    // remainder carries the divisor's sign when the signs differ.
    let q=a/b;
    if((a<0n)!==(b<0n) && a%b!==0n)q--;
    return op==="//"?q:a-q*b;
  }
  function apply(program,values,trace=false,seed=null){
    const env=new Map(values);
    const changes=[],reads=[],stack=[];
    let output=null;
    for(const {line,target,ops} of program.statements){
      for(const part of ops){
        if(part.op==="const")stack.push(part.value);
        else if(part.op==="load"){
          if(!env.has(part.name))return {error:"undefined",name:part.name,line};
          const value=env.get(part.name);
          if(trace)reads.push({line,name:part.name,value});
          stack.push(value);
        }else if(part.op==="neg")stack.push(-stack.pop());
        else{
          const b=stack.pop(),value=binary(stack.pop(),b,part.op);
          if(value===null)return {error:"zero",line};
          stack.push(value);
        }
      }
      ensure(stack.length===1);
      const value=stack.pop();
      if(target){
        const next=seed==null?value:integer(seed);
        if(trace)changes.push({line,name:target,was:env.get(target)??null,value:next});
        env.set(target,next);
      }else output=value;
    }
    return {env,output,changes,reads};
  }
  function constant(program){
    if(program.statements.length!==1)return null;
    const [{target,ops}]=program.statements;
    return target && ops.length===1 && ops[0].op==="const"?{name:target,value:ops[0].value}:null;
  }
  return Object.freeze({compile,apply,constant,limits,Unsupported,Bound,integer});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=DeskArithmetic;
