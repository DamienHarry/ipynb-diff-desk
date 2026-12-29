#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const {createHash}=require("node:crypto");
const {limits,readForReview,compare,outputLedger,outputMarkdown}=require("./lib/engine.cjs");
const help=[
  "Usage: node outputs.cjs before.ipynb after.ipynb [--format json|md] [--check errors|review|changes] [--no-guess]",
  "Reports group saved outputs without source, raw results, filenames, IDs or fingerprints.",
  "errors    Exit 1 when a saved error appears on a previously error-free or new cell.",
  "review    Also flag changed output on unchanged source and edited source retaining its old result.",
  "changes   Flag any conclusive saved output change, including clearing.",
  "Each check also exits 1 on uncomparable cells. Invalid input exits 2.",
  "Run without --check to report only. The default format is JSON."
].join("\n");
function options(args){
  const config={files:[],format:"json",check:null,guess:true},seen=new Set();
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(!arg.startsWith("-")){config.files.push(arg);continue;}
    if(seen.has(arg))throw Error("usage");
    seen.add(arg);
    if(arg==="--no-guess")config.guess=false;
    else if(arg==="--check"&&["errors","review","changes"].includes(args[i+1]))config.check=args[++i];
    else if(arg==="--format"&&["md","json"].includes(args[i+1]))config.format=args[++i];
    else throw Error("usage");
  }
  if(config.files.length!==2)throw Error("usage");
  return config;
}
function load(name){
  const stat=fs.statSync(name);
  if(!stat.isFile()||stat.size>limits.bytes)throw Error("input");
  const bytes=fs.readFileSync(name);
  if(bytes.length>limits.bytes)throw Error("input");
  return new TextDecoder("utf8",{fatal:true}).decode(bytes);
}
function blocked(counts,check){
  if(!check)return false;
  if(counts.unknown)return true;
  if(check==="changes")return counts.changed>0;
  return counts.newError>0||(check==="review"&&(counts.sameSource>0||counts.retained>0));
}
async function main(args){
  if(args.length===1&&args[0]==="--help"){console.log(help);return 0;}
  let config;
  try{config=options(args);}catch{console.error(help);return 2;}
  const key=blocks=>createHash("sha256").update(JSON.stringify(blocks)).digest();
  const books=[];
  for(const [i,path] of config.files.entries()){
    try{books.push(await readForReview(load(path),"",key));}
    catch{
      console.error((i===0?"Before":"After")+" input must be a readable UTF-8 format 4 notebook within the documented limits.");
      return 2;
    }
  }
  const ledger=outputLedger(compare(books[0].cells,books[1].cells,config.guess));
  process.stdout.write(config.format==="json"?JSON.stringify(ledger,null,2)+"\n":outputMarkdown(ledger));
  return blocked(ledger.counts,config.check)?1:0;
}
if(require.main===module)main(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch(()=>{
  console.error("Could not prepare the output review.");process.exitCode=2;
});
module.exports={blocked,options};
