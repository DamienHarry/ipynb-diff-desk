"use strict";
// Keep the CLIs and standalone page on the same engines and synthetic notebooks.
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
const cleanData=["staged","wrong-clean","clean"].map(n=>read("examples/"+n+".ipynb"));
const orderData=["fare-saved","points","tax","fare-fresh"].map(n=>read("examples/order/"+n+".ipynb"));
const blocks=[
  ['<script type="application/json" id="orderExamples">',JSON.stringify(orderData).replaceAll("<","\\u003c")],
  ['<script id="orderMath">',"\n"+read("lib/arithmetic.cjs")],
  ['<script id="orderSpine">',"\n"+read("lib/order-spine.cjs")],
  ['<script id="orderHistory">',"\n"+read("lib/history.cjs")],
  ['<script id="orderEngine">',"\n"+read("lib/order.cjs")],
  ['<script id="orderApp">',"\n"+read("lib/order-ui.js")],
  ['<script type="application/json" id="cleanExamples">',JSON.stringify(cleanData).replaceAll("<","\\u003c")],
  ['<script id="cleanEngine">',"\n"+read("lib/clean.cjs")],
  ['<script id="cleanApp">',"\n"+read("lib/cleanup-ui.js")]
];
for(const [marker,data] of blocks){
  if(/<\/script/i.test(data))throw Error("Unexpected script ending");
  out=replace(out,marker,data);
}
for(const [open,close,asset] of [
  ["/* order styles */","/* end order styles */","lib/order.css"],
  ["<!-- order pane -->","<!-- end order pane -->","lib/order.html"],
  ["/* clean styles */","/* end clean styles */","lib/cleanup.css"],
  ["<!-- clean pane -->","<!-- end clean pane -->","lib/cleanup.html"]
]){
  const begin=out.indexOf(open),end=out.indexOf(close);
  if(begin<0||end<=begin||begin!==out.lastIndexOf(open)||end!==out.lastIndexOf(close))
    throw Error("Expected one "+open);
  out=out.slice(0,begin+open.length)+"\n"+read(asset)+out.slice(end);
}
if(process.argv.includes("--check")){
  if(page!==out)throw Error("Run node build.cjs to refresh the embedded engine and examples");
  console.log("Verified embedded engine and example notebooks.");
}else if(page!==out)fs.writeFileSync(file("index.html"),out);
