/* Notebook Diff Desk · MIT · no raw output is retained after the local review. */
function setupCleanup(){
  const labels={
    diff:["Compare","对比"],clean:["Clean & verify","清理与核对"],
    title:["What did the cleanup change?","清理后，哪些内容变了？"],
    subtitle:["Clear execution state. Check a second copy against the expected result.","清除执行状态，核对另一份副本是否只改了该改的内容。"],
    original:["Original notebook","清理前"],candidate:["Copy to check · optional","待核对副本 · 可选"],
    open:["Open original","打开原件"],verify:["Check a copy","核对副本"],sample:["Load example","载入示例"],
    reset:["Clear both views","清空两个视图"],rail:["Bytes removed by category","各项移除的字节"],example:["EXAMPLE","示例"],
    sampleStory:["Two copies have the same size. Only one keeps the code.","两份副本大小相同，只有一份保留了原代码。"],
    right:["Expected copy","预期副本"],wrong:["One digit changed","改了一个数字"],
    empty:["Open one notebook to clean it, or drop a pair here with the original first.","打开一本笔记本生成清理版，或把两份文件一起拖到这里，原件在前。"],
    planned:["Clean copy of A","A 的清理版"],download:["Save clean .ipynb","保存清理版 .ipynb"],
    counts:["Save counts","导出统计"],impact:["Cells changed by cleanup","清理涉及的单元格"],
    check:["Does B match?","B 与预期相同吗？"],
    preserved:["Review code, text, attachments and custom metadata before sharing. They stay in the cleaned notebook.","清理版仍保留代码、文本、附件和自定义元数据。请在分享前检查这些内容。"],
    privacy:["Runs locally. The counts file omits source, output values, paths, IDs and metadata.","在本机处理。统计不含源码、输出值、路径、单元格 ID 或元数据内容。"],
    git:["Clean staged notebooks","清理 Git 暂存区中的笔记本"],help:["What is checked?","核对范围"],
    use:["The download always comes from A. Each code cell loses outputs, execution counts and execution timing. Notebook widget state is removed. Missing output or count fields are added. The byte breakdown includes punctuation and formatting around removed fields.",
      "下载始终以 A 为准。清空代码单元的输出、执行计数和计时信息，移除笔记本的小组件状态，同时补齐缺少的输出或计数字段。字节数包括移除字段时涉及的分隔符与空白。"],
    limits:["Use UTF-8 nbformat 4 files, up to 12 MiB each, 2,500 cells, 4 million source characters, 500,000 values and depth 80. Duplicate keys and non-finite numbers stop cleanup. This check does not validate the full Jupyter schema.",
      "使用 UTF-8 编码的 nbformat 4 文件，每份最多 12 MiB、2,500 个单元格、400 万源码字符、50 万个值，嵌套深度上限 80。遇到重复键或非有限数值时停止。不校验完整 Jupyter 格式。"],
    discipline:["Byte equality includes the UTF-8 marker and line endings. The whitespace check ignores only that leading marker and JSON whitespace outside strings. Source, type and ID checks use cell positions. Compare opens the pair for a separate review with cell matching.",
      "完全一致要求 UTF-8 文件头和换行也相同。空白核对只忽略开头的 UTF-8 标记与字符串外的 JSON 空白。源码、类型和 ID 按单元格位置核对。「对比」可另用单元格匹配方式查看两份文件。"],
    outputs:["Outputs","输出"],countsPart:["Execution counts","执行计数"],timing:["Cell timing","单元格计时"],
    widgets:["Widget state","小组件状态"],missing:["Added fields","补齐字段"],kept:["Retained bytes","保留部分"],
    previous:["Previous","上一页"],next:["Next","下一页"],choose:["Choose a file","请选择文件"],
    reading:["Reading locally…","本机读取中…"],same:["No size change","大小不变"],none:["No code cells need edits.","无需改动代码单元。"],
    idle:["Optional","可选"],review:["Review","需要复核"],match:["Match","内容一致"],spacing:["Formatting","格式差异"],
    absent:["Check a cleaned notebook","核对已清理的笔记本"],
    unavailable:["Could not check B","未能核对 B"],
    retry:["Choose a different copy. A and its download are unchanged.","请重新选择待核对的副本。A 和可下载的清理版仍然保留。"],
    waiting:["Choose a second file to check it. You can already compare A with its generated copy.","可选择第二份文件核对，也可以直接对比 A 和自动生成的清理版。"],
    equal:["Byte for byte, identical","逐字节完全一致"],
    checked:["B matches the expected cleanup of A, including formatting. This does not guarantee the contents are safe to share.","B 与 A 的预期清理版完全相同，包括格式。分享前仍需检查保留下来的内容。"],
    spaced:["Only formatting differs","只有格式不同"],
    whitespace:["The only differences are JSON whitespace outside strings or a leading UTF-8 marker. Token spelling and order match.","差异仅限于字符串外的 JSON 空白或开头的 UTF-8 标记。各项写法和排列顺序一致。"],
    sameSize:["Same size, different source","大小相同，源码变了"],
    edited:["Source changed in B","B 的源码有变化"],other:["Other differences remain","仍有其他差异"],
    rest:["Execution state remains","仍有执行状态"],
    reviewText:["Inspect B before committing. Downloads always use A.","提交前请检查 B。下载的清理版始终来自 A。"],
    more:["Review metadata, attachments, cell order and token spelling. Object order and number representation count as differences.",
      "请检查元数据、附件、单元格顺序和原始写法。键顺序和数字表示方式也会计入差异。"],
    source:["Source","源码"],type:["Cell type","单元格类型"],id:["Cell ID","单元格 ID"],
    compare:["Compare A and B","对比 A 和 B"],pair:["Compare A with clean copy","对比 A 和清理版"],
    replace:["Replace comparison with A and B","用 A 和 B 替换当前对比"],
    replacePair:["Replace comparison with A and its clean copy","用 A 和清理版替换当前对比"],
    inputName:["Original","原件"],copyName:["Candidate","待核对副本"],
    cleanName:["Generated clean copy","生成的清理版"],data:["Choose one file or a pair with A first.","请选择一份文件或一对文件，A 在前。"],
    invalid:["Choose a UTF-8 nbformat 4 notebook with valid cells and metadata.","请选择包含有效单元格和元数据的 UTF-8 nbformat 4 笔记本。"],
    duplicate:["Duplicate JSON key. Cleanup stopped to avoid silently discarding data.","JSON 存在重复键。为防丢失数据，已停止清理。"],
    limit:["Notebook exceeds a size, source, value or depth limit. See the checks below.","笔记本超过大小、源码、字段数或嵌套上限。详见下方核对范围。"],
    number:["A numeric value is outside the supported range.","存在超出支持范围的数字。"],
    boundary:["The two cleanup checks disagreed. No download was created.","两种清理检查结果不一致，已停用下载。"]
  };
  const L=key=>labels[key][+zh];
  const n=value=>value.toLocaleString(zh?"zh-CN":"en-US");
  const size=value=>n(value)+(zh?" 字节":" B");
  const delta=value=>(value>0?"−":value<0?"+":"")+size(Math.abs(value));
  const set=(id,value)=>{$(id).textContent=value;};
  const data=JSON.parse($("cleanExamples").textContent);
  let active=false,epoch=0,loading=false,started=false,problem="";
  let draft=null,verification=null,original=null,copy=null;
  let sample="",page=0,offerComparison=location.hash==="#clean";
  const perPage=8;
  function blank(){
    epoch++;loading=false;problem="";sample="";
    draft=verification=original=copy=null;page=0;
    $("cleanHelp").open=false;
  }
  function assigned(){
    return !!draft&&!!original;
  }
  async function handle(files,target="original",example=""){
    const checking=target==="copy";
    if(checking&&(!assigned()||loading))return;
    if(!checking)blank();
    verification=null;copy=null;sample="";
    const serial=++epoch;
    const cancelled=()=>serial!==epoch;
    loading=true;problem="";render();
    try{
      if(!example&&(!files.length||files.length>(checking?1:2)))throw new CleanReview.CleanError("data");
      const read=async f=>{
        if(f.size>CleanReview.limits.bytes)throw new CleanReview.CleanError("limit");
        return CleanReview.decode(await f.arrayBuffer());
      };
      let item=draft,first=original;
      if(!checking){
        const text=example?data[0]:await read(files[0]);
        if(cancelled())return;
        item=CleanReview.prepare(text);
        first=await readForReview(text,"",outputKey,cancelled);
        if(cancelled())return;
      }
      const candidate=checking||example||files.length===2;
      const compared=example?(example==="wrong"?data[1]:data[2]):candidate?await read(files.at(-1)):item.text;
      if(cancelled())return;
      const check=candidate?CleanReview.verify(item,compared):null;
      const second=await readForReview(compared,"",outputKey,cancelled);
      if(cancelled())return;
      draft=item;original=first;copy=second;verification=check;sample=example;
    }catch(e){
      if(cancelled())return;
      if(!checking)draft=original=null;
      problem=e instanceof CleanReview.CleanError?e.code:"invalid";
      verification=copy=null;
    }finally{
      if(!cancelled()){loading=false;render();}
    }
  }

  function figures(){
    const s=draft.summary,amount=s.beforeBytes-s.afterBytes;
    set("cleanDelta",amount?delta(amount):L("same"));
    const equation=$("cleanEquation");
    equation.replaceChildren(el("span",null,size(s.beforeBytes)),el("span","goArrow","→"),el("strong",null,size(s.afterBytes)));
    const rail=$("byteRail"),parts=$("itemSizes");
    rail.replaceChildren();parts.replaceChildren();
    const total=Object.values(s.parts).reduce((a,b)=>a+Math.max(0,b),0);
    for(const [part,value] of Object.entries(s.parts)){
      if(part==="missing"&&!value)continue;
      if(value>0){
        const seg=el("i",part);seg.style.width=(100*value/total)+"%";rail.append(seg);
      }
      const line=el("div","itemSize "+part);
      let label=L(part==="counts"?"countsPart":part);
      if(part==="outputs")label+=" · "+n(s.outputBlocks);
      line.append(el("span",null,label),el("b",null,delta(value)));
      parts.append(line);
    }
    rail.hidden=$("railTitle").hidden=!total;
    const title=zh?n(s.attachments)+" 个单元格保留附件":
      n(s.attachments)+(s.attachments===1?" cell retains attachments":" cells retain attachments");
    set("retainTitle",title);
  }

  function outcome(){
    const v=verification;
    let tone="idle",headline="absent",explain="waiting";
    if(problem){tone="review";headline="unavailable";explain="retry";}
    if(v){
      tone="review";headline="other";explain="more";
      if(v.kind==="exact"){tone="match";headline="equal";explain="checked";}
      else if(v.kind==="whitespace"){tone="spacing";headline="spaced";explain="whitespace";}
      else if(v.sourceCells.length){
        headline=v.bytes===draft.summary.afterBytes?"sameSize":"edited";explain="reviewText";
      }else if(v.kind==="remaining"){headline="rest";explain="reviewText";}
    }
    $("verifyPanel").dataset.tone=tone;
    set("verifyStatus",L(tone));
    set("copyTitle",L(headline));
    set("copyExplanation",L(explain));
    const detail=$("copyChanges");
    detail.replaceChildren();
    if(v){
      for(const [field,value] of [["source",v.sourceCells],["type",v.typeCells],["id",v.idCells]]){
        if(!value.length)continue;
        const tags=value.slice(0,4).map(id=>"#"+n(id)).join(", ");
        detail.append(el("span",null,L(field)+" · "+tags+(value.length>4?" …":"")));
      }
      if(v.kind==="remaining")detail.append(el("span",null,L("rest")));
    }
    set("compareCopy",L(!demo&&books.some(Boolean)?(v?"replace":"replacePair"):v?"compare":"pair"));
    $("compareCopy").disabled=loading||!copy||pending.some(Boolean);
  }

  function impact(){
    const box=$("impactRows"),s=draft.summary;
    box.replaceChildren();
    set("impactTotal",n(s.changedCells)+" / "+n(s.codeCells));
    if(!s.rows.length)box.append(el("p","emptyNote",L("none")));
    for(const entry of s.rows.slice(page,page+perPage)){
      const line=el("div","changeRow");
      const label=entry.changes.map(part=>L(part==="counts"?"countsPart":part)).join(" · ");
      line.append(el("b",null,"#"+n(entry.cell)),el("span",null,label),el("span",null,delta(entry.savedBytes)));
      box.append(line);
    }
    $("impactPager").hidden=s.rows.length<=perPage;
    const end=Math.min(s.rows.length,page+perPage);
    set("impactPage",n(page+1)+"–"+n(end)+" / "+n(s.rows.length));
    $("impactBack").disabled=page===0;
    $("impactNext").disabled=end>=s.rows.length;
  }

  function render(){
    for(const node of document.querySelectorAll("[data-c]"))node.textContent=L(node.dataset.c);
    const ready=assigned();
    $("toCompare").setAttribute("aria-pressed",String(!active&&!orderRoute()));
    $("toCleanup").setAttribute("aria-pressed",String(active));
    $("diffPane").hidden=active||!!orderRoute();
    $("cleanPane").hidden=!active;
    $("cleanDemoBar").hidden=!sample;
    $("testWrong").setAttribute("aria-pressed",String(sample==="wrong"));
    $("testRight").setAttribute("aria-pressed",String(sample==="right"));
    $("cleanNotice").hidden=!problem&&!loading;
    set("cleanNotice",loading?L("reading"):problem?L(problem):"");
    $("cleanGrid").hidden=!ready||loading;
    $("cleanEmpty").hidden=ready||loading;
    $("getClean").disabled=$("cleanCounts").disabled=loading||!ready;
    $("verifyPick").disabled=loading||!ready;
    $("cleanReset").disabled=!loading&&!ready&&!problem&&!books.some(Boolean);
    set("cleanInputCount",ready?size(draft.summary.beforeBytes):L("choose"));
    set("copyInputCount",verification?size(verification.bytes):L("choose"));
    if(ready&&!loading){figures();outcome();impact();}
    else for(const id of ["cleanDelta","cleanEquation","itemSizes","retainTitle","byteRail","copyChanges",
      "copyTitle","copyExplanation","verifyStatus","impactRows","impactTotal","impactPage"])$(id).replaceChildren();
  }

  function route(){
    const next=location.hash==="#clean";
    if(active===next){render();return;}
    if($("modal").open)$("modal").close();
    if(next)resetRequests();
    if(!next&&loading)blank();
    active=next;render();
    if(active&&!started){started=true;handle([],"original","wrong");}
    if(!active&&!orderRoute()&&offerComparison&&!books.some(Boolean))example();
    if(!active)offerComparison=false;
  }
  function change(next){
    location.hash=next?"clean":"compare";
    route();
  }
  $("toCompare").onclick=()=>change(false);
  $("toCleanup").onclick=()=>change(true);
  window.addEventListener("hashchange",route);
  $("cleanPick").onclick=()=>$("cleanFile").click();
  $("verifyPick").onclick=()=>$("verifyFile").click();
  for(const [id,target] of [["cleanFile","original"],["verifyFile","copy"]]){
    $(id).onchange=e=>{
      const files=Array.from(e.target.files);
      e.target.value="";
      if(files.length)handle(files,target);
    };
  }
  for(const id of ["cleanBox","copyBox"]){
    $(id).ondragover=e=>{e.preventDefault();$(id).classList.add("active");};
    $(id).ondragleave=()=>$(id).classList.remove("active");
  }
  function drop(e){
    for(const id of ["cleanBox","copyBox"])$(id).classList.remove("active");
    const files=Array.from(e.dataTransfer.files);
    const second=assigned()&&files.length===1&&e.target.closest("#copyBox");
    handle(files,second?"copy":"original");
  }
  $("testRight").onclick=()=>handle([],"original","right");
  $("testWrong").onclick=$("cleanDemo").onclick=()=>handle([],"original","wrong");
  function clear(){offerComparison=false;started=true;blank();render();}
  $("cleanReset").onclick=()=>{resetRequests();books=[null,null];demo=false;recompute();clear();ordering.clear();};
  $("getClean").onclick=()=>{
    if(assigned()&&!loading)save(draft.text,"application/x-ipynb+json","clean.ipynb");
  };
  $("cleanCounts").onclick=()=>{
    if(!assigned()||loading)return;
    const data={...draft.summary,verification};
    save(JSON.stringify(data,null,2)+"\n","application/json","cleanup-review.json");
  };
  $("impactBack").onclick=()=>{page=Math.max(0,page-perPage);impact();};
  $("impactNext").onclick=()=>{page+=perPage;impact();};
  $("compareCopy").onclick=()=>{
    if(!assigned()||!copy||loading)return;
    resetRequests();
    const pair=[{...original,name:L("inputName")},{...copy,name:L(verification?"copyName":"cleanName")}];
    demo=false;books=pair;
    change(false);recompute();
    if(result.every(p=>p.status==="same")&&ledger.counts.total)$("saved").open=true;
    $("toCompare").focus();
  };
  route();
  return {get active(){return active;},paint:render,drop,clear};
}
