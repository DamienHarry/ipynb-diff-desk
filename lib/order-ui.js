"use strict";
// Keep only parsed order evidence for the lifetime of a comparison side.
// A strict order parse may fail even if the source diff is usable. In
// that case the diff works as before and the shortcut stays unavailable.
const comparisonOrder=new WeakMap();
async function deskBook(raw,name,key=outputKey,cancel=()=>false){
  const book=await readForReview(raw,name,key,cancel);
  if(cancel())throw Error("cancelled");
  try{
    const input=NotebookOrder.read(raw);
    for(const row of input.rows)row.source="";
    comparisonOrder.set(book.cells,input);
  }catch(error){
    if(!(error instanceof CleanReview.CleanError))throw error;
  }
  return book;
}
function orderRoute(){
  return /^#(order|points|tax|fresh)(-zh)?$/.exec(location.hash);
}
function setupOrder(){
  const O=NotebookOrder;
  const names=["order","points","tax","fresh"];
  const buttons=["oFare","oPoints","oTax","oFresh"];
  const files=["fare-saved","points","tax","fare-fresh"];
  const data=JSON.parse($("orderExamples").textContent);
  const words={
    tab:["Run order","执行顺序"],
    inspectA:["Run order A","检查 A 的顺序"],inspectB:["Run order B","检查 B 的顺序"],
    heading:["Would a fresh run agree?","从头算一遍，结果还一样吗？"],
    intro:["Inspect a saved notebook without starting a kernel. Try a case below or drop one .ipynb file.","不用启动内核，核对笔记本保存的结果。选一个案例，或拖入一份 .ipynb 文件。"],
    open:["Open notebook","打开笔记本"],reset:["Reset all","全部清空"],
    fare:["Same total","总额没变"],points:["Two histories","两种过程"],tax:["Out of order","顺序颠倒"],fresh:["Fresh run","从头运行"],
    download:["Save example","下载示例"],pair:["Compare the fare files","对比两份费用文件"],
    replace:["Replace comparison with fare files","用费用示例替换当前对比"],
    emptyState:["Choose an example above or drop one .ipynb file here.","选择上面的示例，或把一份 .ipynb 文件拖到这里。"],
    single:["Open just one notebook for order review.","执行顺序检查一次只读一份文件。"],
    invalid:["Could not read this notebook. Use UTF-8 and nbformat 4.","无法读取这份笔记本，请使用 UTF-8 和 nbformat 4。"],
    limit:["This notebook exceeds a size, depth or value limit. See the limits below.","笔记本超过大小、层级或数据项限制。请查看下方的限制说明。"],
    duplicateKey:["Duplicate JSON key. The notebook was not loaded.","JSON 键重复，已停止读取。"],
    reading:["Reading one notebook on this device…","正在本机读取笔记本…"],
    evidence:["Which outputs matter?","哪些输出能区分这几种过程？"],
    toggle:["Use the checkboxes to change the evidence. Fresh values always use the full notebook in file order.","勾选要用作证据的输出。重算列始终按文件顺序从头计算。"],
    check:["Use","采用"],saved:["Saved","已保存"],again:["Fresh","重算"],delta:["Fresh − saved","重算差额"],
    all:["Use all","全部采用"],total:["Total only","只看总额"],last:["Last only","只看末项"],
    produced:["Output","输出"],before:["Earlier steps","上一步组"],after:["Later steps","下一步组"],
    prev:["Previous cells","上一组单元格"],next:["Next cells","下一组单元格"],
    prevPath:["Previous","上一种"],nextPath:["Next","下一种"],path:["History","过程"],go:["Go","跳转"],
    badRank:["Enter a history number within the displayed range.","请输入范围内的过程编号。"],
    repeat:["Extra run","补算"],fixed:["Recorded","已记录"],unused:["Gap left idle","留空"],
    read:["Reads","读取"],write:["Writes","写入"],
    noChange:["No effect on the modeled values.","本步不改变模型中的数值。"],
    noOp:["No modeled cell","未计入任何单元格"],
    omit:["If we skip just this step","只跳过这一步会怎样？"],
    probe:["What would separate these histories?","怎样区分这两种过程？"],
    original:["Restore start","恢复初值"],
    integer:["Use a signed integer without leading zeros. Every intermediate result must stay within 100 digits.","请输入不带前导零的整数。所有中间结果都要在 100 位以内。"],
    undefined:["A name is unavailable or a divisor is zero at this input.","这个输入使某步缺少变量或除数为零。"],
    probeCaution:["This changes one starting value on two fixed paths. It cannot identify the original path.","只在两条固定路径上试改一个初始值。试算无法证明过去实际走了哪条路径。"],
    recorded:["Recorded counters in file order","文件顺序与执行编号"],
    counterHelp:["C is the 1-based position including text cells. # is the last saved execution counter. Each badge says how often a cell appears in the longest strictly increasing sequences. A skipped counter does not prove a rerun.","C 是文件中的位置，从 1 开始，包括文本格。# 是最后一次保存的执行编号。标签表示一格出现在多少条最长严格递增序列中。编号有空缺不能证明某格被重复执行。"],
    every:["All","每条都有"],some:["Some","部分有"],none:["None","都没有"],missingBadge:["Uncounted","无编号"],
    why:["Why the arithmetic model stopped","为什么没有继续试算"],
    language:["A Python kernel is not explicitly and consistently identified. Counter analysis works across languages.","内核信息没有一致标明 Python。仍可检查各种语言的执行顺序。"],
    counter:["An execution counter is not a positive safe integer written in plain decimal.","执行编号不是用普通十进制写出的安全正整数。"],
    missing:["A code cell has no recorded counter.","有代码格未记录执行编号。"],
    duplicate:["Two cells share the same counter. A restart can cause this.","执行编号重复，重启内核就可能造成这种情况。"],
    resultCounter:["An output counter is invalid or disagrees with its cell.","输出编号无效，或与所在格的执行编号不一致。"],
    error:["At least one cell saved an error.","有单元格保存了错误信息。"],
    output:["A saved result is missing or outside the single-integer format.","缺少保存结果，或格式超出单个整数的范围。"],
    size:["The arithmetic model is limited to 180 steps, 8 missing counters and small integer cells.","整数模型最多分析 180 步、8 个空缺和小型整数运算格。"],
    syntax:["Only short integer assignments and a final integer expression or print are modeled.","模型仅支持简短的整数赋值，最后可写一个整数表达式或 print。"],
    empty:["No code cells with a counter, source or saved output were found.","没有找到可检查的代码格。"],
    private:["The JSON includes counts only. Review them before sharing.","JSON 仅含统计数字，分享前请先核对。"],json:["Save counts","导出统计"],
    privacy:["Local analysis only. No Python execution, network requests or persistent file storage.","只在本机分析，不运行 Python，不发送网络请求，不持久保存导入文件。"],
    guide:["Method and examples","方法与案例"],help:["Assumptions and limits","假设与限制"],
    model:["For arithmetic, assume one empty Python session, unchanged cells and only successful executions. Each recorded counter fixes that cell’s final execution. A missing counter either has no modeled effect or runs a cell whose final appearance is still ahead.","整数模型假设从空白 Python 会话开始，代码没有修改，每次执行都成功。保存的编号固定了每格的最后一次执行。空缺可留空，或填入之后还会执行的格。"],
    limits:["Use UTF-8 nbformat 4, up to 12 MiB and 2,500 cells. Integer expressions can use names, signs, parentheses, +, −, *, // and %. No modules, rich results, floats, arbitrary calls or hidden kernel state. Resource limits stop the search without a verdict.","文件采用 UTF-8 和 nbformat 4，最多 12 MiB、2,500 格。整数表达式可使用变量、正负号、括号、加减乘、整除与取余。不处理模块、富输出、浮点数、任意函数调用或隐藏内核状态。达到资源上限时停止搜索，不作推断。"],
    holes:["Only selected outputs constrain a final appearance. Compatible counts include every allowed filling. Minimum histories use the fewest extra cell runs in gaps. A missing counter left idle counts once, however it occurred.","只用选中的输出约束最后一次执行。相容数统计所有允许的填法。最少补算的过程在空缺中额外执行的格数最少。留空只算一种，无法分辨现实中它的成因。"],
    real:["Edits, restarted kernels, external inputs and deleted cells can explain the same evidence. Inspect trusted code before restarting and running it yourself.","修改过的源码、重启过的内核、外部输入及已删除的格都可能产生相同记录。自行重启和运行前，请先审查代码并确认可信。"]
  };
  const L=(en,cn)=>zh?cn:en;
  const t=k=>L(...words[k]);
  const put=(id,text)=>{$(id).textContent=text;};
  const show=(id,yes)=>{$(id).hidden=!yes;};
  const pressed=(node,yes)=>node.setAttribute("aria-pressed",String(!!yes));
  const note=(tag,txt,cls="")=>el(tag,cls,txt);
  const cell=pos=>"C"+pos;
  const display=v=>v==null?"—":String(v);
  const pageSize=12,trackSize=20;
  let active=false,sample=-1,source=null,report=null,epoch=0,busy=false,problem="";
  let index=0n,step=1,offset=0,track=0,current=null,seed="",routeName="",routeHash="";
  let needsExample=!!orderRoute(),linked=-1;
  function resetSelection(){
    index=0n;offset=0;track=0;step=1;current=null;seed="";
    if(!report)return;
    const input=report.input;
    current=(input.rows.find(r=>r.repeated||r.backwards||input.order.membership.get(r.pos)?.role==="none")||input.rows[0])?.pos;
    track=Math.floor(Math.max(0,input.rows.findIndex(r=>r.pos===current))/trackSize)*trackSize;
    if(report.status!=="found")return;
    const gap=report.found.slots.find(s=>s.fixed===null);
    const changed=report.fresh.changed[0];
    step=gap?.step||input.rows.find(r=>r.pos===current&&r.backwards)?.counter||
      input.rows.find(r=>r.pos===changed)?.counter||1;
    offset=Math.floor((step-1)/pageSize)*pageSize;
    const p=O.parameter(report);
    if(p)seed=String(p.value+1n);
  }
  function clear(){
    epoch++;source=null;report=null;sample=-1;linked=-1;problem="";busy=false;needsExample=false;
    resetSelection();$("oHelp").open=false;
    render();
  }
  function present(input,id,side=-1){
    report=O.analyze(input);
    source=input;sample=id;linked=side;busy=false;problem="";
    resetSelection();render();
  }
  function accept(raw,id){present(O.read(raw),id);}
  function specimen(id){
    epoch++;accept(data[id],id);
  }
  async function load(files){
    const id=++epoch;
    source=null;report=null;sample=-1;linked=-1;problem="";busy=true;resetSelection();render();
    try{
      if(files.length!==1)throw new CleanReview.CleanError("single");
      const f=files[0];
      if(f.size>CleanReview.limits.bytes)throw new CleanReview.CleanError("limit");
      const bytes=await f.arrayBuffer();
      if(id!==epoch||!active)return;
      accept(CleanReview.decode(bytes),-1);
    }catch(e){
      if(id!==epoch)return;
      problem=e.code==="duplicate"?"duplicateKey":["single","limit"].includes(e.code)?e.code:"invalid";
      busy=false;source=null;report=null;render();
    }
  }

  function metric(value,label){
    const node=el("div");
    node.append(note("b",value),note("span",label));$("oMetrics").append(node);
  }
  function headline(){
    const {status,fresh,found:h}=report;
    const table=source.timeline;
    const used=report.checked,total=source.observations.length;
    const statusText=sample>=0?files[sample]+".ipynb":linked<0?L("Local notebook","本机文件"):
      L("Comparison ","对比文件 ")+(linked?"B":"A");
    put("oKicker",statusText+"  /  "+L(table.cells+" cells · "+table.code+" code",table.cells+" 格 · "+table.code+" 个代码格"));
    $("oMetrics").replaceChildren();
    let label,description,caution;
    if(status==="review"){
      label=L("Check the counters","先核对执行编号");
      description=L("The saved counters are still useful when the arithmetic model cannot read a notebook.",
        "这份笔记本超出了整数模型的范围，仍可核对已保存的执行顺序。");
      metric(table.recorded,L("With counters","有编号"));
      metric(table.duplicates,L("Duplicate uses","重复编号"));
      metric(table.unseen,L("Missing steps","空缺步数"));
      caution=L("Counters can reveal conflicts in file order. They cannot establish whether a result is current.",
        "编号可以提示文件顺序中的冲突，无法据此判断保存的结果是否最新。");
    }else if(status==="bounded"){
      label=L("Search limit reached","搜索达到上限");
      description=L("The remaining histories are unknown. Try a smaller notebook.","没有完成所有搜索，暂时无法判断。可尝试更小的笔记本。");
      caution=L("No partial path count is reported.","未报告不完整的过程数量。");
    }else{
      if(status==="impossible"){
        label=L("No history fits this selection","没有过程能同时符合这些条件");
        description=L("All paths stop by step "+h.step+" · "+cell(h.cell)+". Review the saved output, edited source and assumptions.",
          "到第 "+h.step+" 步（"+cell(h.cell)+"）时，所有候选过程都无法继续。请核对保存的输出、代码改动和模型假设。");
      }else{
        const n=h.minimum;
        label=n===0?
          L("No extra run is needed","无需补算就能解释所选输出"):
          L("At least "+n+" extra "+(n===1?"run is":"runs are")+" needed","至少需要补算 "+n+" 次");
        if(!total)label=L("No saved integers to test","没有可核对的整数输出");
        else if(!used)label=L("No output constraints selected","尚未选用任何输出");
        if(fresh.run.error)description=L("File order stops at "+cell(fresh.run.pos)+". Inspect the selected history below.",
          "按文件顺序试算会停在 "+cell(fresh.run.pos)+"，可查看下方相容的执行过程。");
        else if(!total)description=L("This only checks whether the cells can be evaluated in the modeled order.",
          "这里只能核对模型能否按该顺序计算这些单元格。");
        else if(sample===0){
          description=L("The total stays at 200. A fresh pass moves 20 from the charge to the reserve.",
            "总额仍是 200。按文件顺序重算，费用少了 20，余额多了 20。");
        }else if(sample===1){
          description=L("The saved result is 60. File order gives 40. What happened at step #2?",
            "保存的是 60，按文件顺序只能得到 40。第 2 步可能发生了什么？");
        }else if(sample===2){
          description=L("C2 sets the new rate after C4 has shown the tax. File order changes both amounts.",
            "C4 已经显示税额，C2 才更新税率。按文件顺序重算，两项金额都会改变。");
        }else if(fresh.changed.length){
          description=L("A fresh pass changes "+fresh.changed.length+" of "+total+" saved results.",
            "按文件顺序重算，"+total+" 项已保存输出中有 "+fresh.changed.length+" 项不同。");
        }else description=L("Every saved integer agrees with file order.","按文件顺序重算，所有已保存整数都一致。");
      }
      metric(h.total,L("Compatible","相容过程"));
      metric(h.ways,L("At minimum","最少补算的过程"));
      metric(used+"/"+total,L("Evidence used","采用输出"));
      caution=L("Assume unchanged code, an empty session and successful runs. This tests possible histories only.",
        "假设代码没有改动、从空白会话开始、每次执行都成功。这里展示的是可能的过程，无法还原真实历史。");
      if(!report.all)caution=L("Only selected outputs constrain the search. ","只有选中的输出参与推断。")+caution;
    }
    put("oVerdict",label);put("oDescription",description);put("oCaution",caution);
    put("oLive",label+" · "+$("oMetrics").innerText);
    show("oSteps",status==="found");
  }
  function cellsTable(headers){
    const table=el("table","oTable"),row=table.createTHead().insertRow();
    for(const name of headers){
      const th=note("th",name);th.scope="col";row.append(th);
    }
    return table;
  }
  function recheck(selected,focus=""){
    const top=$("oValues").scrollTop;
    report=O.analyze(source,selected);
    resetSelection();render();
    $("oValues").scrollTop=top;
    if(focus&&$(focus))$(focus).focus({preventScroll:true});
  }
  function evidence(){
    const list=cellsTable([t("check"),t("saved"),t("again"),t("delta")]);
    const data=list.createTBody();
    const {run,changed}=report.fresh;
    for(const row of source.rows){
      if(row.saved===null)continue;
      const id="evidence"+row.pos;
      const tr=data.insertRow(),label=el("label"),pick=el("input");
      pick.type="checkbox";pick.id=id;pick.checked=report.observed.has(row.pos);
      if(!pick.checked)tr.className="oOff";
      pick.onchange=()=>{
        const next=new Set(report.observed);
        if(pick.checked)next.add(row.pos);else next.delete(row.pos);
        recheck(next,id);
      };
      label.append(pick,note("span",cell(row.pos)));tr.insertCell().append(label);
      const fresh=run.outputs.get(row.pos);
      tr.insertCell().textContent=display(row.saved);tr.insertCell().textContent=display(fresh);
      const last=tr.insertCell();
      if(fresh===undefined)last.textContent="—";
      else{
        const delta=fresh-row.saved;
        last.textContent=(delta>0n?"+":"")+String(delta);
        last.className=delta===0n?"oEqual":"oDelta";
      }
    }
    $("oValues").replaceChildren(list);
    const total=source.observations.length;
    put("oSelected",report.checked+" / "+total);
    $("oAll").disabled=report.all;
    put("oLast",sample===0||sample===3?t("total"):t("last"));
    show("oLast",total>1);
    $("oLast").disabled=report.checked===1&&report.observed.has(source.observations.at(-1));
    put("oCoverage",L(changed.length+" changed on a fresh pass","重算有 "+changed.length+" 项不同"));
    const hint=run.error?
      L("File order stops at "+cell(run.pos)+(run.error==="zero"?" on division by zero.":" on an undefined name."),
        "按文件顺序试算到 "+cell(run.pos)+(run.error==="zero"?" 时出现除零。":" 时遇到了未定义的变量。")):
      sample===0?L("Try only the total. Then include either amount to test whether step #3 can stay idle.",
        "试试只看总额，再加入任一笔明细，观察第 3 步还能否留空。"):
      sample===1&&report.checked?L("Both minimum histories give 60. Try a different starting value to test how they differ.",
        "两种过程都能算出 60。试着换一个初值，看两种算法的差别。"):"";
    put("oFreshHint",hint);show("oFreshHint",!!hint);
  }

  function inspect(w){
    const h=report.found,details=$("oDetails");
    const slot=h.slots[step-1],item=w.run.trace[step-1],pos=item.pos;
    const gap=!slot.fixed;
    $("oInspector").classList.toggle("isGap",gap);
    put("oFocus",L("Step #"+step,"第 "+step+" 步")+(pos?" · "+cell(pos):""));
    put("oKind",t(!gap?"fixed":pos?"repeat":"unused"));
    usePicker(h);
    details.replaceChildren();
    const line=(key,value)=>{
      const div=el("div");
      div.append(note("span",t(key)),note("code",value));details.append(div);
    };
    if(!pos){
      put("oAction",t("noOp"));
      details.append(note("p",t("noChange"),"oHelp"));
    }else{
      const row=source.rows.find(r=>r.pos===pos);
      put("oAction",sample>=0?row.source:L("Position "+pos+"  /  saved as #"+row.counter,
        "第 "+pos+" 格  /  记录编号 #"+row.counter));
      if(item.reads.length)line("read",item.reads.map(r=>r.name+" = "+r.value).join("  ·  "));
      for(const c of item.changes)line("write",c.name+"   "+(c.was===null?"":c.was+" → ")+c.value);
      if(item.output!==null)line("produced",String(item.output));
    }
    let noteText;
    if(!gap)noteText=L("The counter fixes this cell’s last run. Earlier runs can still fit in a gap.",
      "保存的编号固定了本格的最后一次执行。它仍可能在更早的空缺中运行过。");
    else if(slot.choices.size===1){
      noteText=pos?L("Every minimum history uses "+cell(pos)+" here. Its saved counter belongs to a later run.",
        "所有补算次数最少的过程都在这里执行 "+cell(pos)+"。文件中记录的是它后来那次执行的编号。"):
        L("Every minimum history can leave this step idle. Other histories may give the same evidence.",
          "所有补算次数最少的过程都把此步留空。还有可能有别的过程符合相同证据。");
    }else{
      const options=[...slot.choices].map(([p,n])=>(p?cell(p):t("unused"))+" × "+n);
      noteText=L("Choices in minimum histories · ","补算次数最少的过程在此步的选择 · ")+options.join("  /  ");
    }
    put("oChoice",noteText);
    show("oOmit",gap&&!!pos);
    const output=$("oFallout");
    output.replaceChildren();
    if(gap&&pos){
      const omitted=O.omit(report,step,index);
      if(omitted.error){
        output.textContent=omitted.error==="bound"?
          L("An intermediate result exceeds the digit limit.","有中间结果超过位数上限。"):
          L("The path would stop at step #"+omitted.step+" · "+cell(omitted.pos)+".",
            "会在第 "+omitted.step+" 步（"+cell(omitted.pos)+"）停下。");
      }else{
        for(const {pos,before,after,selected} of omitted.changes){
          const value=cell(pos)+"   "+before+" → "+after;
          output.append(note("code",value+(selected?"":L(" (withheld)","（未选用）"))));
        }
      }
    }
    const p=O.parameter(report);
    show("oProbe",!!p&&source.observations.length>0);
    if(p&&source.observations.length){
      put("oSeedName",p.name+" =");$("oSeed").value=seed;
      drawProbe();
    }
  }
  function drawProbe(){
    const other=(index+1n)%report.found.ways;
    const result=O.probe(report,seed,index,other),holder=$("oResult");
    holder.replaceChildren();
    const field=$("oSeed");
    field.setAttribute("aria-invalid",String(!!result.error));
    if(result.error){holder.append(note("p",t(result.error)));return;}
    const table=cellsTable([t("produced"),t("path")+" "+(index+1n),t("path")+" "+(other+1n)]);
    const body=table.createTBody();
    for(const {pos,left,right} of result.rows){
      const tr=body.insertRow();
      tr.insertCell().textContent=cell(pos);
      tr.insertCell().textContent=display(left);
      const end=tr.insertCell();end.textContent=display(right);
      if(left!==right)end.className="oDelta";
    }
    const message=result.distinct?L("At this input their results differ.","这个初值能把两种过程区分开。"):
      L("These two histories still agree on all saved positions.","两种过程在所有保存输出的位置上仍然相同。");
    holder.append(table,note("p",message));
  }
  function usePicker(h){
    show("oPathPicker",h.ways>1n);
    $("oRank").value=String(index+1n);
    put("oRankMax","/ "+h.ways);
    $("oPrevPath").disabled=index===0n;
    $("oNextPath").disabled=index===h.ways-1n;
    show("oRankNote",false);
  }
  function pickPath(value){
    if(!/^[1-9][0-9]{0,29}$/.test(value)||BigInt(value)>report.found.ways){
      put("oRankNote",t("badRank"));show("oRankNote",true);return;
    }
    index=BigInt(value)-1n;
    drawSteps();put("oLive",t("path")+" "+(index+1n)+" · "+$("oFocus").textContent);
  }
  function drawSteps(focus=false){
    const h=report.found,w=O.witness(report,index);
    const max=w.path.length,end=Math.min(max,offset+pageSize);
    const bar=$("oStrip");
    bar.replaceChildren();
    for(let k=offset;k<end;k++){
      const slot=h.slots[k],pos=w.path[k];
      const gap=!slot.fixed;
      const key=gap&&!pos?"unused":gap?"repeat":"fixed";
      const n=k+1;
      const btn=el("button",gap?"oGap":"");
      btn.id="oStep"+n;
      const id=pos?cell(pos):"—";
      btn.append(note("span","#"+n+(gap?" *":"")),note("b",id));
      btn.title=t(key);
      btn.append(note("span",t(key),"oHidden"));
      pressed(btn,n===step);
      btn.onclick=()=>{step=n;drawSteps(true);};
      bar.append(btn);
    }
    show("oStepPager",max>pageSize);
    put("oRange",offset+1+"–"+end+" / "+max);
    $("oEarlier").disabled=offset===0;$("oLater").disabled=end===max;
    put("oLegend",L("# step  ·  C cell in file  ·  * missing counter  ·  Select a step to inspect it",
      "# 执行编号  ·  C 文件中的位置  ·  * 缺失编号  ·  点选步骤查看计算"));
    inspect(w);
    if(focus)$("oStep"+step).focus({preventScroll:true});
  }
  function recorded(focus=false){
    const {timeline:tall,rows,order,gaps}=source;
    const facts=$("oFacts"),bar=$("oTrack");
    facts.replaceChildren();bar.replaceChildren();
    put("oRecordedMeta",L(tall.recorded+" recorded · "+tall.missing+" missing · "+tall.invalid+" invalid",
      "已记录 "+tall.recorded+" · 无编号 "+tall.missing+" · 无效 "+tall.invalid));
    if(tall.recorded){
      facts.append(note("p",L(
        "Keep "+order.length+" of "+tall.recorded+" counters in strictly increasing order. There "+
          (order.ways===1n?"is one longest sequence.":"are "+order.ways+" longest sequences."),
        tall.recorded+" 个编号中，最多保留 "+order.length+" 个就能按文件顺序严格递增。这样的最长序列有 "+order.ways+" 条。")));
    }
    const missing=gaps.slice(0,10).map(g=>g.to===g.from?"#"+g.from:"#"+g.from+"–"+g.to);
    const gapText=missing.length?"  ·  "+missing.join(", ")+(gaps.length>10?" …":""):"";
    facts.append(note("p",L(tall.unseen+" skipped counter values · "+tall.reversals+" drops · "+tall.duplicates+" repeats",
      "编号空缺 "+tall.unseen+" 个 · 逆序 "+tall.reversals+" 处 · 重复 "+tall.duplicates+" 次")+gapText,"oHelp"));
    const end=Math.min(rows.length,track+trackSize);
    for(const row of rows.slice(track,end)){
      const data=order.membership.get(row.pos),role=data?.role||"missingBadge";
      const cls={every:"oEvery",some:"oSome",none:"oNone",missingBadge:"oMissing"}[role];
      const btn=el("button",cls),counter=row.counter===null?"—":"#"+row.counter;
      btn.id="oCell"+row.pos;
      pressed(btn,current===row.pos);
      btn.append(note("span",cell(row.pos)),note("b",counter),note("span",t(role)));
      btn.onclick=()=>{current=row.pos;recorded(true);};bar.append(btn);
    }
    show("oTrackPager",rows.length>trackSize);
    put("oTrackRange",track+1+"–"+end+" / "+rows.length);
    $("oPrevTrack").disabled=track===0;$("oNextTrack").disabled=end===rows.length;
    const row=rows.find(r=>r.pos===current);
    let summary="";
    if(row){
      const conflicts=O.conflicts(rows,current);
      summary=cell(current)+"  ·  ";
      if(row.counter===null)summary+=L("No usable execution counter.","没有可用的执行编号。");
      else{
        const count=order.membership.get(row.pos).ways;
        summary+=L(order.ways===1n?(count===1n?"In the only longest sequence. ":"Outside the longest sequence. "):
          "In "+count+" of "+order.ways+" longest sequences. ",
          "在 "+order.ways+" 条最长序列中出现 "+count+" 次。");
        summary+=conflicts.length?
          L("Conflicts with ","与这些格的编号冲突  ")+conflicts.slice(0,25).map(cell).join(", ")+(conflicts.length>25?" …":""):
          L("No counter conflicts.","没有编号冲突。");
      }
      if(row.hasError)summary+=L(" Saved error."," 保存了错误。");
    }
    put("oConflict",summary);
    if(focus&&row)$("oCell"+row.pos).focus({preventScroll:true});
  }

  function render(){
    for(const node of document.querySelectorAll("[data-o]"))node.textContent=t(node.dataset.o);
    show("orderPane",active);
    pressed($("toOrder"),active);
    buttons.forEach((id,k)=>pressed($(id),k===sample));
    show("oDownload",sample>=0);
    show("oPair",sample===0||sample===3);
    put("oPair",t(!demo&&books.some(Boolean)?"replace":"pair"));
    for(const k of [0,1])pressed($("oSide"+k),linked===k);
    show("oNotice",busy||!!problem);
    put("oNotice",busy?t("reading"):problem?t(problem):"");
    show("oEmpty",!report&&!busy);show("oResults",!!report&&!busy);
    $("oCounts").disabled=!report||busy;
    $("oDownload").disabled=sample<0||busy;$("oPair").disabled=sample<0||busy;
    for(const id of ["oMetrics","oKicker","oVerdict","oDescription","oStrip","oLive","oFocus","oKind",
      "oChoice","oAction","oDetails","oFallout","oValues","oSeedName","oResult","oProblems","oFacts","oTrack","oConflict"]){
      $(id).replaceChildren();
    }
    $("oSeed").value="";$("oRank").value="";
    show("oProbe",false);show("oOmit",false);
    if(!report)return;
    const found=report.status==="found",hasData=!!report.fresh&&source.observations.length>0;
    headline();
    show("oWarnings",report.status==="review");
    for(const [key,pos] of source.problems){
      $("oProblems").append(note("li",(pos?cell(pos)+" · ":"")+t(key)));
    }
    show("oEvidence",hasData);
    show("oColumns",found||hasData);
    $("oColumns").classList.toggle("one",!found||!hasData);
    show("oInspector",found);
    if(hasData)evidence();
    if(found)drawSteps();
    recorded();
  }
  function route(){
    const next=orderRoute();
    if(next&&active&&routeHash===next[0])return;
    const prior=active;
    active=!!next;
    if(active){
      resetRequests();
      if($("modal").open)$("modal").close();
      routeHash=next[0];
      const target=next[1];
      const replace=target!==routeName;
      routeName=target;
      if(next[2]&&!zh){zh=true;paint();cleaning.paint();}
      if(replace)specimen(names.indexOf(target));else render();
    }else{
      if(prior&&busy)clear();
      if(prior)epoch++;
      render();
      if(prior&&needsExample&&location.hash!=="#clean"&&!books.some(Boolean))example();
      if(prior)needsExample=false;
    }
  }
  function chooseSample(k){
    const key=names[k];
    const hash="#"+key+(zh?"-zh":"");
    if(active&&key===routeName)specimen(k);
    else{location.hash=hash;route();}
  }
  async function comparePair(){
    if(!active||busy||![0,3].includes(sample))return;
    const ticket=++epoch;
    const pair=await Promise.all([0,3].map(k=>deskBook(data[k],files[k]+".ipynb")));
    if(ticket!==epoch||!active)return;
    resetRequests();books=pair;demo=false;needsExample=false;
    $("toCompare").click();recompute();
    $("saved").open=true;$("toCompare").focus();
  }
  function fromComparison(side){
    const parsed=comparisonOrder.get(books[side]?.cells);
    if(!parsed||pending.some(Boolean))return;
    if(!active)$("toOrder").click();
    epoch++;present(parsed,-1,side);
    $("toOrder").focus();window.scrollTo(0,0);
  }
  function refreshLinks(){
    for(const k of [0,1]){
      const ready=comparisonOrder.has(books[k]?.cells);
      show("oSide"+k,ready);show("runSide"+k,ready);
      $("runSide"+k).disabled=$("oSide"+k).disabled=pending.some(Boolean);
    }
    if(linked!==-1){
      const k=books.findIndex(b=>comparisonOrder.get(b?.cells)===source);
      if(k<0)clear();
      else if(linked!==k){linked=k;render();}
    }
  }
  for(const k of [0,1]){
    $("runSide"+k).onclick=$("oSide"+k).onclick=()=>fromComparison(k);
  }
  $("toOrder").onclick=()=>{
    if(active)return;
    location.hash=(routeName||"order")+(zh?"-zh":"");route();
  };
  buttons.forEach((id,i)=>{$(id).onclick=()=>chooseSample(i);});
  $("orderPick").onclick=()=>$("orderFile").click();
  $("orderFile").onchange=e=>{
    const files=Array.from(e.target.files);e.target.value="";
    if(files.length)load(files);
  };
  $("orderReset").onclick=()=>{
    resetRequests();books=[null,null];demo=false;cleaning.clear();clear();recompute();
  };
  $("oPair").onclick=comparePair;
  $("oCounts").onclick=()=>{
    if(!report||busy)return;
    save(JSON.stringify(O.summary(report),null,2)+"\n","application/json","notebook-order.json");
  };
  $("oDownload").onclick=()=>{
    if(sample>=0&&!busy)save(data[sample],"application/x-ipynb+json",files[sample]+".ipynb");
  };
  $("oEarlier").onclick=()=>{offset=Math.max(0,offset-pageSize);step=offset+1;drawSteps();};
  $("oLater").onclick=()=>{offset+=pageSize;step=offset+1;drawSteps();};
  $("oPrevPath").onclick=()=>pickPath(String(index));
  $("oNextPath").onclick=()=>pickPath(String(index+2n));
  $("oGoPath").onclick=()=>pickPath($("oRank").value);
  $("oRank").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();$("oGoPath").click();}};
  $("oSeed").oninput=e=>{seed=e.target.value;drawProbe();};
  $("oSeedReset").onclick=()=>{
    seed=String(O.parameter(report).value);$("oSeed").value=seed;drawProbe();
  };
  $("oPrevTrack").onclick=()=>{track=Math.max(0,track-trackSize);current=source.rows[track].pos;recorded();};
  $("oNextTrack").onclick=()=>{track+=trackSize;current=source.rows[track].pos;recorded();};
  $("oAll").onclick=()=>recheck(source.observations);
  $("oLast").onclick=()=>recheck(source.observations.slice(-1));
  window.addEventListener("hashchange",route);
  route();refreshLinks();
  return {refreshLinks,get active(){return active;},paint:render,drop:e=>load(Array.from(e.dataTransfer.files)),clear};
}
