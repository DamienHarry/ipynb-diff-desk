#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const review=require("./lib/clean.cjs");
const help=[
  "Usage: node verify-clean.cjs A.ipynb B.ipynb [--allow-whitespace]",
  "Check that B is the expected cleaned copy of A. Prints a counts-only JSON report.",
  "Exit 0 for an exact copy, 1 for a difference, 2 for invalid input.",
  "With --allow-whitespace, accept a changed UTF-8 marker or JSON whitespace",
  "outside strings. Token order and spelling must still match."
].join("\n");

function read(name){
  const fd=fs.openSync(name,fs.constants.O_RDONLY|(fs.constants.O_NONBLOCK||0));
  try{
    const stat=fs.fstatSync(fd);
    if(!stat.isFile()||stat.size>review.limits.bytes)throw Error("input");
    const bytes=Buffer.alloc(stat.size);
    let offset=0;
    while(offset<bytes.length){
      const n=fs.readSync(fd,bytes,offset,bytes.length-offset,null);
      if(!n)throw Error("input");
      offset+=n;
    }
    if(fs.readSync(fd,Buffer.alloc(1),0,1,null))throw Error("input");
    return review.decode(bytes);
  }finally{fs.closeSync(fd);}
}

function main(args){
  if(args.length===1&&args[0]==="--help"){console.log(help);return 0;}
  const files=[];
  let spaces=false,positional=false;
  for(const arg of args){
    if(!positional&&arg==="--"){positional=true;continue;}
    if(!positional&&arg==="--allow-whitespace"&&!spaces){spaces=true;continue;}
    if(!positional&&arg.startsWith("-")){console.error(help);return 2;}
    files.push(arg);
  }
  if(files.length!==2){console.error(help);return 2;}
  let draft,verification;
  try{
    draft=review.prepare(read(files[0]));
    verification=review.verify(draft,read(files[1]));
  }catch(e){
    const reason=e instanceof review.CleanError?e.code:"input";
    console.error("Cannot check the "+(draft?"candidate":"original")+" notebook ("+reason+"). Check UTF-8, JSON keys and size limits.");
    return 2;
  }
  process.stdout.write(JSON.stringify({...draft.summary,verification},null,2)+"\n");
  return verification.kind==="exact"||spaces&&verification.kind==="whitespace"?0:1;
}
if(require.main===module)process.exitCode=main(process.argv.slice(2));
