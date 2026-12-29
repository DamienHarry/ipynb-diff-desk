# Notebook Diff Desk

**Compare two Jupyter notebooks, cell by cell, without reading the JSON.** Drop two `.ipynb` files into one local page. See the code and prose that changed, even when cells moved or outputs were regenerated.

[**Open the interactive demo**](https://damienharry.github.io/ipynb-diff-desk/) · [v1.0.0 HTML](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.0.0/ipynb-diff-desk.html) · [Current source ZIP](https://github.com/DamienHarry/ipynb-diff-desk/archive/refs/heads/main.zip) · [中文说明](#中文说明) · [Report a problem](https://github.com/DamienHarry/ipynb-diff-desk/issues)

[![The river notebook example edits A3, moves the chart from A5 to B6, removes A4 and adds B7.](example.svg)](https://damienharry.github.io/ipynb-diff-desk/)

**Offline use** — Choose **Save app** in the demo or extract the current ZIP and open `index.html`. The original v1.0.0 HTML predates the review checklist and source search. The [v1.0.0 release](https://github.com/DamienHarry/ipynb-diff-desk/releases/tag/v1.0.0) includes the license and [SHA-256 checksum](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.0.0/SHA256SUMS.txt).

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

Accepts UTF-8 Jupyter [format 4](https://nbformat.readthedocs.io/en/latest/format_description.html) notebooks with code, Markdown and raw cells. Sources may be strings or arrays of strings. Line endings are normalized to LF. Outputs, execution counts, metadata, attachments and changes limited to IDs are outside the comparison. This is a source review tool. It does not merge notebooks or check every schema field.

Limits per side are 12 MiB, 2,500 cells and 4 million source UTF-16 code units. A cell preview is limited to 90,000 code units and 1,400 lines per side. The complete cell is still compared. For large line differences the viewer shows a replacement block instead of computing a minimal diff.

## 中文说明

如需审阅清单和源码搜索，请从在线示例选择「离线版」，或使用当前 ZIP。也可[下载旧版 v1.0.0](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.0.0/ipynb-diff-desk.html)后，用浏览器直接打开。也可以先用内置示例试用。

在浏览器里比较两份 Jupyter 笔记本，只看源码和单元格类型，忽略输出、运行计数及元数据。可切换中英文、并排或合并视图。支持双文件拖放和粘贴 JSON。

1. [打开示例](https://damienharry.github.io/ipynb-diff-desk/)或[下载 ZIP](https://github.com/DamienHarry/ipynb-diff-desk/archive/refs/heads/main.zip)，解压后直接打开 `index.html`。
2. 左侧载入修改前版本，右侧载入修改后版本。按 J 和 K 切换单元格。
3. 缺少稳定 ID 时，请核对标记为「推测修改」的内容。也可以关闭推测配对，逐项查看增删。
4. 按 **/** 搜索两侧源码，**Enter** 定位，**R** 标记已审阅。选择「待审阅」逐项处理。可下载 Markdown 勾选清单，粘贴到 GitHub 拉取请求中。更换文件、交换顺序或更改配对规则会重置审阅进度。
5. 如原件可能含有输出、附件或组件数据，页面会给出数量提示。导出 Markdown 或 JSON 结构摘要。两种报告均省略文件名、源码、输出和单元格 ID。应用不会执行笔记本代码。

## Contribute

Run `node --test test.cjs` with Node.js 18 or later. Tests read the actual embedded engine from `index.html`. No package installation is required.

For bugs, include the browser version, expected pairing, actual positions and a **minimal synthetic** pair of notebooks. Keep private research and real outputs out of public issues. Pull requests should include a reproducing test.

[MIT license](LICENSE) · A companion to [Notebook Output Cleaner](https://github.com/DamienHarry/notebook-output-cleaner).

[Automated tests](https://github.com/DamienHarry/ipynb-diff-desk/actions/workflows/verify.yml) · [Browse more tools by task](https://damienharry.github.io/DamienHarry/tools.html)
