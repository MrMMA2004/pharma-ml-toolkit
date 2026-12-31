#!/usr/bin/env python3
"""Union-resolve the DatasetsPage.tsx visualize-stage conflict.

Keeps the image-lab branch's figures lane AND the matrix-visualization
branch's imageLabStageResult extra rows/artifacts in one result object.
"""
import re

PATH = "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/datasets/DatasetsPage.tsx"

HUNK1_UNION = """      const extraRows = imageLabStageResult?.rows ?? [];
      const extraArtifacts = imageLabStageResult?.artifacts ?? [];
      const mergedRows = [...rows, ...extraRows];
      const mergedArtifacts = [...artifacts, ...extraArtifacts];
      return (
        mergedRows.length > 0 ||
        figures.length > 0 ||
        mergedArtifacts.length > 0
      )
        ? {
            title: "Dataset visualization",
            rows: mergedRows,
            figures,
            artifacts: mergedArtifacts,
          }"""

HUNK2_UNION = """    imageLabResult,
    similarityBenchmarkResult,
    imageLabStageResult,"""

BLOCK_RE = re.compile(r"<<<<<<< HEAD\n(.*?)\n=======\n(.*?)\n>>>>>>> [^\n]*\n", re.S)


def main() -> int:
    with open(PATH, encoding="utf-8") as fh:
        text = fh.read()

    blocks = list(BLOCK_RE.finditer(text))
    if len(blocks) != 2:
        print(f"expected 2 conflict blocks, found {len(blocks)}")
        return 1

    # hunk 1: return-shape union; hunk 2: dependency-list union
    text = (
        text[: blocks[0].start()]
        + HUNK1_UNION
        + text[blocks[0].end() : blocks[1].start()]
        + HUNK2_UNION
        + text[blocks[1].end() :]
    )

    if "<<<<<<<" in text or ">>>>>>>" in text:
        print("markers still present after resolution")
        return 1

    with open(PATH, "w", encoding="utf-8") as fh:
        fh.write(text)
    print("union resolution applied to", PATH)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
