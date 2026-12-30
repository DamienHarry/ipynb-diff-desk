"""Optional in-memory checks of the standalone page. No server, kernel or real files."""
from pathlib import Path
import json
import os
import subprocess

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parent
URL = "https://notebook-order.test/"
HTML = (ROOT / "index.html").read_bytes()
NAMES = ["fare-saved", "points", "tax", "fare-fresh"]
DATA = [(ROOT / "examples" / "order" / (name + ".ipynb")).read_bytes() for name in NAMES]


def cli(raw):
    tool = subprocess.run(
        ["node", str(ROOT / "order.cjs"), "-"], input=raw, capture_output=True, check=True
    )
    return json.loads(tool.stdout)


def check(browser, engine, lang, reports):
    zh = lang == "zh"
    context = browser.new_context(
        locale="en-US", offline=engine == "chromium",
        viewport={"width": 1360, "height": 960}, accept_downloads=True,
    )
    errors = []

    def local(route):
        if route.request.url.split("#")[0] != URL:
            errors.append("Unexpected request")
            route.abort()
        else:
            route.fulfill(body=HTML, content_type="text/html;charset=utf-8")

    context.route("**/*", local)
    p = context.new_page()
    p.set_default_timeout(10000)
    p.on("pageerror", lambda error: errors.append(str(error)))
    get, click = p.locator, p.click

    def save(selector, name):
        with p.expect_download() as event:
            click(selector)
        item = event.value
        assert item.suggested_filename == name
        return item.path().read_bytes()

    def counts():
        raw = save("#oCounts", "notebook-order.json")
        assert b"PRIVATE" not in raw and b"987654321" not in raw
        return json.loads(raw)

    def upload(raw):
        p.set_input_files("#orderFile", {
            "name": "PRIVATE.ipynb", "mimeType": "application/json", "buffer": raw
        })
        expect(get("#oNotice")).to_be_hidden()
        expect(get("#oResults")).to_be_visible()

    def mode(button):
        expect(get(button)).to_have_attribute("aria-pressed", "true")
        assert get("#deskModes [aria-pressed=true]").count() == 1
        assert get("#orderPane:visible,#diffPane:visible,#cleanPane:visible").count() == 1

    def example(i):
        assert save("#oDownload", NAMES[i] + ".ipynb") == DATA[i]
        assert counts() == reports[i]

    def capture(case):
        if os.getenv("CAPTURE_DOCS") == "1":
            p.evaluate("window.scrollTo(0,0)")
            p.mouse.move(1, 1)
            p.screenshot(path=ROOT / "docs" / f"{case}-{lang}.png", full_page=True)

    p.goto(URL + ("#order-zh" if zh else "#order"))
    mode("#toOrder")
    expect(get("html")).to_have_attribute("lang", lang)
    expect(get("#oStep3")).to_have_attribute("aria-pressed", "true")
    assert get("#oStrip button").count() == 9
    expect(get("#oAction")).to_have_text("rate += 2")
    expect(get("#oDetails")).to_contain_text("12 → 14")
    expect(get("#oFallout")).to_contain_text("160 → 140")
    expect(get("#oFallout")).to_contain_text("40 → 60")
    assert get("#oValues tr input:checked").count() == 3
    capture("order")
    example(0)
    click("#oStep4")
    expect(get("#oDetails")).to_contain_text("14 → 16")
    expect(get("#oOmit")).to_be_hidden()
    click("#oLast")
    expect(get("#oStep3 b")).to_have_text("—")
    assert counts()["histories"] == {"compatible": "3", "optimal": "1", "minimum": 0, "forced": 0}
    click("#evidence5")
    expect(get("#oFallout")).to_contain_text("140")
    assert counts()["checked"] == 2
    click("#oAll")
    assert counts() == reports[0]
    click("#oPair")
    mode("#toCompare")
    expect(get("#savedBody")).to_be_visible()
    output = json.loads(save("#resultJSON", "notebook-outputs.json"))
    assert output["counts"]["sameSource"] == 2
    assert output["counts"]["changed"] == 2
    assert get("#oResults:visible").count() == 0
    click("#runSide0")
    mode("#toOrder")
    expect(get("#oSide0")).to_have_attribute("aria-pressed", "true")
    assert counts() == reports[0]
    click("#oSide1")
    expect(get("#oSide1")).to_have_attribute("aria-pressed", "true")
    assert counts() == reports[3]
    click("#toCompare")
    click("#swap")
    click("#toOrder")
    mode("#toOrder")
    expect(get("#oSide0")).to_have_attribute("aria-pressed", "true")
    assert counts() == reports[3]
    click("#toCompare")
    click("#example")
    expect(get("#name0")).to_contain_text("river")
    click("#toOrder")
    expect(get("#oResults")).to_be_hidden()
    click("#oPoints")
    expect(get("#oSeed")).to_have_value("11")
    assert get("#oResult tbody tr td").all_text_contents() == ["C4", "62", "64"]
    capture("points")
    example(1)
    click("#oNextPath")
    expect(get("#oAction")).to_have_text("points *= 2")
    assert get("#oResult tbody tr td").all_text_contents() == ["C4", "64", "62"]
    click("#oSeedReset")
    assert get("#oResult tbody tr td").all_text_contents() == ["C4", "60", "60"]
    get("#oSeed").fill("2+2")
    expect(get("#oSeed")).to_have_attribute("aria-invalid", "true")
    assert not get("#oResult table").count()
    get("#oSeed").fill("-1")
    assert get("#oResult tbody tr td").all_text_contents() == ["C4", "16", "38"]
    get("#oRank").fill("9007199254740993")
    click("#oGoPath")
    expect(get("#oRankNote")).to_be_visible()
    get("#oRank").fill("1")
    get("#oRank").press("Enter")
    expect(get("#oRankNote")).to_be_hidden()
    expect(get("#oAction")).to_have_text("points += 10")
    click("#lang")
    expect(get("#oSeed")).to_have_value("-1")
    assert counts() == reports[1]
    click("#lang")
    click("#oTax")
    example(2)
    expect(get("#oCell2")).to_have_attribute("aria-pressed", "true")
    expect(get("#oConflict")).to_contain_text("C3, C4")
    click("#oCell3")
    expect(get("#oConflict")).to_contain_text("C2")
    assert get("#oStrip button b").all_text_contents() == ["C1", "C3", "C4", "C2", "C5"]
    click("#oFresh")
    example(3)
    p.go_back()
    expect(get("#oTax")).to_have_attribute("aria-pressed", "true")
    p.go_forward()
    expect(get("#oFresh")).to_have_attribute("aria-pressed", "true")
    click("#toCleanup")
    mode("#toCleanup")
    click("#toOrder")
    mode("#toOrder")
    assert counts() == reports[3]

    doc = json.loads(DATA[1])
    doc["cells"][0]["source"] = "points = 10 # PRIVATE </script><img src=x>"
    for row in doc["cells"]:
        src = row["source"]
        row["source"] = "".join(src).replace("points", "PRIVATE_NAME")
        row["metadata"] = {"retained": "PRIVATE_DATA"}
    raw = json.dumps(doc).encode()
    upload(raw)
    assert counts() == reports[1]
    expect(get("#oDownload")).to_be_hidden()
    assert "PRIVATE_DATA" not in get("#orderPane").text_content()
    assert not get("#orderPane img").count()
    assert b"PRIVATE" not in save("#offline", "ipynb-diff-desk.html")
    click("#toCompare")
    mode("#toCompare")
    click("#toOrder")
    mode("#toOrder")
    expect(get("#oAction")).to_contain_text("#3")
    assert counts() == reports[1]

    doc["cells"][-1]["outputs"][0]["data"]["text/plain"] = "987654321"
    raw = json.dumps(doc).encode()
    upload(raw)
    assert counts()["status"] == "impossible"
    expect(get("#oInspector")).to_be_hidden()
    expect(get("#oProbe")).to_be_hidden()
    assert not get("#oDetails").text_content()
    click("#evidence4")
    assert counts()["status"] == "found"
    assert counts()["checked"] == 0
    doc["metadata"]["language_info"]["name"] = "R"
    raw = json.dumps(doc).encode()
    upload(raw)
    assert counts()["status"] == "review"
    expect(get("#oProblems")).to_be_visible()
    expect(get("#oEvidence")).to_be_hidden()
    assert "PRIVATE" not in get("#orderPane").text_content()
    assert "987654321" not in get("#orderPane").text_content()
    assert not get("#oValues").text_content()
    expect(get("#oCell2 b")).to_have_text("#3")
    for data in [b"{", b"\xff", b'{"cells":[],"cells":[],"nbformat":4}']:
        p.set_input_files("#orderFile", {"name": "f.ipynb", "buffer": data, "mimeType": "text/plain"})
        expect(get("#oResults")).to_be_hidden()
        expect(get("#oCounts")).to_be_disabled()
        expect(get("#oNotice")).to_be_visible()
        assert not get("#oTrack").text_content()
    click("#oFare")
    assert counts() == reports[0]

    def drop(*docs):
        p.evaluate("""texts=>{
          const target=document.querySelector('#oHeadline');
          const dt=new DataTransfer();
          texts.forEach((s,i)=>dt.items.add(new File([s],i+'.ipynb',{type:'application/json'})));
          target.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
        }""", [d.decode() for d in docs])
    drop(DATA[1], DATA[0])
    expect(get("#oNotice")).to_be_visible()
    expect(get("#oResults")).to_be_hidden()
    drop(DATA[0])
    expect(get("#oResults")).to_be_visible()
    assert counts() == reports[0]

    # Finish a slow read after switching cases. Its result must be discarded.
    p.evaluate("""()=>{
      const original=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=function(){
        const self=this;
        return new Promise(resolve=>{window.finishRead=()=>{
          File.prototype.arrayBuffer=original;
          resolve(original.call(self));
        }});
      };
    }""")
    drop(DATA[1])
    expect(get("#oCounts")).to_be_disabled()
    click("#oTax")
    p.evaluate("finishRead()")
    assert counts() == reports[2]

    # Path indices exceed 2**53. Check pagination, large unranking and reset.
    doc = json.loads(DATA[1])
    items = [{"source": "x=0", "execution_count": 1}]
    items += [{"source": "x+=1", "execution_count": i+10} for i in range(120)]
    items.append({"source": "x", "execution_count": 130, "outputs": [
        {"output_type": "execute_result", "execution_count": 130, "data": {"text/plain": "128"}}
    ]})
    doc["cells"] = [{"cell_type": "code", "outputs": [], **row} for row in items]
    upload(json.dumps(doc).encode())
    expect(get("#oRankMax")).to_contain_text(str(120**8))
    get("#oRank").fill(str(120**8))
    click("#oGoPath")
    expect(get("#oStep2 b")).to_have_text("C121")
    click("#oLater")
    expect(get("#oStep13")).to_have_attribute("aria-pressed", "true")
    click("#oEarlier")
    click("#oNextTrack")
    expect(get("#oCell21")).to_be_visible()
    click("#oPrevTrack")
    expect(get("#oCell1")).to_be_visible()
    assert not p.evaluate("localStorage.length || sessionStorage.length")
    click("#orderReset")
    expect(get("#oResults")).to_be_hidden()
    assert not get("#oValues").text_content() and not get("#oTrack").text_content()
    click("#toCompare")
    expect(get("#work")).to_be_hidden()
    click("#toCleanup")
    expect(get("#cleanGrid")).to_be_hidden()
    click("#toOrder")
    expect(get("#oResults")).to_be_hidden()
    click("#oPoints")
    mode("#toOrder")
    assert counts() == reports[1]
    assert not errors, errors
    context.close()
    print(engine, lang, "history selection, omission, counterfactual, comparison, privacy and reset OK", flush=True)


def main():
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "webkit", "firefox"):
        raise ValueError("Unknown engine")
    reports = list(map(cli, DATA))
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper()+"_PATH") or None)
        try:
            for lang in ("en", "zh"):
                check(browser, engine, lang, reports)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
