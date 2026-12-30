"""Reproduce only the built-in, synthetic notebook histories, never an input file."""
import argparse
import os
from pathlib import Path
import tempfile

import nbformat as nb
from nbclient import NotebookClient


ROOT = Path(__file__).resolve().parents[1]
FARE = [
    "units = 10",
    "rate = 12",
    "rate += 2",
    "charge = units * rate",
    "charge",
    "reserve = 200 - charge",
    "reserve",
    "charge + reserve",
]
POINTS = ["points = 10", "points += 10", "points *= 2", "points"]
TAX = ["rate = 5", "rate = 8", "tax = rate * 2", "tax", "100 + tax"]


def run(cells, history, cwd):
    nb_cells = [nb.v4.new_code_cell(src, id=f"cell-{i+1}") for i, src in enumerate(cells)]
    doc = nb.v4.new_notebook(cells=nb_cells, metadata={"language_info": {"name": "python"}})
    engine = NotebookClient(doc, timeout=30, kernel_name="python3", record_timing=False)
    with engine.setup_kernel(cwd=str(cwd)):
        for step, position in enumerate(history, 1):
            cell = doc.cells[position-1]
            engine.execute_cell(cell, position-1, store_history=True)
            assert cell.execution_count == step
    nb.validate(doc)
    return doc


def make(cwd):
    clean = run(FARE, range(1, 9), cwd)
    fare = run(FARE, [1, 2, 3, 3, 4, 5, 6, 7, 8], cwd)
    points_a = run(POINTS, [1, 2, 2, 3, 4], cwd)
    points_b = run(POINTS, [1, 3, 2, 3, 4], cwd)
    assert points_a == points_b
    tax = run(TAX, [1, 3, 4, 2, 5], cwd)
    for doc, outputs in [(fare, ["160","40","200"]), (clean, ["140","60","200"]),
                         (points_a, ["60"]), (tax, ["10","110"])]:
        got = [o.data["text/plain"] for c in doc.cells for o in c.outputs]
        assert got == outputs, got
    return {"fare-saved":fare, "fare-fresh":clean, "points":points_a, "tax":tax}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="replace only the four synthetic fixtures")
    options = parser.parse_args()
    with tempfile.TemporaryDirectory() as folder:
        os.environ.update(IPYTHONDIR=folder, JUPYTER_RUNTIME_DIR=folder)
        notebooks = make(folder)
        for name, notebook in notebooks.items():
            target = ROOT / "examples" / "order" / (name + ".ipynb")
            raw = nb.writes(notebook, version=4) + "\n"
            if options.write:
                target.parent.mkdir(exist_ok=True)
                target.write_bytes(raw.encode("utf-8"))
            if raw != target.read_text(encoding="utf-8"):
                raise ValueError("Fixture differs: " + name)
            print(name, "counters", [cell.execution_count for cell in notebook.cells])
