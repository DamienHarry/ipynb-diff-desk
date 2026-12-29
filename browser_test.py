"""Optional cross-engine smoke tests with only the two checked-in synthetic notebooks."""
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent
ORIGIN = "https://notebook-diff.test/"
EXAMPLES = [ROOT / "examples" / name for name in ("river.ipynb", "river-revised.ipynb")]


def compare(a, b, fmt="json"):
    return subprocess.run(["node", str(ROOT/"outputs.cjs"), str(a), str(b), "--format", fmt],
                          check=True, stdout=subprocess.PIPE).stdout


def main():
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "webkit", "firefox"):
        raise ValueError("Unsupported engine")
    capture = os.getenv("CAPTURE_DOCS") == "1"
    expected = compare(*EXAMPLES)
    markdown = compare(*EXAMPLES, "md")
    errors = []
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper()+"_PATH") or None)
        for lang in ("en", "zh"):
            c = browser.new_context(locale=lang+"-"+("US" if lang=="en" else "CN"),
                                    offline=engine=="chromium", accept_downloads=True,
                                    viewport={"width":1260,"height":990})
            def local(route):
                if route.request.url == ORIGIN:
                    route.fulfill(body=(ROOT/"index.html").read_bytes(), content_type="text/html; charset=UTF-8")
                else:
                    errors.append("Unexpected network request")
                    route.abort()
            c.route("**/*", local)
            p = c.new_page()
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.set_default_timeout(12000)
            p.goto(ORIGIN+"#outputs")
            get, click = p.locator, p.click

            def save(selector):
                with p.expect_download() as event:
                    click(selector)
                return event.value.path().read_bytes()

            expect(get("html")).to_have_attribute("lang",lang)
            expect(get("#savedBody")).to_be_visible()
            expect(get("#progress")).to_contain_text("0 / 4")
            assert get("#resultList .resItem").count()==4
            assert get("#resultFilters b").all_text_contents()==["4","2","1","1","1","0"]
            assert save("#resultJSON")==expected
            assert save("#resultMD")==markdown
            assert len(json.loads(save("#json"))["cells"])==8
            for w in (320,375,430,540,720,820,990,1260):
                p.set_viewport_size({"width":w,"height":990})
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), w
                for selector in ("#saved","#resultList","#resultFilters"):
                    assert get(selector).evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (w,selector)
            if capture:
                get("#saved").screenshot(path=ROOT/"docs"/("outputs-"+lang+".png"))
            click('[data-mode="unknown"]')
            expect(get("#resultList .resEmpty")).to_be_visible()
            click('[data-mode="sameSource"]')
            assert get("#resultList .resItem").count()==2
            click('[data-mode="newError"]')
            assert get("#resultList .resItem").count()==1
            assert save("#resultJSON")==expected
            click(".resItem")
            expect(get("#cellTitle")).to_have_text("A7 → B5")
            expect(get("#savedBody")).to_be_hidden()
            assert "assert series" in get("#diff").inner_text()
            click("#resReturn")
            expect(get("#savedBody")).to_be_visible()
            click('[data-mode="retained"]')
            click("#lang")
            expect(get('[data-mode="retained"]')).to_have_attribute("aria-pressed","true")
            click(".resItem")
            expect(get("#cellTitle")).to_have_text("A3 → B3")
            p.keyboard.press("r")
            expect(get("#progress")).to_contain_text("1 / 4")
            click("#resReturn")
            click("#lang")
            click("#swap")
            click("#savedHeading")
            assert save("#resultJSON")==compare(*reversed(EXAMPLES))
            click("#reset")
            assert get("#resultList").text_content()=="" and get("#resultJSON").is_disabled()
            assert not get("#saved").is_visible()
            for i,path in enumerate(EXAMPLES):
                get("#file"+str(i)).set_input_files(str(path))
            expect(get("#saved")).to_be_visible()
            click("#savedHeading")
            expect(get("#resultJSON")).to_be_enabled()
            assert save("#resultJSON")==expected
            click("#reset")
            secret = 'CELL_PRIVATE <img src="https://bad.invalid/secret"><script>throw 1</script>'
            def sample(i):
                return json.dumps({"nbformat":4,"metadata":{"widgets":{"X":"META_PRIVATE"}},"cells":[
                    {"id":"ID_PRIVATE_"+str(n),"cell_type":"code","source":"CODE_PRIVATE "+str(n),
                     "outputs":[{"output_type":"display_data","data":{"text/html":secret+str(i)}}]}
                    for n in range(81)]+[{"cell_type":"code","id":"bad","source":"bad()",
                                         "outputs":[{"output_type":"UNSUPPORTED_PRIVATE"}]}]})
            click("#paste0")
            get("#raw").fill(sample(0))
            click("#accept")
            expect(get("#raw")).to_have_value("")
            get("#file1").set_input_files({"name":"FILE_PRIVATE.ipynb","mimeType":"application/json","buffer":sample(1).encode()})
            expect(get("#saved")).to_be_visible()
            click("#savedHeading")
            expect(get(".resItem")).to_have_count(40)
            click("#resNext")
            assert get("#resultList .resPair b").first.inner_text()=="A41 → B41"
            click("#resNext")
            expect(get(".resItem")).to_have_count(2)
            click('[data-mode="unknown"]')
            expect(get(".resItem")).to_have_count(1)
            assert get("#resultDetails").is_visible()
            assert not get("#saved img,#diff img").count()
            assert "PRIVATE" not in get("#saved").inner_text() and "CELL_PRIVATE" not in get("body").text_content()
            for button in ("#offline","#md","#resultMD","#resultJSON"):
                data=save(button)
                assert b"_PRIVATE" not in data
                if button=="#resultJSON":
                    assert json.loads(data)["counts"]=={"total":82,"changed":81,"sameSource":81,"newError":0,
                                                        "retained":0,"cleared":0,"unknown":1}
            click("#reset")
            assert "PRIVATE" not in get("body").text_content()
            assert not p.evaluate("localStorage.length||sessionStorage.length")
            c.close()
            print(engine,lang,"outputs, matching, navigation, privacy, pagination, layout and CLI agreement OK",flush=True)
        browser.close()
    assert not errors,errors


if __name__=="__main__":
    main()
