"""Optional cross-check with Jupyter's nbformat. No kernel is started."""
import copy
import json
from pathlib import Path
import subprocess

import nbformat

ROOT = Path(__file__).resolve().parents[1]


def run(program, data=None):
    out = subprocess.check_output(["node", "-e", program], cwd=ROOT,
                                  input=json.dumps(data).encode() if data is not None else b"")
    return json.loads(out)


def validate(doc):
    saved = copy.deepcopy(doc)
    nbformat.validate(doc, version=4, version_minor=5)
    assert doc == saved
    ids = [c["id"] for c in doc["cells"]]
    assert len(ids) == len(set(ids))
    for cell in doc["cells"]:
        if cell["cell_type"] == "code":
            assert cell["outputs"] == [] and cell["execution_count"] is None


def examples():
    docs = run("""
      const M = require('./lib/merge.cjs'), S = require('./lib/merge-samples.cjs');
      const output = [];
      for(const task of S.names) {
        const m = M.open(S.make(task));
        const cases = task === "edit" ? [[1,1],[1,2],[2,1],[2,2]] : [[]];
        for(const picks of cases) {
          const choices = new Map(picks.map((answer,i) => [i+2,answer]));
          const order = m.review(choices).order;
          const versions = order.kind === "unique" ? [order.a] : [order.a,order.b];
          if(task === "loop") versions.push([3,2,1]);
          for(const sequence of versions) output.push(JSON.parse(m.merge(choices,sequence).text));
        }
      }
      process.stdout.write(JSON.stringify(output));
    """)
    assert len(docs) == 10
    for doc in docs:
        validate(doc)
    return len(docs)


def special():
    # Deliberately include an integer that would round in a JS Number.
    raw = nbformat.v4.new_raw_cell("Private label 🔭", id="appendix")
    intro = nbformat.v4.new_markdown_cell("![tiny](attachment:dot.png)", id="legend")
    intro.attachments = {"dot.png": {"image/png": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="}}
    code = nbformat.v4.new_code_cell("print('hello')", id="value", execution_count=7)
    code.outputs = [nbformat.v4.new_output("stream", name="stdout", text="hello\n")]
    base = nbformat.v4.new_notebook(cells=[intro, code, raw], metadata={"instrument": 9007199254740993})
    a, b = copy.deepcopy(base), copy.deepcopy(base)
    a.cells[1].source = "print('edited')"
    b.cells = [b.cells[0], b.cells[2], b.cells[1]]
    for d in (base, a, b):
        nbformat.validate(d)
    result = run("""
      const M=require('./lib/merge.cjs');
      const original=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
      process.stdout.write(M.open(original).merge().text);
    """, [nbformat.writes(d) for d in (base, a, b)])
    validate(result)
    assert result["metadata"]["instrument"] == 9007199254740993
    assert result["cells"][0]["attachments"] == intro.attachments
    assert result["cells"][1]["cell_type"] == "raw"
    assert "".join(result["cells"][2]["source"]) == a.cells[1].source


if __name__ == "__main__":
    count = examples()
    special()
    print("nbformat", nbformat.__version__, "validated", count + 1, "merges without executing cells")
