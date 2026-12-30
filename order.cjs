#!/usr/bin/env node
"use strict";
// Only fixed labels and aggregate counters go to stdout. Keep even a
// failed filename off stderr so the CLI can check synthetic CI examples.
const {createReadStream}=require("node:fs");
const {decode,limits}=require("./lib/clean.cjs");
const order=require("./lib/order.cjs");
const usage=[
  "Usage: node order.cjs [--check | --check-order] <notebook.ipynb|->",
  "Reads one saved notebook without executing it. Use - for stdin.",
  "--check-order  Require complete, ordered, consecutive execution counters.",
  "--check        Also require modeled outputs to match a clean arithmetic run.",
  "Exit 1 for a failed check, 2 for usage and input errors."
].join("\n")+"\n";

async function main(args){
  if(args.length===1&&["--help","-h"].includes(args[0])){process.stdout.write(usage);return 0;}
  const files=args.filter(s=>!s.startsWith("-")||s==="-");
  const flags=args.filter(s=>s.startsWith("-")&&s!=="-");
  if(files.length!==1||flags.length>1||flags.some(s=>!["--check","--check-order"].includes(s))){
    process.stderr.write(usage);return 2;
  }
  const chunks=[];
  let bytes=0;
  for await(const b of files[0]==="-"?process.stdin:createReadStream(files[0])){
    bytes+=b.length;
    if(bytes>limits.bytes)throw Error("size");
    chunks.push(b);
  }
  const input=order.read(decode(Buffer.concat(chunks)));
  const report=order.analyze(input);
  process.stdout.write(JSON.stringify(order.summary(report),null,2)+"\n");
  if(!flags.length)return 0;
  const passed=flags[0]==="--check-order"?order.ordered(input):order.check(report);
  return passed?0:1;
}
main(process.argv.slice(2)).then(code=>{process.exitCode=code;},()=>{
  process.stderr.write("Cannot read this notebook. Check nbformat 4, UTF-8, duplicate keys and the 12 MiB limit.\n");
  process.exitCode=2;
});
