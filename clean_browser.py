"""Optional Playwright checks. Local HTML, numbered examples, no external sites."""

import json
import os
from pathlib import Path
import subprocess

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parent
URL = "https://notebook-clean.test/"
FILES = [ROOT / "examples" / (f + ".ipynb") for f in ("staged", "clean", "wrong-clean")]
A, RIGHT, WRONG = [f.read_bytes() for f in FILES]


def result(index, code):
    child = subprocess.run(
        ["node", str(ROOT / "verify-clean.cjs"), str(FILES[0]), str(FILES[index])],
        capture_output=True,
        timeout=10,
    )
    assert child.returncode == code and not child.stderr
    return child.stdout


def as_file(data):
    return {"name": "PRIVATE_PATH.ipynb", "mimeType": "application/json", "buffer": data}


def private(count):
    data = {
        "metadata": {"PRIVATE_META": 123, "widgets": {"id": "PRIVATE_WIDGET"}},
        "nbformat": 4,
        "cells": [
            {
                "cell_type": "code",
                "source": ["s = 'PRIVATE_CODE'\n", f"index = {i}"],
                "id": f"PRIVATE_ID_{i}",
                "outputs": [
                    {
                        "output_type": "display_data",
                        "data": {"text/html": "<img src='https://bad.invalid/PRIVATE_OUTPUT'>"},
                        "metadata": {},
                    }
                ],
                "metadata": {"execution": {"x": "PRIVATE_TIMING"}},
                "execution_count": i + 1,
            }
            for i in range(count)
        ],
    }
    return json.dumps(data, ensure_ascii=False).encode()


