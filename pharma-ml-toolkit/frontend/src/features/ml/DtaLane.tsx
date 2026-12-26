/**
 * Focused lane extracted from MLPage (part35 Phase 3): the dataset-free
 * drug-target interaction featurization lane.
 */
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DTA_MAX_PAIRS,
  mlApi,
  type DtaFeaturesResponse,
  type DtaPairCard,
  type DtaRegistryResponse,
} from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import { fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

/** One drug–target pair card — the honest per-row verdict (the
 * ligand validity + the protein composition + the affinity presence). */
function DtaPairCardView({ row }: { row: DtaPairCard }) {
  const topAac = Object.entries(row.protein_row.aac)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-[var(--color-foreground)]">
          {row.smiles}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {row.valid ? "kept" : "dropped (invalid SMILES)"}
        </span>
        {row.affinity !== null ? (
          <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
            affinity {row.affinity}
          </span>
        ) : null}
      </div>
      <div className="mt-2 grid gap-x-6 gap-y-1 text-xs md:grid-cols-2">
        <div>
          <p className="text-[var(--color-muted-foreground)]">
            protein ({row.protein_row.prot_length} residues):{" "}
            <span className="font-mono">
              {row.protein.slice(0, 24)}
              {row.protein.length > 24 ? "…" : ""}
            </span>
          </p>
          <p className="mt-1 text-[var(--color-muted-foreground)]">
            standard{" "}
            {(row.protein_row.prot_standard_fraction * 100).toFixed(1)}% ·
            non-standard{" "}
            {(row.protein_row.prot_nonstandard_fraction * 100).toFixed(1)}%
          </p>
        </div>
        <div>
          <p className="text-[var(--color-muted-foreground)]">
            top AAC components:
          </p>
          <div className="mt-1 space-y-1">
            {topAac.map(([symbol, fraction]) => (
              <div key={symbol} className="flex items-center gap-2">
                <span className="w-8 shrink-0 font-mono text-[var(--color-foreground)]">
                  {symbol}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-muted)]">
                  <span
                    className="block h-full rounded-full bg-[var(--color-primary)]"
                    style={{
                      width: `${Math.max(0, Math.min(100, fraction * 100)).toFixed(1)}%`,
                    }}
                  />
                </span>
                <span className="w-12 shrink-0 text-right font-mono text-[var(--color-foreground)]">
                  {(fraction * 100).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

function ErrorBanner({ message }: { message: string }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{t.mlSelectDataset.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

export function DtaLane({
  dtaRegistry,
  onResult,
}: {
  dtaRegistry: DtaRegistryResponse | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const { t } = useTranslation();
  const dtaStrings = t.mlDta;

  // stage 11b: the drug–target interaction lane (part13 Phase 5 —
  // DeepDTA's alphabets + the paired ECFP/AAC featurization, dataset-free)
  const [dtaPairsText, setDtaPairsText] = useState(
    "CCO,MKTAYIAKQRQISFVKSHFSRQ,5.0\nCCN,GAVLILKKGGSSHHTRPFSL,5.5\nCCC,ACDEFGHIKLMNPQRSTVWY,6.0",
  );
  const [dtaDipeptides, setDtaDipeptides] = useState(false);
  const [dtaError, setDtaError] = useState<string | null>(null);
  const [dtaBusy, setDtaBusy] = useState(false);
  const [dtaResult, setDtaResult] = useState<DtaFeaturesResponse | null>(null);


  // stage 12: the DTA paired featurization (sync light compute — one
  // button, client-side validation first, the honest per-row verdicts;
  // the backend's own 422s surface verbatim)
  const handleDtaFeatures = useCallback(async () => {
    const lines = dtaPairsText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length === 0) {
      setDtaResult(null);
      setDtaError("the DTA lane needs at least one SMILES,PROTEIN line");
      return;
    }
    if (lines.length > DTA_MAX_PAIRS) {
      setDtaResult(null);
      setDtaError(
        `the route caps a batch at ${DTA_MAX_PAIRS} pairs; got ${lines.length}`,
      );
      return;
    }
    const pairs: {
      smiles: string;
      protein: string;
      affinity?: number;
    }[] = [];
    for (const [i, line] of lines.entries()) {
      const fields = line.split(",").map((field) => field.trim());
      const [smilesField, proteinField, affinityField] = fields;
      if (
        smilesField === undefined ||
        proteinField === undefined ||
        smilesField.length === 0 ||
        proteinField.length === 0
      ) {
        setDtaResult(null);
        setDtaError(
          `line ${i + 1} needs at least SMILES,PROTEIN (affinity is the optional third field)`,
        );
        return;
      }
      const pair: {
        smiles: string;
        protein: string;
        affinity?: number;
      } = { smiles: smilesField, protein: proteinField };
      if (affinityField !== undefined && affinityField.length > 0) {
        const affinity = Number(affinityField);
        if (!Number.isFinite(affinity)) {
          setDtaResult(null);
          setDtaError(`line ${i + 1}: the affinity must be a finite number`);
          return;
        }
        pair.affinity = affinity;
      }
      pairs.push(pair);
    }
    setDtaBusy(true);
    setDtaError(null);
    try {
      const response = await mlApi.dtaFeatures(pairs, dtaDipeptides);
      setDtaResult(response);
    } catch (error) {
      setDtaResult(null);
      setDtaError(describeError(error));
    } finally {
      setDtaBusy(false);
    }
  }, [dtaPairsText, dtaDipeptides]);

  useEffect(() => {
    if (onResult === undefined) return;
    if (dtaResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [];
    const title = "Drug-target interaction features";
    rows.push({
      kind: "summary",
      n_pairs: dtaResult.n_pairs,
      n_kept: dtaResult.n_kept,
      n_dropped: dtaResult.n_dropped,
      n_ligand_features: dtaResult.n_ligand_features,
      n_protein_features: dtaResult.n_protein_features,
      n_features: dtaResult.n_features,
      dipeptides: dtaResult.dipeptides,
      affinity: dtaResult.affinity === null ? null : JSON.stringify(dtaResult.affinity),
    });
    for (const pair of dtaResult.rows) {
      rows.push({
        kind: "pair",
        index: pair.index,
        smiles: pair.smiles,
        protein: pair.protein,
        valid: pair.valid,
        affinity: pair.affinity,
      });
    }
    for (const dropped of dtaResult.dropped) {
      rows.push({
        kind: "dropped",
        index: dropped.index,
        smiles: dropped.smiles,
        reason: dropped.reason,
      });
    }
    onResult({ title, rows });
  }, [dtaResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {dtaStrings.introNote}
              {dtaRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(dtaStrings.registryLineTemplate, [
                    String(dtaRegistry.alphabets.protein.n_symbols),
                    String(dtaRegistry.alphabets.smiles_isomeric.n_symbols),
                    String(dtaRegistry.alphabets.smiles_canonical.n_symbols),
                    String(dtaRegistry.ligand_features.n_bits),
                    String(dtaRegistry.protein_features.n_base),
                    String(dtaRegistry.paired_width.base),
                    String(dtaRegistry.paired_width.with_dipeptides),
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(dtaStrings.pairsLabelTemplate, [
                  String(DTA_MAX_PAIRS),
                ])}
                <textarea
                  value={dtaPairsText}
                  onChange={(event) => setDtaPairsText(event.target.value)}
                  rows={4}
                  spellCheck={false}
                  aria-label={dtaStrings.pairsBatchAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
              <div className="flex flex-col items-end gap-2">
                <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                  <input
                    type="checkbox"
                    checked={dtaDipeptides}
                    onChange={(event) => setDtaDipeptides(event.target.checked)}
                  />
                  {dtaStrings.dipeptideToggleLabel}
                </label>
                <Button
                  size="sm"
                  onClick={() => void handleDtaFeatures()}
                  disabled={dtaBusy}
                >
                  {dtaBusy
                    ? dtaStrings.featurizingLabel
                    : dtaStrings.featurizeButton}
                </Button>
              </div>
            </div>
            {dtaError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={dtaError} />
              </div>
            ) : null}
            {dtaResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(dtaStrings.resultLineTemplate, [
                    String(dtaResult.n_pairs),
                    String(dtaResult.n_kept),
                    String(dtaResult.n_dropped),
                    String(dtaResult.n_features),
                    String(dtaResult.n_ligand_features),
                    String(dtaResult.n_protein_features),
                  ])}
                  {dtaResult.affinity !== null
                    ? fmtN(dtaStrings.affinitySuffixTemplate, [
                        String(dtaResult.affinity.n),
                        String(dtaResult.affinity.min),
                        String(dtaResult.affinity.max),
                        dtaResult.affinity.mean.toFixed(2),
                      ])
                    : dtaStrings.noAffinitySuffix}
                </p>
                {dtaResult.rows.map((row) => (
                  <DtaPairCardView
                    key={`${row.index}-${row.smiles}`}
                    row={row}
                  />
                ))}
                {dtaResult.dropped.map((drop) => (
                  <p
                    key={`dropped-${drop.index}`}
                    className="mt-1 text-xs text-[var(--color-muted-foreground)]"
                  >
                    {fmtN(dtaStrings.droppedRowTemplate, [
                      String(drop.index + 1),
                      drop.smiles,
                      drop.reason,
                    ])}
                  </p>
                ))}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(dtaStrings.provenanceLineTemplate, [
                    dtaResult.provenance.backend,
                    String(dtaResult.provenance.shipped_checkpoints),
                    dtaResult.provenance.disclaimer,
                  ])}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}
