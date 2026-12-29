# Notebook Diff Desk

**Compare two Jupyter notebooks, cell by cell, without reading the JSON.** Drop two `.ipynb` files into one local page. Review the source, then [find a new error in code that never changed](https://damienharry.github.io/ipynb-diff-desk/#outputs). [Clean a notebook and spot a single changed digit](https://damienharry.github.io/ipynb-diff-desk/#clean) before you commit. The page never runs notebook code.

[**Open the interactive demo**](https://damienharry.github.io/ipynb-diff-desk/) · [v1.0.0 HTML](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.0.0/ipynb-diff-desk.html) · [Current source ZIP](https://github.com/DamienHarry/ipynb-diff-desk/archive/refs/heads/main.zip) · [中文说明](#chinese-guide) · [Report a problem](https://github.com/DamienHarry/ipynb-diff-desk/issues)

[![The river notebook example edits A3, moves the chart from A5 to B6, removes A4 and adds B7.](example.svg)](https://damienharry.github.io/ipynb-diff-desk/)

**Offline use** — Choose **Save app** in the demo or extract the current ZIP and open `index.html`. The original v1.0.0 HTML predates the review checklist, source search, saved-output and cleanup views. The [v1.0.0 release](https://github.com/DamienHarry/ipynb-diff-desk/releases/tag/v1.0.0) includes the license and [SHA-256 checksum](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.0.0/SHA256SUMS.txt).

## Try it in a minute

1. Open the demo, or extract the ZIP and open **`index.html`** in a recent browser. No server, Python install or sign-in is needed.
2. In the built-in river example, look at **A3 → B3**. The revised code filters missing temperatures and changes the preview from `head()` to `tail(7)`.
3. Press **J** to review the chart that moved. Use **K** to go back. Try **Unified** to read the changes on a narrow screen.
4. Drop both files together, in before/after order, or choose **Open file** on each side. You can also paste notebook JSON. The first real input clears the example pair.

| What changed in the example? | What the reviewer sees |
| --- | --- |
| Analysis logic | One edited code cell |
| Chart location | One move, from A5 to B6 |
| Export step | One added cell at B7 |
| Debug output statement | One removed cell at A4 |
| Other cells | Four unchanged cells hidden by the default filter |

## Did the cleanup change the code?

[Try Clean & verify](https://damienharry.github.io/ipynb-diff-desk/#clean). Two cleaned notebooks both measure **1,369 bytes**. One changed a calibration factor from `2` to `3`. Choose **One digit changed**, jump to **Compare A and B**, then switch back and select **Expected copy**.

[![Two files of equal size. The proposed copy changed the source in cell 2.](docs/clean-en.png)](https://damienharry.github.io/ipynb-diff-desk/#clean)

Open one notebook to save a clean copy, or add a second file to check it independently. The download always comes from the original. It keeps source, attachments, custom metadata and number spelling. Inspect those before sharing. **Save counts** exports only structural information.

```sh
node verify-clean.cjs examples/staged.ipynb examples/clean.ipynb
node verify-clean.cjs examples/staged.ipynb examples/wrong-clean.ipynb
```

The first command exits 0. The second exits 1 with `"sourceCells": [2]`. [Read the verification rules](docs/Clean.md) or [clean only your staged version in Git](https://github.com/DamienHarry/notebook-output-cleaner#clean-only-the-staged-version).

## Review a pull request

1. Press **/**, enter `head()` and press **Enter**. The search matches literal text on either side. The old code is highlighted even though it was deleted. Use **All cells** to include unchanged sources or **Uncertain matches** to check repeated text and positional guesses.
2. Press **R** to mark the edit reviewed. Clear your search, select **To review**, then mark each remaining change. The checklist includes changes and potentially ambiguous pairings. Marking an item in this view advances to the next one.
3. Download **Checklist** and paste its Markdown into a GitHub pull request. The file includes the whole review regardless of search or filter. It omits code, filenames, IDs, outputs, search text and attachment names.

```md
- [x] A3 → B3 · code · edited · id
- [ ] A5 → B6 · code · moved · id
```

Checks live in memory only. Switching languages or display modes preserves them. Replacing or swapping files, changing the pairing rule, reloading or clearing the page starts a new review. Save the checklist first.

The optional sharing notice counts cells with saved outputs or attachments and indicates widget metadata. These are hints about what the original files may contain. They never change the source comparison. Inspect both notebooks before sharing, including files with no notice. You can [check outputs from a terminal](https://github.com/DamienHarry/notebook-output-cleaner#check-notebooks-before-a-commit).

## Same code, different result

[Open Saved outputs](https://damienharry.github.io/ipynb-diff-desk/#outputs) or load [river.ipynb](examples/river.ipynb) and [river-revised.ipynb](examples/river-revised.ipynb). The example notebooks have fictional saved data and do not need to run.

[![Four results. Two changes have identical source, one assertion newly fails and one edit keeps its previous result.](docs/outputs-en.png)](https://damienharry.github.io/ipynb-diff-desk/#outputs)

- **A7 → B5** has the same assertion but now shows an error. Select the row to jump to the source, then select **Back to outputs**.
- **A5 → B6** moved. The text representation is identical, but the saved plot changed. This can follow a change in the input data.
- **A3 → B3** switched from `head()` to `tail(7)`. The saved result stayed the same. Check the rerun history. A three-row sample could legitimately give that result.
- **A4** was removed along with its terminal output. Clearing an output on its own cannot establish that an error was fixed.

These checks overlap. The output panel has its own **Markdown** and **JSON** downloads. Both cover every row with stored or uncomparable results, including hidden rows. The files contain cell positions, source status, matching method, block counts, broad categories and flags. They omit code, values, exception details, MIME strings, filenames, cell IDs and comparison fingerprints. Review structural details before sharing.

### Check results in a terminal

Run with Node.js 18 or newer from the repository root. No package installation or Jupyter kernel is needed.

```sh
node outputs.cjs examples/river.ipynb examples/river-revised.ipynb --format md
node outputs.cjs examples/river.ipynb examples/river-revised.ipynb --check errors
```

The second command prints [the same JSON as the browser](docs/outputs.json) and exits **1** for the saved assertion error. To use a check in an existing CI job, run against the two local files and capture stdout. Keep the checking code in a trusted checkout. Disable positional pairing with `--no-guess`.

| Check | When to stop |
| --- | --- |
| `errors` | A new or previously error-free cell now has a stored error. |
| `review` | The above, a result changed under identical source, or an edit kept its result. |
| `changes` | Any output appeared, changed or was cleared. |

All three checks also stop for uncomparable results. Without a check, a valid review exits **0**. Invalid files or arguments exit **2**. A red error line in a notebook and text written to `stderr` have separate meanings. Only a Jupyter `error` object counts as a stored error.

### What counts as an output change

The viewer joins adjacent stream fragments on the same channel and normalizes strings stored as line fragments. It compares display data across **all** MIME alternatives, keeps output order, compares error details and preserves JSON types and array order. JSON object key order, output metadata and execution numbers are ignored. A changed image encoding or traceback can count as a change even when the displayed result looks similar. The comparison cannot establish a cell’s dependencies, freshness or execution order.

The local comparison uses SHA-256 via Web Crypto or Node.js. The page does not render output HTML or images. Unsupported data or unavailable Web Crypto produces an **Uncomparable** row. Use a recent browser or the CLI for an independent check. The [implementation](lib/engine.cjs) limits the number of output objects per cell to 10,000 and alternatives per bundle to 128. JSON payloads use JavaScript number precision, up to 100,000 values per cell and 50 nesting levels. Malformed notebooks and duplicate keys are outside the format contract. A missing output list is treated as empty.

## How it decides what moved

- The first pass pairs unique IDs shared by both documents. A missing, malformed or duplicated ID is not an anchor.
- Remaining cells pair by type and identical source. Repetitions pair in occurrence order. Cell identity can be ambiguous in both cases.
- A longest increasing subsequence of matched positions is kept in order. Other pairs are marked as possible moves. More than one explanation of a reorder can be valid.
- The optional **Pair edits in equal gaps** rule pairs same-type cells by position between ordered anchors. These pairs are labelled as guesses. Switch it off to see separate additions and removals instead.
- An edit that also moved is counted once under **Edited** and carries both flags in the JSON report.

## Sharing a review

**Markdown summary** produces a table for a pull request. **Review JSON** exports machine-readable, one-based positions, cell types, matching methods and change flags. Both cover all cells, irrespective of the current filter. They omit filenames, IDs, source and outputs. Check the remaining structural information before sharing.

All processing happens in the tab. The app has no analytics, server requests for notebook contents, external scripts or persistent storage. Loading the hosted page contacts GitHub Pages. For offline work, use the ZIP or **Save app** to download the application without your notebook data. Markdown, HTML and notebook code are displayed as text.

## Scope and limits

Accepts UTF-8 Jupyter [format 4](https://nbformat.readthedocs.io/en/latest/format_description.html) notebooks with code, Markdown and raw cells. Sources may be strings or arrays of strings. The source comparison normalizes line endings to LF. Clean & verify preserves line endings and checks the original bytes. The source list ignores outputs, execution counts, metadata, attachments and changes limited to IDs. Saved results have a separate review panel. It does not merge notebooks or check every schema field.

Limits per side are 12 MiB, 2,500 cells and 4 million source UTF-16 code units. A cell preview is limited to 90,000 code units and 1,400 lines per side. The complete cell is still compared. For large line differences the viewer shows a replacement block instead of computing a minimal diff.

## <a name="chinese-guide"></a>中文说明

如需清理与核对、审阅清单、源码搜索和已保存输出对比，请从在线示例选择「离线版」，或使用当前 ZIP。也可[下载旧版 v1.0.0](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.0.0/ipynb-diff-desk.html)后，用浏览器直接打开。也可以先用内置示例试用。

在浏览器里比较两份 Jupyter 笔记本。源码列表只看源码和单元格类型，「保存的输出」单独对比已存结果。可切换中英文、并排或合并视图。支持双文件拖放和粘贴 JSON。

1. [打开示例](https://damienharry.github.io/ipynb-diff-desk/)或[下载 ZIP](https://github.com/DamienHarry/ipynb-diff-desk/archive/refs/heads/main.zip)，解压后直接打开 `index.html`。
2. 左侧载入修改前版本，右侧载入修改后版本。按 J 和 K 切换单元格。
3. 缺少稳定 ID 时，请核对标记为「推测修改」的内容。也可以关闭推测配对，逐项查看增删。
4. 按 **/** 搜索两侧源码，**Enter** 定位，**R** 标记已审阅。选择「待审阅」逐项处理。可下载 Markdown 勾选清单，粘贴到 GitHub 拉取请求中。更换文件、交换顺序或更改配对规则会重置审阅进度。
5. 如原件可能含有输出、附件或组件数据，页面会给出数量提示。导出 Markdown 或 JSON 结构摘要。两种报告均省略文件名、源码、输出和单元格 ID。应用不会执行笔记本代码。

### 文件大小相同，校准参数却变了

[点开清理示例](https://damienharry.github.io/ipynb-diff-desk/#clean)。两份清理版都是 **1,369 字节**。先点「改了一个数字」再点「对比 A 和 B」，查看第 2 个单元格的系数怎样从 `2` 变成 `3`。返回后选择「预期副本」，检查逐字节一致的版本。

![清理版大小符合预期，核对器指出第 2 个单元格的源码有变化](docs/clean-zh.png)

打开原件即可另存清理版。选择副本可进一步核对，下载始终从原件生成。源码、附件、自定义元数据和高精度小数写法仍然保留，请在分享前检查。统计导出只包含结构信息。[查看中文核对规则与命令行用法](docs/Clean.md#清理与核对) · [只清理 Git 暂存区的版本](https://github.com/DamienHarry/notebook-output-cleaner/blob/main/README.zh-CN.md)

### 代码没改，结果却变了

[打开输出示例](https://damienharry.github.io/ipynb-diff-desk/#outputs)，或依次载入[修改前](examples/river.ipynb)和[修改后](examples/river-revised.ipynb)两份虚构笔记本。点「新增错误」找到 A7 → B5。断言没改，新文件却存了一条报错。选择这一行查看源码，再按「返回输出对比」。A5 → B6 的图像内容也变了。A3 → B3 修改了代码但保留相同结果，这只提示复查，不能据此认定忘了重跑。

![输出面板列出四条结果，包含新增错误和修改后保留的输出](docs/outputs-zh.png)

按条件筛选不会缩小导出范围。输出面板的 Markdown 和 JSON 包含全部有输出或无法比较的单元格，仅保留位置、配对方式、类别、数量和标记。不同条件可以重叠。输出值、源码、异常详情、文件名、单元格 ID 和内容指纹均不导出。分享前仍要检查结构信息。

工具会合并同一通道的连续终端输出，比较富媒体的各种表示、结构化 JSON 和错误详情。执行计数与元数据不参与比较。即使图片看起来相同，编码变化也可能产生差异。缺少输出列表按空处理，无法识别的数据或缺少摘要接口会标为「无法比较」。清除报错记录不代表问题已经修复。

可直接运行上方命令行示例。`--check errors` 检查新增错误，`--check review` 还检查同源码不同结果和修改后输出相同的情况，`--check changes` 检查全部输出变化，包括主动清理。指定检查时，发现对应问题或无法比较均返回 1，参数或输入无效返回 2。缺省只生成报告。

## Contribute

Run `node build.cjs --check` and `node --test test.cjs outputs.test.cjs clean.test.cjs` with Node.js 18 or later. The source tests read the shipped page. The CLIs and browser share `lib/engine.cjs` and `lib/clean.cjs`. Run `node build.cjs` after editing a file in `lib/` or any example. No package installation is required for these checks.

For optional browser tests install Python Playwright and a browser, then run `python3 browser_test.py` and `python3 clean_browser.py`. Select `TEST_ENGINE=chromium`, `firefox` or `webkit`. The tests compare both downloads with the CLI and use only synthetic data.

For bugs, include the browser version, expected pairing, actual positions and a **minimal synthetic** pair of notebooks. Keep private research and real outputs out of public issues. Pull requests should include a reproducing test.

[MIT license](LICENSE) · A companion to [Notebook Output Cleaner](https://github.com/DamienHarry/notebook-output-cleaner).

[Automated tests](https://github.com/DamienHarry/ipynb-diff-desk/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