def check(browser, engine, lang, reports):
    zh = lang == "zh"
    context = browser.new_context(
        locale="zh-CN" if zh else "en-US",
        offline=engine == "chromium",
        viewport={"width": 1340, "height": 990},
        accept_downloads=True,
    )
    errors = []

    def local(route):
        if route.request.url != URL:
            errors.append("Unexpected request")
            route.abort()
        else:
            route.fulfill(
                body=(ROOT / "index.html").read_bytes(), content_type="text/html;charset=utf-8"
            )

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
        return save("#cleanCounts", "cleanup-review.json")

    def clean():
        return save("#getClean", "clean.ipynb")

    def load(data, other=None):
        files = [as_file(data)] if other is None else [as_file(data), as_file(other)]
        get("#cleanFile").set_input_files(files)
        expect(get("#cleanFile")).to_have_value("")

    def verify(data):
        get("#verifyFile").set_input_files(as_file(data))
        expect(get("#verifyFile")).to_have_value("")

    def tone(value):
        expect(get("#verifyPanel")).to_be_visible()
        expect(get("#verifyPanel")).to_have_attribute("data-tone", value)
        assert not get("#cleanNotice").is_visible() or value == "review"

    def empty():
        expect(get("#cleanEmpty")).to_be_visible()
        expect(get("#getClean")).to_be_disabled()
        expect(get("#verifyPick")).to_be_disabled()
        expect(get("#cleanCounts")).to_be_disabled()
        assert not get("#impactRows").text_content() and not get("#copyTitle").text_content()

    p.goto(URL + "#clean")
    expect(get("html")).to_have_attribute("lang", lang)
    expect(get("#toCleanup")).to_have_attribute("aria-pressed", "true")
    expect(get("#diffPane")).to_be_hidden()
    tone("review")
    expect(get("#copyTitle")).to_contain_text("大小相同" if zh else "Same size")
    expect(get("#copyChanges")).to_contain_text("#2")
    expect(get("#cleanDelta")).to_contain_text("−808")
    expect(get("#cleanEquation")).to_contain_text("1,369")
    assert get("#impactRows .changeRow").count() == 3
    assert get("#itemSizes b").all_text_contents()[1].startswith("+9")
    if os.getenv("CAPTURE_DOCS") == "1":
        p.screenshot(path=ROOT / "docs" / ("clean-" + lang + ".png"), full_page=True)
    assert counts() == reports[2]
    assert clean() == RIGHT and RIGHT != WRONG
    click("#testRight")
    tone("match")
    assert counts() == reports[1]
    click("#lang")
    tone("match")
    assert counts() == reports[1]
    click("#lang")
    click("#compareCopy")
    expect(get("#savedBody")).to_be_visible()
    assert get("#resultList .resItem").count() == 2
    assert json.loads(save("#resultJSON", "notebook-outputs.json"))["counts"]["cleared"] == 2
    click("#toCleanup")
    tone("match")
    click("#testWrong")
    tone("review")
    click("#compareCopy")
    expect(get("#cellTitle")).to_have_text("A2 → B2")
    expect(get("#savedBody")).to_be_hidden()
    source = get("#diff").inner_text()
    assert "gain = 2" in source and "gain = 3" in source, source
    review = get("#progress").text_content()
    click("#toCleanup")
    p.keyboard.press("r")
    p.keyboard.press("/")
    assert get("#progress").text_content() == review
    assert not get("#search").evaluate("e => document.activeElement === e")
    p.go_back()
    expect(get("#toCompare")).to_have_attribute("aria-pressed", "true")
    p.go_forward()
    tone("review")

    click("#cleanReset")
    empty()
    click("#toCompare")
    expect(get("#work")).to_be_hidden()
    click("#toCleanup")
    empty()
    load(A)
    tone("idle")
    assert not get("#cleanDemoBar").is_visible()
    assert clean() == RIGHT and json.loads(counts())["verification"] is None
    verify(RIGHT)
    tone("match")
    assert counts() == reports[1]
    verify(b"\xef\xbb\xbf\r\n" + RIGHT.replace(b"\n", b"\r\n"))
    tone("spacing")
    assert json.loads(counts())["verification"]["kind"] == "whitespace"
    verify(A)
    tone("review")
    assert counts() == reports[0]
    expect(get("#copyTitle")).to_contain_text("执行状态" if zh else "Execution state")
    verify(b'{"nbformat":4,"cells":[],"cells":[]}')
    expect(get("#cleanNotice")).to_contain_text("重复" if zh else "Duplicate")
    expect(get("#compareCopy")).to_be_disabled()
    assert clean() == RIGHT and json.loads(counts())["verification"] is None
    verify(WRONG)
    tone("review")
    assert counts() == reports[2]
    load(A, RIGHT.replace(b"0123456789", b"0123456788"))
    tone("review")
    diff = json.loads(counts())["verification"]
    assert diff["kind"] == "different" and not diff["sourceCells"]
    load(RIGHT)
    tone("idle")
    assert clean() == RIGHT
    assert not get("#byteRail").is_visible()
    assert not json.loads(counts())["changed"]
    with_bom = b"\xef\xbb\xbf" + A.replace(b"\n", b"\r\n")
    load(with_bom)
    tone("idle")
    assert clean() == b"\xef\xbb\xbf" + RIGHT.replace(b"\n", b"\r\n")
    click("#compareCopy")
    expect(get("#savedBody")).to_be_visible()
    click("#toCleanup")
    for bad in (b'{"nbformat":4,"cells":[],"c\\u0065lls":[]}', b"\x80", b"broken", b"{}"):
        load(bad)
        expect(get("#cleanNotice")).to_be_visible()
        empty()
    get("#cleanFile").set_input_files([as_file(A)] * 3)
    expect(get("#cleanNotice")).to_be_visible()
    empty()

    load(private(18))
    tone("idle")
    for width in (320, 355, 390, 540, 680, 715, 768, 820, 975, 1070, 1340):
        p.set_viewport_size({"width": width, "height": 880})
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), width
        for selector in ("#impactRows", "#cleanBox", "#copyBox", "#verifyPanel"):
            assert get(selector).evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (selector, width)
    expect(get("#impactRows .changeRow")).to_have_count(8)
    expect(get("#impactBack")).to_be_disabled()
    click("#impactNext")
    click("#impactNext")
    expect(get("#impactNext")).to_be_disabled()
    expect(get("#impactRows .changeRow")).to_have_count(2)
    expect(get("#impactPage")).to_contain_text("17–18")
    click("#impactBack")
    expect(get("#impactPage")).to_contain_text("9–16")
    kept = clean()
    assert b"PRIVATE_CODE" in kept and b"PRIVATE_META" in kept
    assert not any(
        item in kept for item in (b"PRIVATE_TIMING", b"PRIVATE_WIDGET", b"PRIVATE_OUTPUT")
    )
    verify(kept)
    tone("match")
    assert "PRIVATE_" not in get("body").text_content()
    assert b"PRIVATE_" not in counts()
    assert b"PRIVATE_" not in save("#offline", "ipynb-diff-desk.html")
    click("#cleanHelp summary")
    assert get("#cleanHelp p").first.is_visible()
    click("#compareCopy")
    expect(get("#savedBody")).to_be_visible()
    assert "PRIVATE_OUTPUT" not in get("body").text_content()
    assert "PRIVATE_CODE" in get("#diff").text_content()
    assert not get("#saved img,#diff img").count()
    click("#reset")
    assert "PRIVATE_" not in get("body").text_content()
    click("#toCleanup")
    empty()
    assert not get("#cleanHelp p").first.is_visible()
    click("#cleanDemo")
    tone("review")
    assert clean() == RIGHT
    assert not p.evaluate("localStorage.length || sessionStorage.length")
    context.close()
    assert not errors, errors
    print(
        engine, lang, "cleanup, CLI, comparison, error recovery, privacy and layout OK", flush=True
    )


def main():
    engine = os.getenv("TEST_ENGINE", "chromium")
    if engine not in ("chromium", "webkit", "firefox"):
        raise ValueError("Unsupported engine")
    reports = [result(index, code) for index, code in enumerate([1, 0, 1])]
    with sync_playwright() as pw:
        browser = getattr(pw, engine).launch(
            executable_path=os.getenv(engine.upper() + "_PATH") or None
        )
        try:
            for lang in ("en", "zh"):
                check(browser, engine, lang, reports)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
