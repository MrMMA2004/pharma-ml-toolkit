/** §22.5's sample inspector — the clicked row's own metadata.

 *
 * Extracted from the ML workspace verbatim (part21 §3.1): the point's
 * own row identity, SMILES when the dataset carried structures,
 * actual, predicted, residual, and the model/dataset context — never
 * a plot position or an array index.
 *
 * part23 §5.3 — the complete available record: when the answer
 * carried a probability block, the selected row's own class
 * probabilities ride along (the response-level block is positionally
 * aligned with the evaluation rows — the backend builds both over the
 * same first-rows range).  The field stays hidden when the block or
 * the row position is absent — never a fabricated score.
 *
 * part27 Phase 10 — the compact modal upgrade: the inspector opens as
 * a native ``<dialog>`` (the standards-clean compact modal — never
 * fullscreen): the browser's own modal semantics (focus containment,
 * Escape-to-close, the top layer) where ``showModal`` is available,
 * the ``open``-attribute lane where it is not (the deterministic test
 * environment); the initial focus lands on the dialog's own Clear
 * action, and the labels are screen-reader-named.
 *
 * part27 Phase 10 — the structure lane: the row's own SMILES is
 * depicted through the real RDKit 2D drawing route
 * (``POST /api/v1/chemistry/structure/svg``) and rendered as an
 * image; an absent SMILES, a loading depiction and a refused
 * depiction each get their own explicit state (never a blank box, never
 * a placeholder image).  The SMILES text itself stays visible under
 * the drawing — the textual alternative to the molecular drawing.
 */
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { chemistryApi, type StructureSvgAnswer } from "@/services/chemistry/client";
import type {
  EvaluationRow,
  ProbabilitiesBlock,
} from "@/services/ml/client";

import { formatEvalValue } from "./formatValue";

export interface EvalRowInspectorProps {
  readonly row: EvaluationRow | null;
  readonly target: string;
  readonly task: string;
  readonly modelId: string;
  readonly datasetId: string | null;
  /** part23 §5.3 — the answer's probability block (optional). */
  readonly probabilities?: ProbabilitiesBlock | null;
  /** part23 §5.3 — the selected row's position in the evaluation
   *  rows (the stable mapping into the probability block). */
  readonly rowIndex?: number | null;
  /** part27 Phase 10 — the target's units when the answer carried
   *  them (``null`` = the honest absent state). */
  readonly targetUnits?: string | null;
  /** part27 Phase 10 — the source column the structures came from
   *  (the answer's own provenance; ``null`` when the dataset carried
   *  no SMILES column). */
  readonly smilesColumn?: string | null;
  readonly onClear: () => void;
}

/** The row's own class-probability readout, or null when absent. */
function formatProbabilities(
  probabilities: ProbabilitiesBlock | null | undefined,
  rowIndex: number | null | undefined,
): string | null {
  if (probabilities === null || probabilities === undefined) return null;
  if (rowIndex === null || rowIndex === undefined || rowIndex < 0) {
    return null;
  }
  const vector = probabilities.rows[rowIndex];
  if (vector === undefined) return null;
  return probabilities.classes
    .map((cls, i) => {
      const p = vector[i];
      return `${formatEvalValue(cls)}=${typeof p === "number" ? p.toFixed(3) : "—"}`;
    })
    .join(" · ");
}

