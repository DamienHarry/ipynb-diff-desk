"use strict";
// Keep the CLI and standalone page on the same engine and the same two synthetic notebooks.
const fs=require("node:fs");
const path=require("node:path");
const file=name=>path.join(__dirname,name);
const read=name=>fs.readFileSync(file(name),"utf8");
const page=read("index.html");
const engine=read("lib/engine.cjs");
const examples=["river.ipynb","river-revised.ipynb"].map(name=>JSON.parse(read("examples/"+name)));
const sample=JSON.stringify(examples).replaceAll("<","\\u003c");
if(/<\/script/i.test(engine))throw Error("Script element would be closed early");
function replace(text,open,data){
  const start=text.indexOf(open);
  const end=text.indexOf("</script>",start+open.length);
  if(start<0||end<0||text.lastIndexOf(open)!==start)throw Error("Expected one "+open);
  return text.slice(0,start+open.length)+data+text.slice(end);
}
let out=replace(page,'<script id="engine">',"\n"+engine);
out=replace(out,'<script type="application/json" id="river">',sample);
if(process.argv.includes("--check")){
  if(page!==out)throw Error("Run node build.cjs to refresh the embedded engine and examples");
  console.log("Verified embedded engine and example notebooks.");
}else if(page!==out)fs.writeFileSync(file("index.html"),out);
