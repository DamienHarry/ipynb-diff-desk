# A notebook merge can have an order conflict

[Try the three-cell loop](https://damienharry.github.io/ipynb-diff-desk/merge.html#loop) · [Download merge.html](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.2.0/merge.html) · [Download merge.cjs](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.2.0/merge.cjs) · [中文说明](#merge-cn)

No one edited the same cell. The report still has three incompatible instructions.

| Cell | [Base](../examples/merge/base.ipynb) | [Branch A](../examples/merge/a.ipynb) | [Branch B](../examples/merge/b.ipynb) |
| --- | --- | --- | --- |
| First | C1 · Question | C2 · Result | C1 · Question |
| Second | C2 · Result | C1 · Question | C3 · Caveat |
| Third | C3 · Caveat | C3 · Caveat | C2 · Result |

A puts the result before the question. B puts the caveat before the result. Both keep the question before the caveat. That gives **C2 → C1 → C3 → C2**. Each arrow means “must come before”. No linear order can honor all three.

[![Notebook Diff Desk traces a cell from the base to both branches and highlights the requirement reversed by preferring B.](merge-en.png)](https://damienharry.github.io/ipynb-diff-desk/merge.html#loop)

1. Select **C2**. A adds an observation of 8 minutes. Select **C3**. B adds a note about holidays.
2. Choose **Prefer B**. The preview reads C1, C3, C2. The discarded requirement comes from A. The added observation still appears in C2.
3. Try **Custom** and enter `3 2 1`. Both deliberate moves survive. The question now comes after the caveat. Decide whether that makes sense for the reader.
4. Save **merged.ipynb** and inspect the source before running anything. The old means have been cleared. Reordering code can change its meaning.

Also try [two independent insertions](https://damienharry.github.io/ipynb-diff-desk/merge.html#insert), [a deletion against an edit](https://damienharry.github.io/ipynb-diff-desk/merge.html#edit) and [a unique merge](https://damienharry.github.io/ipynb-diff-desk/merge.html#ready).

## Use three local files

Open **merge.html → Open files**. Choose the common ancestor, then A and B. Use three complete nbformat 4.5 notebooks with stable, unique cell IDs. Save copies of the originals first. To obtain clean versions from an active Git conflict, use the next section.

- **Follow the cells** links matching IDs. C labels start with the base in file order. New IDs from A come next, then remaining IDs from B. These labels are local to this comparison.
- **Content decisions** shows one cell across versions. Choose A or B for each conflict. An absent version means deletion. Each choice includes the complete cell, including attachments and other metadata. Inspect the cleaned JSON when the source looks identical. The notebook metadata has its own entry.
- **Choose the order** explains incompatible requirements or multiple valid orders. Review every reversed arrow. Custom order needs every retained cell exactly once.
- **Save report** records the input decisions and order witnesses, plus the current review status. The top-level `canMerge` describes automatic merging of the inputs. `review.ready` reflects your choices. The report omits source, paths, actual IDs, attachments and outputs. It still reveals cell counts and structural relationships.

The downloaded HTML works offline. The hosted demo loads from GitHub Pages. The page does not upload your files. It does not run cells or render their outputs. Treat the merged notebook as code and inspect it carefully in a trusted environment.

## Read a real Git conflict

Save the standalone `merge.cjs` outside your working tree or use its absolute path in the commands below. Use Node.js 18 or later and a recent Git in a trusted worktree. The examples assume the script is in the current directory.

```sh
node merge.cjs --git "analysis.ipynb" --witness
node merge.cjs --git "analysis.ipynb" --bundle review.nbmerge.json
```

1. Keep the Git conflict open. The command reads the three regular file blobs in the unmerged index. Stage 1 is the base, stage 2 is A and stage 3 is B. During a rebase, [Git’s meanings of ours and theirs can be reversed](https://git-scm.com/docs/git-checkout#Documentation/git-checkout.txt---ours). Inspect the actual versions. Missing stages and rename conflicts spread across paths are unsupported.
2. Open `merge.html#files`. Select **Open .nbmerge.json** and choose the bundle. The bundle contains cleaned notebook source, Markdown, attachments and metadata. Keep it private. The conflict-marked file in your worktree is unsuitable as input.
3. Resolve conflicts and save a new notebook. Before replacing anything, check for changes to the staged inputs.

```sh
node merge.cjs --git "analysis.ipynb" --match review.nbmerge.json
```

If `sameCleanInputs` is false, review a fresh bundle. This compares the cleaned inputs, including their formatting. Output-only edits that clean to the same text can match. It cannot detect changes you made only in the worktree. Review those separately. The script never stages, replaces or commits a file for you.

## Run a check without Git

```sh
node merge.cjs --demo loop --witness
node merge.cjs --demo ready --out merged.ipynb
node merge.cjs examples/merge/base.ipynb examples/merge/a.ipynb examples/merge/b.ipynb --check
```

The first command prints a loop. The second creates a new file if that name is unused. The third exits 1 because the loop requires a decision. `node merge.cjs --open review.nbmerge.json --witness` reads a bundle. Use `--help` to see all flags.

| Exit | Meaning |
| --- | --- |
| 0 | The requested inspection or export succeeded. Without `--check` a report can still describe conflicts. |
| 1 | A decision is required for `--check` or `--out`, or `--match` found changed inputs. |
| 2 | Invalid arguments, unsupported files, failed Git access or a write error. Existing destinations are refused. |

## Decision rules and limits

**Clean first.** Remove saved outputs, execution counts, cell execution timing and notebook widget state with the same [cleaner](Clean.md) as the two-file tool. Other metadata and attachments can still be private. Raw chosen fields retain number spelling, including integers above the JavaScript safe range.

**Content.** For matching IDs, take equal versions or a change made on just one side. Review competing edits, including different new cells with one ID. A deletion facing an unchanged cell wins unless the survivor moved relative to a shared base cell. Check **removed** and the content menu for deletions. Two different edits inside one cell require selecting a whole version. Inspect line-level differences separately when needed.

**Order.** For each pair of retained cells, keep a shared relation or take the branch that changed the original relation. A relation present in only one branch comes from that branch. If neither branch contains both cells, use the original relation when available. Opposing new relations create two arrows. With no relation, the pair stays unconstrained.

The [order engine](../lib/precedence.cjs) groups cells that can reach one another by following the arrows. Each group of more than one cell contains a cycle. You see one closed path per such group. **Prefer A** or **Prefer B** orders each cyclic group by the preferred branch first, then any missing cells by the other branch. It also breaks ties between available groups. These choices keep every arrow between groups. They do not minimize the number of reversals. A custom order can override more arrows, which the preview lists.

**Scope.** Up to 12 MiB per file, 48 MiB per bundle, 500 distinct cell IDs total, 4 million source code units, 500,000 JSON values and depth 80 per notebook. Metadata spelling and nested field order may cause conservative conflicts. The tool checks the structure it uses and parses the result again. It cannot prove that IDs were reused correctly, validate every vendor extension, infer code dependencies or establish that a notebook is safe to execute.

## Reproduce the tests

```sh
node build-merge.cjs --check
node --test merge.test.cjs
node dev/merge_oracle.cjs
```

The independent enumeration checks all 14,400 pairs of reorderings of five common cells, comparing 1,728,000 candidate orders. It also covers 21,125 smaller cases with insertions or missing cells. The CLI tests use a disposable Git repository. Optional checks use `python dev/validate_merge.py` with `nbformat`, and `python dev/merge_browser.py` with Playwright. The tests never execute notebook code.

For a broader notebook diff and merge workflow, see [Jupyter’s nbdime](https://github.com/jupyter/nbdime). This independent tool focuses on explaining cell order in an offline browser. It uses no nbdime code.

## <a name="merge-cn"></a>合并 Jupyter 笔记本

[体验顺序循环](https://damienharry.github.io/ipynb-diff-desk/merge.html#loop-zh) · [同处插入](https://damienharry.github.io/ipynb-diff-desk/merge.html#insert-zh) · [编辑与删除](https://damienharry.github.io/ipynb-diff-desk/merge.html#edit-zh) · [下载离线页面](https://github.com/DamienHarry/ipynb-diff-desk/releases/download/v1.2.0/merge.html)

[![分支 B 的顺序与 A 的局部要求冲突，A 的内容修改仍可保留。](merge-zh.png)](https://damienharry.github.io/ipynb-diff-desk/merge.html#loop-zh)

A 把计算放在标题之前，B 把说明放在计算之前。两边又都把标题放在说明之前。于是出现 C2 → C1 → C3 → C2 的循环。选择「B 优先」会放弃 A 的排序要求，同时保留 A 新增的观测值 8。试试在「自定义」中输入 `3 2 1`，查看哪一条要求被逆转。

1. 先备份，打开三个 nbformat 4.5 文件，按共同原版、A、B 的顺序选择。每个单元格须有稳定且唯一的 ID。每份最多 12 MiB，三份合计至多 500 个不同 ID。
2. 使用 Git 时，在可信工作区中运行 `node merge.cjs --git analysis.ipynb --bundle review.nbmerge.json`。打开比对包即可查看暂存区的第 1、2、3 阶段。变基时请特别核对分支身份。比对包含源码、附件和元数据，请勿公开。
3. 在「内容决策」中核对所有冲突及删除项。相同单元格内的两份改动需要整格选择。再选择顺序，检查被逆转的箭头。工具不会推断代码依赖。
4. 保存 `merged.ipynb`。结果已清除旧输出、执行编号、计时和小组件状态。请先查看源码和执行顺序，不要运行不可信代码。
5. 覆盖任何文件之前，可运行 `node merge.cjs --git analysis.ipynb --match review.nbmerge.json`，确认清理后的暂存版本没有改变。工作区里另行手改的内容需要单独核对。脚本不会替你覆盖、暂存或提交文件。
