# Why did a fresh run move 20?

[Try the fare example](https://damienharry.github.io/ipynb-diff-desk/#order) · [Two histories, one notebook](https://damienharry.github.io/ipynb-diff-desk/#points) · [中文实操](#中文实操) · [Back to the desk](../README.md)

Both files have eight identical code cells. Both end with **200**. A saved fee of **160** falls to **140** in file order, and the reserve goes from **40** to **60**. Looking at the total alone misses the change.

The file has four setup cells and three visible results.

- C1 and C2 set `units = 10` and `rate = 12`. C3 adds two to the rate. C4 multiplies the two values to obtain the charge.
- C5 shows the charge. The saved value is 160 and a fresh pass gives 140.
- C6 subtracts the charge from 200. C7 shows the reserve. The saved value is 40 and a fresh pass gives 60.
- C8 adds charge and reserve. Both passes give 200.

The saved execution counters are `1, 2, 4, 5, 6, 7, 8, 9`.

Select **Compare the fare files** to check [the saved notebook](../examples/order/fare-saved.ipynb) against [a fresh one](../examples/order/fare-fresh.ipynb). Open **Run order A** and then **Run order B**. Swapping the two in Compare keeps each order review with its own notebook. A strict reading failure such as a duplicate JSON key makes that side's shortcut unavailable.

## What can fill counter 3?

The visible counters increase throughout the file. **#3 is missing.** Assume an empty Python session, identical source throughout, successful runs, and final counters for every modeled cell. At a gap we allow one of two events.

- Leave it idle. This covers everything with no modeled effect as one possibility.
- Run a current cell whose **last** counter is still ahead. Its intermediate output may have been replaced. A cell with a final counter in the past cannot run here.

Pick **Total only**. Three paths work in this model.

| At #3 | Before #4 | Fee + reserve |
| --- | --- | --- |
| Idle | Rate stays 12 | 140 + 60 |
| C3 | Rate becomes 14 | 160 + 40 |
| C4 | Fee is 120 until #5 | 140 + 60 |

The idle path has the fewest extra executions. The other possibilities still count toward **Compatible**. C1 and C2 already have their last executions. C5 through C8 read values that do not yet exist at #3.

Add either C5 or C7 to the selection. Only C3 fits. Step #3 changes the rate from 12 to 14 and step #4 changes it from 14 to 16. **If we skip just this step** removes that one optional execution and leaves every other choice fixed. This shows which later values depend on the choice. It does not search for a different replacement.

Changed source, hidden state, an imported module, a restart, omitted cells or different data can all invalidate the assumptions. For trusted code, compare against a fresh kernel before relying on the saved answers.

## One file, two histories

[Open Two histories](https://damienharry.github.io/ipynb-diff-desk/#points). The [points notebook](../examples/order/points.ipynb) records counters 1, 3, 4 and 5. A fresh pass yields 40. Two minimum histories agree on every saved byte.

| Starting points | Extra addition at #2 | Extra doubling at #2 |
| --- | --- | --- |
| 10 | (10 + 10 + 10) × 2 = 60 | (10 × 2 + 10) × 2 = 60 |
| 11 | (11 + 10 + 10) × 2 = 62 | (11 × 2 + 10) × 2 = 64 |

![Two paths explain a saved result. Changing the starting value to 11 separates the predictions.](points-en.png)

Change **points** or use **Restore start**. The probe holds two minimum histories fixed and changes only the single initial assignment at counter 1. It compares the current history with its successor, wrapping to the first. Some inputs still agree. Divergence is a prediction about a new run. It cannot tell you which history took place.

The step strip uses **#** for counter and **C** for file position including Markdown and raw cells. A star marks a counter absent from the file. Use **History** to enter a 1-based index. Counts and indexing use exact integers even above `2^53`.

## A check for notebooks in other languages

Try [Out of order](https://damienharry.github.io/ipynb-diff-desk/#tax). The [tax example](../examples/order/tax.ipynb) records `1, 4, 2, 3, 5` in file order. No counter is missing. C2 has a higher counter than both C3 and C4. Select C2 in the counter panel to see those conflicts. The longest strictly increasing sequence has four entries and excludes C2. This is a way to focus a review. Never delete or move a cell just because of this signal.

The panel includes only usable recorded counters in sequence calculations. An unexecuted blank with no output is skipped. In a declared Python notebook this also covers comment-only blanks. A cell with no counter and real source stays visible. Two equal counters are distinct positions and cannot be in the same increasing sequence.

[The counter algorithm](../lib/order-spine.cjs) ranks the counter values, scans the positions in both directions, and combines the best lengths and exact counts in Fenwick trees. If the best chain ending at a position has length `a` and the best chain starting there has length `b`, the longest chain through it has length `a + b − 1`. When that meets the overall best length, the product of the two counts gives its membership count. **All**, **Some**, and **None** refer to membership in the longest sequences. They say nothing about the actual time, provenance or freshness of the output.

## Check a saved file in CI

Node 18 or newer is sufficient. No package installation, Python kernel or notebook execution is involved. Keep the checker in a trusted checkout and pass an untrusted notebook as data.

```sh
node order.cjs examples/order/fare-saved.ipynb
node order.cjs --check examples/order/fare-fresh.ipynb
node order.cjs --check-order examples/order/tax.ipynb
node order.cjs --check - < examples/order/points.ipynb
```

- **No flag** prints a report and exits 0 for a readable notebook.
- **`--check-order`** requires at least one modeled code cell, consecutive counters 1 through N in file order and no conflicting output counter.
- **`--check`** also requires an arithmetic history with at least one saved integer and a complete fresh pass matching every saved value.

Each check returns 0 if all its conditions hold, or 1 otherwise. That includes an arithmetic check rejected for unsupported syntax or insufficient evidence.

Usage errors, unreadable files, invalid UTF-8, malformed notebook envelopes, duplicate keys and input limits exit **2**. An order-only pass can coexist with an error, an unsupported kernel or a stale value. Applying the arithmetic check to arbitrary notebooks would reject many valid projects.

The browser's **Save counts** and the CLI share [the same summary](../lib/order.cjs). The output omits path, source, variable names, saved values, positions and the individual paths. The highest recorded counter, number of skipped counters, sequence counts and selection size are included. Inspect those aggregates before sharing. The CLI always uses all supported observations. Clearing a checkbox changes the browser report.

| Status | Meaning |
| --- | --- |
| `found` | At least one path fits the selected evidence under the model. |
| `impossible` | No allowed path fits. The UI shows the first step at which all candidates have been ruled out. |
| `review` | Input conditions rule out arithmetic analysis. Counter inspection can still be useful. |
| `bounded` | A resource or integer bound prevented a complete search. Counts are withheld. |

`compatible` counts all allowed fillings matching selected outputs. `minimum` is the fewest extra executions. `optimal` counts the paths at that cost. `forced` counts missing slots where every minimum path chooses the same non-idle cell. An idle skip has cost zero, an extra use costs one, and a recorded use costs zero. A zero count and an unknown count are different.

## How the search stays small

[The history engine](../lib/history.cjs) advances by counter. At each layer it merges equal environments, distinguishing a missing variable from zero. Given the same variable values at the same step, all future options are identical. A measured result constrains only the last use of its cell. Different prefixes may therefore share their possible continuations.

For every state, keep an exact total of all compatible prefixes, a lowest cost, and a count at that cost. A backward pass from the cheapest final states retains only edges on minimum paths. Multiplying prefix and suffix counts gives support for each possible cell in each slot. To select any minimum history, subtract entire suffix counts until the requested path lies under the current edge. This does not enumerate the other histories.

[The independent oracle](../dev/order_oracle.cjs) takes the opposite approach on small synthetic cases. It generates every filling, checks the final appearances and outputs, and compares total counts, minimum cost, each step's choices and every retrievable path. It separately enumerates increasing subsequences by position.

```sh
node build.cjs --check
node --test order.test.cjs
node dev/order_oracle.cjs 30000
```

### Model boundaries

- UTF-8 nbformat 4 with up to 12 MiB, 2,500 cells, 4 million source UTF-16 units, 500,000 JSON values and depth 80. The tool checks an envelope and the fields it uses. It is not a full schema validator.
- Arithmetic needs explicit Python or Python3 language metadata, distinct positive plain decimal execution counters, and usable outputs. No errors, missing code counters or conflicting result counters. Counts must fit a safe integer. An exponent or decimal point is rejected even when rounding would produce a whole number.
- [Supported syntax](../lib/arithmetic.cjs) covers ASCII names beginning with a letter, integer literals, unary signs, parentheses, `+`, `-`, `*`, `//`, `%`, assignment and corresponding augmented assignment. Division floors as in Python. An optional final integer expression must have one matching `execute_result` with only `text/plain`. A final `print(expression)` needs one stdout stream ending with one LF. Other statements, arbitrary functions, magics, imported state and rich output fall outside this model. The evaluator never invokes Python or evaluates notebook text as JavaScript.
- Each cell allows 2,400 UTF-16 units, 20 statements, 140 expression tokens and nesting up to 24. All intermediate values must fit 100 decimal digits. An undefined read or zero divisor makes that path fail.
- The search allows 180 steps, eight gaps, 12,000 states and 120,000 edges, with extra caps on work and state keys. A static size excess yields `review`. Exhausting a runtime budget yields `bounded`. Gaps are counted as intervals even for very large recorded counters.

### Reproduce the examples

The [fixture generator](../dev/order_fixtures.py) is optional. It starts fresh local Python kernels only for the four hard-coded synthetic notebooks. It executes the points example twice with different orders and requires identical notebooks. It never takes another notebook as input. Run it in a dedicated virtual environment with a local `python3` kernel.

```sh
python -m pip install nbformat==5.11.1 nbclient==0.11.0 ipykernel==7.4.0
python dev/order_fixtures.py
```

The default checks the files. Use `--write` only to regenerate them intentionally. The browser and CLI work independently of these packages.
## 中文实操

### 总额没变，费用去了哪里

打开[费用示例](https://damienharry.github.io/ipynb-diff-desk/#order-zh)，或下载项目后用浏览器打开 `index.html`，点「执行顺序」。试用内置文件不会启动 Jupyter。

1. 点「对比两份费用文件」。[已保存版](../examples/order/fare-saved.ipynb)和[从头运行版](../examples/order/fare-fresh.ipynb)的八格源码相同，费用和余额却分别差了 20。两份文件的总额都是 200。
2. 从「保存的输出」点「检查 A 的顺序」。C 是文件中的位置，从 1 起算，包括文本格。# 是执行编号。A 中的编号一路递增，却从 #2 跳到了 #4。
3. 点「只看总额」。#3 留空、提前算一次 C3、提前算一次 C4，都能得到 200。C4 提前算出的 120 后面会被覆盖。三种相容过程里，留空需要的额外执行次数最少。
4. 再勾选费用 C5 或余额 C7。只有多算一次 C3 才能符合记录。点 #3 看 `rate` 从 12 变成 14，再点 #4 看它变成 16。只跳过 #3 时，费用从 160 变到 140，余额从 40 变到 60。
5. 点「检查 B 的顺序」。编号从 1 到 8 连续递增，从头计算得到的三个整数都与保存值相同。回到对比页交换 A 和 B，执行顺序检查也会跟着对应文件走。

**假设必须成立。** 这里从空白会话开始，只考虑没有改动过的代码和成功的执行。每格记录的是它最后一次执行的编号。缺失编号可以视为对模型没有影响，或填入之后还会运行的格。只用勾选的输出约束最后一次执行。实际文件还可能经历过重启、删格、代码修改或外部输入变化，保存的结果无法排除这些可能性。

### 同一份文件，积分怎么算出来的

[打开积分案例](https://damienharry.github.io/ipynb-diff-desk/#points-zh)。从头算只能得到 40，文件里却是 60。初值为 10 时，先加两次 10 再翻倍，或者先翻倍、加 10 再翻倍，结果都为 60。生成器把这两种过程交给不同的本地 Jupyter 内核运行，得到的文件完全相同。

![积分初值改成 11 后，两条固定路径分别得到 62 和 64](points-zh.png)

把初值试改到 11。两条路径分别得到 62 和 64。点「恢复初值」回到 10。试算只改变开头的一次赋值，保持后面的过程不变。它能揭示两条路径在哪些新输入下会产生差异，不能证明过去执行了哪一条。

### 其他语言也能检查顺序

[打开税率案例](https://damienharry.github.io/ipynb-diff-desk/#tax-zh)。文件中的编号是 1、4、2、3、5，没有空缺。点 C2，查看编号和 C3、C4 的冲突。保留 1、2、3、5 可以得到唯一的最长严格递增序列，C2 不在里面。

顺序面板只用有效的执行编号。「每条都有」「部分有」「都没有」表示一格在所有最长严格递增序列中的出现情况。两格的编号相同也算冲突。这个结果有助于确定先复查哪几格，不能据此决定删格或调整源码顺序。没有编号、输出和内容的空格会跳过。明确标记 Python 的文件还会跳过未运行且没有输出的纯注释格。

### 怎么检查自己的文件

拖入一份笔记本，或在两份文件的输出对比页选择「检查 A 的顺序」「检查 B 的顺序」。顺序检查比源码对比严格，遇到重复 JSON 键等问题时，相应的快捷按钮不会出现。严格检查请直接从「执行顺序」打开文件。

- 文件采用 UTF-8 和 nbformat 4。最多 12 MiB、2,500 格、400 万个 UTF-16 源码单元、50 万个 JSON 值，层级最多 80。工具只检查用到的字段。
- 试算还要求明确标明 Python，执行编号唯一、为十进制安全正整数，且没有已保存的错误。支持字母开头的 ASCII 变量、整数、正负号、括号、加减乘、整除、取余、赋值和对应的复合赋值。最后可写一个表达式或 `print`，应只保存一个匹配格式的整数。工具不会运行文件中的 Python、HTML 或脚本。
- 每格最多 2,400 个 UTF-16 单元、20 条语句、140 个表达式词元、24 层嵌套。整数及中间结果最多 100 位。遇到变量未定义或除零时，当前路径无法继续。
- 最多分析 180 步、8 个空缺、12,000 个状态和 120,000 条边。状态键总长度和运算量另有限制。每一步合并变量值完全相同的状态，分别保留所有相容前缀的数量、最少补算次数和达到该次数的前缀数量。从最优终点向前统计，就能直接跳转到第 N 种过程。
- 导出的 JSON 只保留统计数字和固定状态标签，不含文件名、代码、变量名、具体值、单元格位置或路径。最大执行编号和空缺数仍会导出，分享前请核对。

在可信的工具目录运行以下命令。需要 Node.js 18 或以上，无需安装其他依赖。

```sh
node order.cjs examples/order/fare-saved.ipynb
node order.cjs --check-order examples/order/tax.ipynb
node order.cjs --check examples/order/fare-fresh.ipynb
```

默认仅生成报告。`--check-order` 要求至少一格有效代码，执行编号按文件顺序从 1 连续递增，输出编号没有冲突。`--check` 还要满足整数模型，并且至少检查一项输出，所有结果与完整的顺序试算一致。通过返回 0，条件未满足返回 1，参数或输入错误返回 2。

`found` 表示模型内存在相容路径。`impossible` 表示所有允许路径都与条件冲突。`review` 表示存在不支持的输入。`bounded` 表示达到搜索上限，不能判断有无相容过程。遇到后两种情况，请结合保存的编号和可信的运行环境继续核对。