/** The SVG document as a renderable image data URI. */
function structureDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function EvalRowInspector({
  row,
  target,
  task,
  modelId,
  datasetId,
  probabilities,
  rowIndex,
  targetUnits = null,
  smilesColumn = null,
  onClear,
}: EvalRowInspectorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // part27 Phase 10 — the structure lane state, keyed on the row's
  // own SMILES (a row change refetches; an absent SMILES never fetches)
  const [structure, setStructure] = useState<StructureSvgAnswer | null>(null);
  const [structureBusy, setStructureBusy] = useState(false);
  const [structureError, setStructureError] = useState<string | null>(null);

  const rowSmiles = row?.smiles ?? null;

  useEffect(() => {
    if (rowSmiles === null) {
      setStructure(null);
      setStructureBusy(false);
      setStructureError(null);
      return;
    }
    let cancelled = false;
    setStructure(null);
    setStructureError(null);
    setStructureBusy(true);
    chemistryApi
      .structureSvg(rowSmiles)
      .then((answer) => {
        if (!cancelled) {
          setStructure(answer);
          setStructureBusy(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setStructure(null);
          setStructureBusy(false);
          setStructureError(
            error instanceof Error ? error.message : String(error),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [rowSmiles]);

  // the modal semantics: the browser's own showModal (focus
  // containment, Escape, the top layer) where available; the honest
  // open-attribute lane where it is not (the deterministic test
  // environment) with its own Escape handling below
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    if (row !== null) {
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) {
          dialog.showModal();
        }
      } else {
        dialog.setAttribute("open", "");
      }
      // move focus INTO the modal (the keyboard path): the dialog's
      // own closing action first, the dialog element itself as the
      // honest fallback
      const target = dialog.querySelector<HTMLElement>("button");
      if (target !== null) {
        target.focus();
      } else {
        dialog.focus();
      }
    } else {
      dialog.removeAttribute("open");
    }
  }, [row]);

  // the native cancel (Escape on a showModal dialog) and the explicit
  // clear both route to the same clearing action
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    const onCancel = (event: Event) => {
      event.preventDefault();
      onClear();
    };
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [onClear]);

  // part23 §5.3 — hidden (not “—”) when this answer carried no
  // probability block: an absent field never reads as a zero score
  const probabilityLine = formatProbabilities(probabilities, rowIndex);
  const fields: [string, string][] = row === null
    ? []
    : [
        ["row", formatEvalValue(row.name)],
        ["SMILES", row.smiles ?? "—"],
        [
          `actual ${target}${targetUnits !== null ? ` (${targetUnits})` : ""}`,
          formatEvalValue(row.actual),
        ],
        [
          `predicted${targetUnits !== null ? ` (${targetUnits})` : ""}`,
          formatEvalValue(row.predicted),
        ],
        ["residual", row.residual === null ? "—" : row.residual.toFixed(4)],
      ];
  if (row !== null) {
    if (probabilityLine !== null) {
      fields.push(["class probabilities", probabilityLine]);
    }
    fields.push(
      ["task", task],
      ["model", modelId],
      ["dataset", datasetId ?? "—"],
    );
    if (smilesColumn !== null) {
      fields.push(["structures from", smilesColumn]);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="eval-row-inspector-title"
      className="mt-3 max-h-[70vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] p-4 text-[var(--color-foreground)]"
      onKeyDown={(event) => {
        // the open-attribute lane's own Escape handling (the native
        // modal lane covers Escape through its cancel event above)
        if (event.key === "Escape") {
          onClear();
        }
      }}
    >
      {row === null ? null : (
        <>
          <div className="flex items-center justify-between">
            <p
              id="eval-row-inspector-title"
              className="text-xs font-medium text-[var(--color-foreground)]"
            >
              Selected sample (the point&apos;s own metadata)
            </p>
            <Button
              size="sm"
              variant="outline"
              // the initial focus lands on the dialog's own closing
              // action (the keyboard path into the modal's controls)
              autoFocus
              onClick={onClear}
            >
              Clear
            </Button>
          </div>

          {/* part27 Phase 10 — the structure lane: the real RDKit 2D
              drawing of the row's own SMILES, each state explicit */}
          <div className="mt-3">
            {rowSmiles === null ? (
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                no SMILES carried by this dataset — no structure available
              </p>
            ) : structureBusy ? (
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                depicting the 2D structure…
              </p>
            ) : structure !== null ? (
              <img
                src={structureDataUri(structure.svg)}
                alt="the 2D structure of the selected sample's own SMILES"
                width={structure.width}
                height={structure.height}
                data-testid="eval-row-structure"
              />
            ) : (
              <p
                className="text-[11px] text-[var(--color-muted-foreground)]"
                data-testid="eval-row-structure-error"
              >
                structure unavailable: {structureError}
              </p>
            )}
            {/* the textual alternative to the molecular drawing: the
                SMILES string itself, always visible */}
            <p className="mt-1 break-all text-[11px] text-[var(--color-muted-foreground)]">
              {rowSmiles ?? "—"}
            </p>
          </div>

          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            {fields.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {label}
                </dt>
                <dd
                  className="truncate text-[11px] font-medium text-[var(--color-foreground)]"
                  title={value}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </dialog>
  );
}
