/**
 * Focused lane extracted from MLPage (part35 Phase 3): the ADMET
 * profile scorecard and the molecule MPO ranking card.
 */
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  ADMET_MAX_SMILES,
  MPO_MAX_SMILES,
  mlApi,
  type AdmetEndpointsResponse,
  type AdmetScoreResponse,
  type AdmetScoreRow,
  type MpoConstraintRequest,
  type MpoRegistryResponse,
  type MpoScoreResponse,
} from "@/services/ml/client";
import { ApiError } from "@/services/api/client";
import { fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

type MpoConstraintDraft = {
  property: string;
  goal: "maximize" | "minimize" | "target" | "range";
  low: string;
  high: string;
  target: string;
  weight: string;
  exponent: string;
  required: boolean;
};

const MPO_DEFAULT_CONSTRAINTS: readonly MpoConstraintDraft[] = [
  {
    property: "QED",
    goal: "maximize",
    low: "0",
    high: "1",
    target: "",
    weight: "1",
    exponent: "1",
    required: false,
  },
  {
    property: "molecular_weight",
    goal: "range",
    low: "100",
    high: "500",
    target: "",
    weight: "1",
    exponent: "1",
    required: false,
  },
];

const MPO_GOAL_OPTIONS = ["maximize", "minimize", "target", "range"] as const;
const MPO_FALLBACK_PROPERTIES = [
  "molecular_weight",
  "logP",
  "hydrogen_bond_acceptors",
  "hydrogen_bond_donors",
  "Lipinski",
  "QED",
  "stereo_centers",
  "tpsa",
  "PAINS_alert",
  "BRENK_alert",
  "NIH_alert",
] as const;

/** The physchem panel's own display order (11 properties, the
 * backend's own key set — never renamed here). */
const ADMET_PHYSCHEM_ORDER: readonly string[] = [
  "molecular_weight",
  "logP",
  "hydrogen_bond_acceptors",
  "hydrogen_bond_donors",
  "Lipinski",
  "QED",
  "stereo_centers",
  "tpsa",
  "PAINS_alert",
  "BRENK_alert",
  "NIH_alert",
] as const;

const ADMET_PHYSCHEM_LABELS: Readonly<Record<string, string>> = {
  molecular_weight: "MW (Da)",
  logP: "Crippen LogP",
  hydrogen_bond_acceptors: "H-bond acceptors",
  hydrogen_bond_donors: "H-bond donors",
  Lipinski: "Lipinski (of 4)",
  QED: "QED",
  stereo_centers: "stereo centres",
  tpsa: "TPSA (A²)",
  PAINS_alert: "PAINS alerts",
  BRENK_alert: "BRENK alerts",
  NIH_alert: "NIH alerts",
};

/** One molecule's ADMET scorecard row — the honest per-row verdict. */
function AdmetMoleculeCard({ row }: { row: AdmetScoreRow }) {
  if (!row.valid) {
    return (
      <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-[var(--color-foreground)]">
            {row.smiles}
          </span>
          <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
            invalid SMILES — reported per-row
          </span>
        </div>
        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
          {row.error}
        </p>
      </div>
    );
  }
  const alertTotal =
    (row.physchem["PAINS_alert"] ?? 0) +
    (row.physchem["BRENK_alert"] ?? 0) +
    (row.physchem["NIH_alert"] ?? 0);
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-[var(--color-foreground)]">
          {row.smiles}
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          valid
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          Lipinski {row.physchem["Lipinski"] ?? 0}/4
        </span>
        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
          {alertTotal} structural alerts (PAINS/BRENK/NIH)
        </span>
      </div>
      <div className="mt-2 grid gap-x-6 gap-y-1 md:grid-cols-2">
        <table className="w-full border-collapse text-xs">
          <tbody>
            {ADMET_PHYSCHEM_ORDER.slice(0, 6).map((key) => (
              <tr key={key}>
                <td className="py-0.5 pr-3 text-[var(--color-muted-foreground)]">
                  {ADMET_PHYSCHEM_LABELS[key] ?? key}
                </td>
                <td className="py-0.5 text-right font-mono text-[var(--color-foreground)]">
                  {(row.physchem[key] ?? 0).toFixed(
                    key === "molecular_weight" || key === "tpsa" ? 1 : 2,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full border-collapse text-xs">
          <tbody>
            {ADMET_PHYSCHEM_ORDER.slice(6).map((key) => (
              <tr key={key}>
                <td className="py-0.5 pr-3 text-[var(--color-muted-foreground)]">
                  {ADMET_PHYSCHEM_LABELS[key] ?? key}
                </td>
                <td className="py-0.5 text-right font-mono text-[var(--color-foreground)]">
                  {(row.physchem[key] ?? 0).toFixed(
                    key === "tpsa" ? 1 : 2,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        Radial summary (0–100, DrugBank percentiles — the offline stand-ins)
      </p>
      <div className="mt-1 space-y-1">
        {Object.entries(row.radial).map(([label, score]) => (
          <div key={label} className="flex items-center gap-2">
            <span className="w-44 shrink-0 text-xs text-[var(--color-muted-foreground)]">
              {label}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-muted)]">
              <span
                className="block h-full rounded-full bg-[var(--color-primary)]"
                style={{ width: `${Math.max(0, Math.min(100, score)).toFixed(1)}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-right font-mono text-xs text-[var(--color-foreground)]">
              {score.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        low-confidence endpoints (vendor&apos;s own &lt;0.6 quality rule):{" "}
        {row.low_confidence_endpoints.length > 0
          ? row.low_confidence_endpoints.join(", ")
          : "none"}
      </p>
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

export function AdmetProfileLane({
  admetRegistry,
  mpoRegistry,
  onResult,
}: {
  admetRegistry: AdmetEndpointsResponse | null;
  mpoRegistry: MpoRegistryResponse | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const { t } = useTranslation();
  const admetStrings = t.mlAdmet;
  const mpoStrings = t.mlMpo;

  // stage 10c: the ADMET profile (part13 Phase 5 — the vendored
  // admet_ai registry + the per-molecule physchem panel, dataset-free)
  const [admetSmilesText, setAdmetSmilesText] = useState(
    "CC(=O)Oc1ccccc1C(=O)O\nCN1C=NC2=C1C(=O)N(C)C(=O)N2C",
  );
  const [admetError, setAdmetError] = useState<string | null>(null);
  const [admetBusy, setAdmetBusy] = useState(false);
  const [admetResult, setAdmetResult] = useState<AdmetScoreResponse | null>(null);

  // stage 10c (part34 Phase 5): the molecule-level MPO card — ranks a
  // SMILES batch against property constraints through ml/mpo.py
  const [mpoSmilesText, setMpoSmilesText] = useState(
    "CC(=O)Oc1ccccc1C(=O)O\nCN1C=NC2=C1C(=O)N(C)C(=O)N2C\nnot-a-smiles",
  );
  const [mpoConstraints, setMpoConstraints] = useState<
    readonly MpoConstraintDraft[]
  >(() => MPO_DEFAULT_CONSTRAINTS.map((c) => ({ ...c })));
  const [mpoError, setMpoError] = useState<string | null>(null);
  const [mpoBusy, setMpoBusy] = useState(false);
  const [mpoResult, setMpoResult] = useState<MpoScoreResponse | null>(null);

  const mpoPropertyOptions =
    mpoRegistry?.physchem_properties ?? MPO_FALLBACK_PROPERTIES;
  const mpoGoalOptions = mpoRegistry?.goals ?? MPO_GOAL_OPTIONS;

  // stage 10c: the ADMET scorecard (sync light compute — one button,
  // client-side validation first, the honest per-row verdicts)
  const handleAdmetScore = useCallback(async () => {
    const smiles = admetSmilesText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (smiles.length === 0) {
      setAdmetResult(null);
      setAdmetError("the ADMET panel needs at least one SMILES line");
      return;
    }
    if (smiles.length > ADMET_MAX_SMILES) {
      setAdmetResult(null);
      setAdmetError(
        `the route caps a batch at ${ADMET_MAX_SMILES} SMILES; got ${smiles.length}`,
      );
      return;
    }
    setAdmetBusy(true);
    setAdmetError(null);
    try {
      const response = await mlApi.admetScore(smiles);
      setAdmetResult(response);
    } catch (error) {
      setAdmetResult(null);
      setAdmetError(describeError(error));
    } finally {
      setAdmetBusy(false);
    }
  }, [admetSmilesText]);

  // stage 10c (part34 Phase 5): the molecule MPO score submission —
  // client-side parsing first, then the real /api/v1/mpo/score route
  const handleMpoScore = useCallback(async () => {
    const smiles = mpoSmilesText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (smiles.length === 0) {
      setMpoResult(null);
      setMpoError(mpoStrings.emptySmilesError);
      return;
    }
    if (smiles.length > MPO_MAX_SMILES) {
      setMpoResult(null);
      setMpoError(
        fmtN(mpoStrings.tooManySmilesErrorTemplate, [
          String(MPO_MAX_SMILES),
          String(smiles.length),
        ]),
      );
      return;
    }
    const constraints: MpoConstraintRequest[] = [];
    for (const [i, draft] of mpoConstraints.entries()) {
      const property = draft.property.trim();
      const low = draft.low.trim() === "" ? null : Number(draft.low);
      const high = draft.high.trim() === "" ? null : Number(draft.high);
      const target = draft.target.trim() === "" ? null : Number(draft.target);
      const weight = draft.weight.trim() === "" ? 1 : Number(draft.weight);
      const exponent = draft.exponent.trim() === "" ? 1 : Number(draft.exponent);
      const boundsOk =
        low !== null &&
        high !== null &&
        Number.isFinite(low) &&
        Number.isFinite(high) &&
        Number.isFinite(weight) &&
        Number.isFinite(exponent) &&
        (draft.goal !== "target" ||
          (target !== null && Number.isFinite(target)));
      if (!property || !boundsOk) {
        setMpoResult(null);
        setMpoError(
          fmtN(mpoStrings.invalidConstraintErrorTemplate, [String(i + 1)]),
        );
        return;
      }
      constraints.push({
        property,
        goal: draft.goal,
        low,
        high,
        target: draft.goal === "target" ? target : null,
        weight,
        exponent,
        required: draft.required,
      });
    }
    if (constraints.length === 0) {
      setMpoResult(null);
      setMpoError(
        fmtN(mpoStrings.invalidConstraintErrorTemplate, ["1"]),
      );
      return;
    }
    setMpoBusy(true);
    setMpoError(null);
    try {
      const response = await mlApi.mpoScore({ smiles, constraints });
      setMpoResult(response);
    } catch (error) {
      setMpoResult(null);
      setMpoError(describeError(error));
    } finally {
      setMpoBusy(false);
    }
  }, [mpoSmilesText, mpoConstraints, mpoStrings]);

  useEffect(() => {
    if (onResult === undefined) return;
    if (admetResult === null && mpoResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [];
    const title = admetResult !== null ? "ADMET scorecard" : "Molecule MPO";
    if (admetResult !== null) {
      for (const molecule of admetResult.molecules) {
        if (molecule.valid) {
          rows.push({
            smiles: molecule.smiles,
            valid: true,
            ...molecule.physchem,
            ...molecule.radial,
            low_confidence_endpoints:
              molecule.low_confidence_endpoints.join(", "),
          });
        } else {
          rows.push({
            smiles: molecule.smiles,
            valid: false,
            error: molecule.error,
          });
        }
      }
    }
    if (mpoResult !== null) {
      for (const [i, row] of mpoResult.rows.entries()) {
        rows.push({
          kind: "mpo_row",
          rank: i + 1,
          smiles: row.smiles,
          score: row.score,
          feasible: row.feasible,
          properties: JSON.stringify(row.properties),
          violations: row.violations.join("; "),
        });
      }
      for (const bad of mpoResult.invalid_rows) {
        rows.push({
          kind: "mpo_invalid",
          row: bad.row,
          smiles: bad.smiles,
          reason: bad.reason,
        });
      }
    }
    onResult({ title, rows });
  }, [admetResult, mpoResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {admetStrings.introNote}
              {admetRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(admetStrings.registryLineTemplate, [
                    String(admetRegistry.endpoints.length),
                    String(admetRegistry.categories.length),
                    admetRegistry.categories.join(" · "),
                    String(admetRegistry.low_confidence_endpoints.length),
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(admetStrings.smilesLabelTemplate, [
                  String(ADMET_MAX_SMILES),
                ])}
                <textarea
                  value={admetSmilesText}
                  onChange={(event) => setAdmetSmilesText(event.target.value)}
                  rows={3}
                  spellCheck={false}
                  aria-label={admetStrings.smilesBatchAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
              <div className="flex items-end">
                <Button
                  size="sm"
                  onClick={() => void handleAdmetScore()}
                  disabled={admetBusy}
                >
                  {admetBusy
                    ? admetStrings.scoringLabel
                    : admetStrings.scoreButton}
                </Button>
              </div>
            </div>
            {admetError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={admetError} />
              </div>
            ) : null}
            {admetResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(admetStrings.resultLineTemplate, [
                    String(admetResult.n_valid),
                    String(admetResult.n_invalid),
                    admetResult.provenance.backend,
                    String(admetResult.provenance.shipped_ensembles),
                  ])}
                </p>
                {admetResult.molecules.map((row) => (
                  <AdmetMoleculeCard key={row.smiles} row={row} />
                ))}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {admetResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <h3 className="text-sm font-semibold">
              {mpoStrings.cardTitle}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {mpoStrings.introNote}
              {mpoRegistry !== null ? (
                <>
                  {" "}
                  {fmtN(mpoStrings.registryLineTemplate, [
                    String(mpoRegistry.goals.length),
                    String(mpoRegistry.physchem_properties.length),
                    mpoRegistry.schema,
                  ])}
                </>
              ) : null}
            </p>
            <div className="mt-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(mpoStrings.smilesLabelTemplate, [
                  String(MPO_MAX_SMILES),
                ])}
                <textarea
                  value={mpoSmilesText}
                  onChange={(event) => setMpoSmilesText(event.target.value)}
                  rows={3}
                  spellCheck={false}
                  aria-label={mpoStrings.smilesAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
                />
              </label>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-semibold">
                  {mpoStrings.constraintsTitle}
                </h4>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setMpoConstraints((current) => [
                      ...current,
                      {
                        property: "tpsa",
                        goal: "maximize",
                        low: "0",
                        high: "140",
                        target: "",
                        weight: "1",
                        exponent: "1",
                        required: false,
                      },
                    ])
                  }
                >
                  {mpoStrings.addConstraintButton}
                </Button>
              </div>
              <div
                className="mt-2 overflow-x-auto"
                role="group"
                aria-label={mpoStrings.constraintsAria}
              >
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr>
                      <th className="px-1 py-1">{mpoStrings.colProperty}</th>
                      <th className="px-1 py-1">{mpoStrings.colGoal}</th>
                      <th className="px-1 py-1">{mpoStrings.colLow}</th>
                      <th className="px-1 py-1">{mpoStrings.colHigh}</th>
                      <th className="px-1 py-1">{mpoStrings.colTarget}</th>
                      <th className="px-1 py-1">{mpoStrings.colWeight}</th>
                      <th className="px-1 py-1">{mpoStrings.colRequired}</th>
                      <th className="px-1 py-1">{mpoStrings.colActions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mpoConstraints.map((draft, index) => (
                      <tr key={index}>
                        <td className="px-1 py-1">
                          <select
                            value={draft.property}
                            aria-label={fmtN(mpoStrings.propertyAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, property: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          >
                            {mpoPropertyOptions.map((prop) => (
                              <option key={prop} value={prop}>
                                {prop}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          <select
                            value={draft.goal}
                            aria-label={fmtN(mpoStrings.goalAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? {
                                        ...item,
                                        goal: event.target.value as MpoConstraintDraft["goal"],
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          >
                            {mpoGoalOptions.map((goal) => (
                              <option key={goal} value={goal}>
                                {goal}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.low}
                            aria-label={fmtN(mpoStrings.lowAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, low: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.high}
                            aria-label={fmtN(mpoStrings.highAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, high: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.target}
                            aria-label={fmtN(mpoStrings.targetAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, target: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            step="any"
                            value={draft.weight}
                            aria-label={fmtN(mpoStrings.weightAriaTemplate, [
                              String(index + 1),
                            ])}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, weight: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            className="w-16 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-1"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="checkbox"
                            checked={draft.required}
                            onChange={(event) =>
                              setMpoConstraints((current) =>
                                current.map((item, i) =>
                                  i === index
                                    ? { ...item, required: event.target.checked }
                                    : item,
                                ),
                              )
                            }
                          />
                        </td>
                        <td className="px-1 py-1">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={fmtN(
                              mpoStrings.removeConstraintAriaTemplate,
                              [String(index + 1)],
                            )}
                            onClick={() =>
                              setMpoConstraints((current) =>
                                current.filter((_, i) => i !== index),
                              )
                            }
                          >
                            ×
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => void handleMpoScore()}
                disabled={mpoBusy}
              >
                {mpoBusy ? mpoStrings.scoringLabel : mpoStrings.scoreButton}
              </Button>
            </div>
            {mpoError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={mpoError} />
              </div>
            ) : null}
            {mpoResult !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(mpoStrings.resultLineTemplate, [
                    String(mpoResult.n_rows),
                    String(mpoResult.n_valid),
                    String(mpoResult.n_invalid),
                    String(mpoResult.n_feasible),
                    mpoResult.provenance.backend,
                    String(mpoResult.provenance.shipped_models),
                  ])}
                </p>
                {mpoResult.best !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-foreground)]">
                    {fmtN(mpoStrings.bestLineTemplate, [
                      mpoResult.best.smiles,
                      mpoResult.best.score.toFixed(3),
                    ])}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {mpoStrings.noFeasible}
                  </p>
                )}
                {mpoResult.invalid_rows.length > 0 ? (
                  <div className="mt-3">
                    <h5 className="text-xs font-semibold">
                      {mpoStrings.invalidTitle}
                    </h5>
                    <ul className="mt-1 space-y-1 text-xs text-[var(--color-muted-foreground)]">
                      {mpoResult.invalid_rows.map((bad) => (
                        <li key={`${bad.row}-${bad.smiles}`}>
                          {fmtN(mpoStrings.invalidRowTemplate, [
                            String(bad.row),
                            bad.smiles,
                            bad.reason,
                          ])}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {mpoResult.rows.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <h5 className="text-xs font-semibold">
                      {fmtN(mpoStrings.rankingTitleTemplate, [
                        String(mpoResult.rows.length),
                        String(mpoResult.n_valid),
                        mpoResult.rows_truncated
                          ? mpoStrings.truncatedSuffix
                          : "",
                      ])}
                    </h5>
                    <table className="mt-1 w-full text-left text-xs">
                      <thead>
                        <tr>
                          <th className="px-1 py-1">{mpoStrings.colRank}</th>
                          <th className="px-1 py-1">{mpoStrings.colSmiles}</th>
                          <th className="px-1 py-1">{mpoStrings.colScore}</th>
                          <th className="px-1 py-1">{mpoStrings.colFeasible}</th>
                          <th className="px-1 py-1">{mpoStrings.colViolations}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {mpoResult.rows.map((row, index) => (
                          <tr key={`${row.row}-${row.smiles}`}>
                            <td className="px-1 py-1">{index + 1}</td>
                            <td className="px-1 py-1 font-mono">{row.smiles}</td>
                            <td className="px-1 py-1">{row.score.toFixed(3)}</td>
                            <td className="px-1 py-1">
                              {row.feasible ? "yes" : "no"}
                            </td>
                            <td className="px-1 py-1">
                              {row.violations.join("; ")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {mpoResult.provenance.disclaimer}
                </p>
              </>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}
