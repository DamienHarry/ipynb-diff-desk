"""Check merge.html in an offline Playwright context, including saved files."""
from pathlib import Path
import json
import os
import subprocess

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "https://notebooks.test/merge.html"
NAME = "PRIVATE_PROJECT_FILE"
BAD = '<img src="https://example.invalid/image.png" onerror="alert(1)">'
TITLE = "PRIVATE_NOTE"
ID = "PRIVATE_ID"


def fixture():
    inputs = []
    for letter in ["base", "a", "b"]:
        raw = (ROOT / "examples" / "merge" / f"{letter}.ipynb").read_text(encoding="utf-8")
        obj = json.loads(raw)
        for c in obj["cells"]:
            if c["id"] == "question":
                c["source"] = [TITLE, BAD]
                c["id"] = ID
            if c["cell_type"] == "code":
                c["outputs"][0]["data"] = {"text/html": ["PRIVATE_OUTPUT", BAD]}
        inputs.append(json.dumps(obj))
    return inputs


def bundle(data):
    return subprocess.check_output(["node", "-e",
        "process.stdout.write(require('./lib/merge.cjs').open(JSON.parse(require('node:fs').readFileSync(0))).pack())"],
        input=json.dumps(data).encode(), cwd=ROOT)


def main():
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "firefox", "webkit"):
        raise ValueError("Unknown engine")
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper() + "_PATH") or None)
        issues = []
        source = (ROOT / "merge.html").read_bytes()
        ctx = browser.new_context(offline=engine == "chromium", accept_downloads=True, locale="zh-CN")
        ctx.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=source)
                  if r.request.url.split("#")[0] == URL else (issues.append("network"), r.abort())[-1])
        page = ctx.new_page()
        page.on("pageerror", lambda err: issues.append(str(err)))
        page.on("console", lambda m: issues.append(m.text) if m.type == "error" else None)
        page.on("dialog", lambda d: (issues.append("dialog"), d.dismiss()))
        page.set_default_timeout(8000)
        loc = page.locator
        click = page.click

        def fit():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

        def upload(selector, raw):
            with page.expect_file_chooser() as chosen:
                click(selector)
            chosen.value.set_files({"name": NAME + (".nbmerge.json" if selector == "#bundle" else ".ipynb"),
                                    "mimeType": "application/json",
                                    "buffer": raw.encode() if isinstance(raw, str) else raw})

        def download(selector="#save"):
            with page.expect_download() as event:
                click(selector)
            d = event.value
            assert d.suggested_filename == ("merged.ipynb" if selector == "#save" else "notebook-merge-report.json")
            data = d.path().read_bytes()
            d.delete()
            return data

        def merged():
            result = json.loads(download())
            assert result["nbformat"] == 4 and result["nbformat_minor"] == 5
            assert all(c.get("execution_count") is None and not c.get("outputs") for c in result["cells"])
            return result["cells"]

        def clean():
            assert all(word not in page.content() for word in [ID, TITLE, NAME, "PRIVATE_OUTPUT"])
            assert page.evaluate("[...document.querySelectorAll('input[type=file]')].every(x=>!x.files.length)")
            assert page.evaluate("localStorage.length === 0 && sessionStorage.length === 0")

        page.goto(URL + "#loop")
        expect(loc("html")).to_have_attribute("lang", "en")
        expect(loc("#kind")).to_have_text("Order loop")
        expect(loc("#flow button")).to_have_count(9)
        expect(loc("#flow path")).to_have_count(6)
        expect(loc("#proof li")).to_have_count(3)
        expect(loc("#save")).to_be_disabled()
        for w in [320, 360, 390, 680, 920, 991, 1100, 1380]:
            page.set_viewport_size({"width": w, "height": 950})
            fit()
        click("#preferB")
        expect(loc("#overrides li")).to_have_count(1)
        expect(loc("#overrides")).to_contain_text("From A")
        click("#lang")
        expect(loc("html")).to_have_attribute("lang", "zh")
        expect(loc("#preferB")).to_have_attribute("aria-pressed", "true")
        expect(loc("#save")).to_be_enabled()
        cells = merged()
        assert [c["id"] for c in cells] == ["question", "scope", "observations"]
        assert "No holiday" in cells[1]["source"][0] and "8" in cells[2]["source"][0]
        click("#custom")
        page.fill("#numbers", "C1 C1 C2")
        click("#apply")
        expect(loc("#orderError")).not_to_be_empty()
        expect(loc("#save")).to_be_disabled()
        page.fill("#numbers", "3 2 1")
        click("#apply")
        assert [c["id"] for c in merged()] == ["scope", "observations", "question"]
        page.select_option("#sample", "insert")
        expect(loc("#save")).to_be_disabled()
        click("#preferA")
        assert [c["id"] for c in merged()][1:3] == ["line", "unit"]
        click("#preferB")
        assert [c["id"] for c in merged()][1:3] == ["unit", "line"]
        page.select_option("#sample", "edit")
        expect(loc("#save")).to_be_disabled()
        click('#choose [data-branch="1"]')
        click("#unresolved")
        click('#choose [data-branch="2"]')
        expect(loc("#save")).to_be_enabled()
        assert len(merged()) == 3
        click("#choose button:last-child")
        expect(loc("#save")).to_be_disabled()
        click('#choose [data-branch="1"]')
        assert len(merged()) == 2
        expect(loc("#summary")).to_contain_text("删除 1")
        page.select_option("#sample", "ready")
        expect(loc("#save")).to_be_enabled()
        assert len(merged()) == 3

        click("#pick")
        expect(loc("#desk")).to_be_hidden()
        expect(loc("#compare")).to_be_disabled()
        inputs = fixture()
        for name, raw in zip(["#base", "#a", "#b"], inputs):
            upload(name, raw)
        click("#compare")
        expect(loc("#desk")).to_be_visible()
        loc('#flow button[data-n="1"]').first.click()
        expect(loc("#versions")).to_contain_text(TITLE)
        expect(loc("#versions img")).to_have_count(0)
        assert "PRIVATE_OUTPUT" not in page.content()
        click("#details summary")
        expect(loc("#raw")).to_contain_text(ID)
        click("#preferA")
        report = download("#report")
        assert not any(token.encode() in report for token in [ID, NAME, TITLE, "PRIVATE", "minutes"])
        assert json.loads(report)["review"]["reversed"] == 1
        assert merged()[1]["source"] == [TITLE, BAD]
        assert NAME not in page.url and TITLE not in page.url
        upload("#b", b"\xff")
        expect(loc("#desk")).to_be_hidden()
        click("#compare")
        expect(loc("#error")).not_to_be_empty()
        click("#clear")
        clean()
        upload("#bundle", b'{"format":"unsupported"}')
        expect(loc("#error")).not_to_be_empty()
        expect(loc("#desk")).to_be_hidden()
        click("#clear")
        page.set_viewport_size({"width": 320, "height": 800})
        upload("#bundle", bundle(inputs))
        expect(loc("#desk")).to_be_visible()
        expect(loc("#save")).to_be_disabled()
        fit()
        click("#preferB")
        assert merged()[0]["source"] == [TITLE, BAD]
        fit()
        click("#clear")
        clean()
        assert not issues, issues[:2]
        browser.close()
        print(engine, "passed 4 examples, 8 widths, JSON files, bundle, choices and private text")


if __name__ == "__main__":
    main()
