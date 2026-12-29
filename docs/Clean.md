# Verify a cleaned Jupyter notebook

[Open the example](https://damienharry.github.io/ipynb-diff-desk/#clean) · [中文](#clean-and-compare) · [Back to Notebook Diff Desk](../README.md)

The question is small and consequential. **Did the cleanup change my code?** Compare one source notebook with an expected transformation, including the bytes that should have stayed untouched. No Jupyter server or kernel is used.

## A two-file test

1. Open **Clean & verify**. Its [original](../examples/staged.ipynb) contains `gain = 2` in cell 2, two saved outputs, a Markdown attachment and a high-precision calibration value.
2. Choose **One digit changed**. The [wrong copy](../examples/wrong-clean.ipynb) has exactly the expected size but contains `gain = 3`. **Compare A and B** shows the two lines. If you have already loaded other files in Compare, the button replaces that comparison and clears its review progress.
3. Return to **Clean & verify** and select **Expected copy**. The [correct notebook](../examples/clean.ipynb) is byte-identical to the generated copy. Compare the pair again to see which cells lost saved outputs.
4. Open your original as A. Choose B only if you already have a candidate. You can drop two files together in A, B order. **Save clean .ipynb** always downloads the version generated from A, even when B differs. The source file is never overwritten by the page.

![A cleaned copy with the right size but the wrong number in cell 2.](clean-en.png)

### Reading the numbers

The example changes 2,177 bytes into 1,369. Removing output values saves 279 bytes, execution timing 399 and widget state 139. Replacing three one-digit execution counts with `null` **adds** 9 bytes. Net reduction is 808. The coloured bar shows only categories that shrink the file. Cells are numbered from 1, including Markdown and raw cells.

**Save counts** writes a `notebook-clean-review/1` JSON report containing structural counts, byte totals, category changes, cell positions and the verification result when present. It omits source, saved values, paths, IDs, metadata values and fingerprints. Size and position data may still be sensitive. A downloaded notebook retains code, prose, raw cells, custom metadata and attachments. Check these before sharing.

**Clear both views** discards both loaded pairs and review progress. Switching tabs within the page does not clear either pair. Save work before replacing a comparison or clearing the page.

## Verify in a terminal

Run Node.js 18+ from a trusted checkout. No npm install is required. Input order matters.

```sh
node verify-clean.cjs examples/staged.ipynb examples/clean.ipynb
node verify-clean.cjs examples/staged.ipynb examples/wrong-clean.ipynb
```

The first exits 0. The second exits 1 and its JSON reports `"sourceCells": [2]`. The browser and CLI use the same comparison. Put `--` before a filename starting with a hyphen.

Read `verification.kind` to decide what needs attention.

- **`exact`** returns 0. Every byte agrees with the expected copy.
- **`whitespace`** returns 1, or 0 with `--allow-whitespace`. Only JSON whitespace outside strings or a leading UTF-8 BOM differs.
- **`different`** returns 1. The candidate is clean but other tokens differ.
- **`remaining`** returns 1. Execution data remains, or an output or count field needs to be added.

Invalid arguments, unreadable or unsupported inputs produce exit 2. A valid report goes to stdout. Error messages omit paths and notebook contents. When B is omitted in the browser, `verification` is `null`. The CLI requires both files.

### What is compared

- Clear code-cell outputs, set execution counts to `null`, remove code-cell `metadata.execution` and notebook `metadata.widgets`. Add absent count or output fields. The Python companion’s [preserve mode](https://github.com/DamienHarry/notebook-output-cleaner) implements these rules separately.
- Edit token ranges in the original text, leaving other bytes untouched. Check the total byte change and compare the parsed result with an object-level cleanup.
- Check the candidate against the expected text. Number spelling, escapes and key order matter, even if a parser maps two values to the same number. For example, reformatting `1.00` as `1` counts as a difference.
- The hints `sourceCells`, `typeCells` and `idCells` compare **positions**. Source arrays are joined, with line endings preserved. Reordering cells may flag several positions. The separate Compare view pairs cells by ID or content and normalizes line endings for reading. If no hint explains a difference, review metadata, attachments, ordering and token spelling.
- Both inputs and the generated copy must fit the page limits of 12 MiB, 2,500 cells, 4 million UTF-16 source units, depth 80 and 500,000 JSON values. Use UTF-8 nbformat 4. Duplicate keys, including escaped duplicates, non-finite numeric values and malformed cell shapes stop cleanup. This is a limited structural check. It cannot certify the safety, scientific accuracy or freshness of a notebook.

## <a name="clean-and-compare"></a>清理与核对

[打开内置示例](https://damienharry.github.io/ipynb-diff-desk/#clean)。设想清理笔记本时拿错了版本。文件大小完全一致，代码中一个参数却变了。

1. 打开「清理与核对」。[原件](../examples/staged.ipynb)第 2 个单元格写着 `gain = 2`，还带有两块运行输出、Markdown 附件和高精度校准值。
2. 选择「改了一个数字」。[错误副本](../examples/wrong-clean.ipynb)恰好达到预期大小，但参数已经变成 `3`。点「对比 A 和 B」查看两行源码。若已打开其他文件，此操作会替换当前对比并重置审阅进度。
3. 返回「清理与核对」，选择「预期副本」。此时[正确副本](../examples/clean.ipynb)与自动生成的版本逐字节相同。再次对比，可以查看哪些单元格移除了输出。
4. 使用自己的文件时，将原件放在 A。已有待核对副本时再选择 B。也可按 A、B 的顺序同时拖入两份文件。「保存清理版 .ipynb」始终从 A 生成，B 的错误不会进入下载。

![两个副本大小相同，工具定位到第 2 个单元格的源码变化。](clean-zh.png)

### 如何读懂统计

示例由 2,177 字节变成 1,369 字节。移除输出、计时和小组件状态分别节省 279、399、139 字节。把三个一位数的执行计数替换成 `null` 会增加 9 字节，合计减少 808 字节。彩色条只显示使文件缩小的项目。单元格从 1 开始编号，包括 Markdown 和原始单元格。

「导出统计」生成 `notebook-clean-review/1` 格式的 JSON，包含数量、字节、类别、位置和核对结果，省略源码、输出值、路径、单元格 ID、元数据内容和指纹。结构和大小仍可能敏感。清理版保留代码、文本、附件与自定义元数据，分享前请检查。切换视图时数据保留，点击「清空两个视图」会一并清除文件和审阅进度。

### 命令行核对

使用 Node.js 18+ 在可信仓库中执行上方两条命令，无需安装 npm 包。原件在前，副本在后。正确副本返回 0。错误副本返回 1，JSON 中的 `"sourceCells": [2]` 标明源码变化位置。文件名以短横线开头时，请在文件名前加 `--`。

根据 `verification.kind` 判断下一步。

- **`exact`** 代表与预期副本逐字节一致，返回 0。
- **`whitespace`** 代表仅字符串外的 JSON 空白或起始 UTF-8 标记有差异，返回 1。加 `--allow-whitespace` 可按 0 处理。
- **`different`** 代表副本已清理，仍有其他差异，返回 1。
- **`remaining`** 代表仍有执行状态，或须补齐输出或计数字段，返回 1。

参数、读取或格式错误返回 2。报告写入标准输出，错误提示省略路径和笔记本内容。网页未选择 B 时 `verification` 为 `null`，命令行则必须提供两份文件。

### 核对范围

- 清空代码单元格的输出，将执行计数置为 `null`，移除其 `metadata.execution` 和笔记本的 `metadata.widgets`。补齐缺失的输出和计数字段。[Python 工具的保留格式模式](https://github.com/DamienHarry/notebook-output-cleaner) 独立实现相同规则。
- 按原文位置编辑，其他字节保持不变。核对字节总数，并与另一套基于对象的清理结果对照。数字写法、转义和键顺序也参与核对。例如 `1.00` 变成 `1` 会被标记。
- `sourceCells`、`typeCells`、`idCells` 按位置核对。源码数组拼接后保留换行符。单元格调序可能涉及多个位置。单独的「对比」视图按 ID 或内容配对并统一换行符，便于阅读。若位置提示无法解释差异，请检查元数据、附件、顺序和原文写法。
- 原件、副本和生成结果各自上限为 12 MiB、2,500 个单元格、400 万个 UTF-16 源码单元、嵌套 80 层、50 万个 JSON 值。要求 UTF-8 编码的 nbformat 4，拒绝重复键、非有限数值和无效单元格。仅检查相关结构。仍需自行确认数据安全、研究结论及结果是否过时。
