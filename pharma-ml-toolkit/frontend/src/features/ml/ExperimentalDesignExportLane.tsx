import { ArrowDownToLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PlotlyFigure } from "@/components/charts/PlotlyFigure";
import { fmtN } from "@/services/i18n";
import type { RsmGoalSpec } from "@/services/ml/client";
import { ErrorBanner } from "@/features/ml/MLPageHelperViews";

type ExperimentalDesignStageProps = {
  readonly datasets: any;
  readonly doeStrings: any;
  readonly handleRsmContour: any;
  readonly handleRsmDesign: any;
  readonly handleRsmExport: any;
  readonly handleRsmFit: any;
  readonly handleRsmOptimize: any;
  readonly handleRsmPredict: any;
  readonly rsmAlphaType: any;
  readonly rsmBlocks: any;
  readonly rsmCenterPoints: any;
  readonly rsmConfidence: any;
  readonly rsmContourBusy: any;
  readonly rsmContourError: any;
  readonly rsmContourGrid: any;
  readonly rsmContourMode: any;
  readonly rsmContourPairX: any;
  readonly rsmContourPairY: any;
  readonly rsmContourResponse: any;
  readonly rsmContourResult: any;
  readonly rsmDatasetId: any;
  readonly rsmDesignBusy: any;
  readonly rsmDesignError: any;
  readonly rsmDesignKey: any;
  readonly rsmDesignResult: any;
  readonly rsmExportArtifact: any;
  readonly rsmFactorRows: any;
  readonly rsmFitBusy: any;
  readonly rsmFitError: any;
  readonly rsmFitResult: any;
  readonly rsmGoalChoices: any;
  readonly rsmModels: any;
  readonly rsmOptimizeBusy: any;
  readonly rsmOptimizeError: any;
  readonly rsmOptimizeResult: any;
  readonly rsmPredictBusy: any;
  readonly rsmPredictError: any;
  readonly rsmPredictModelId: any;
  readonly rsmPredictResult: any;
  readonly rsmPredictText: any;
  readonly rsmRandomize: any;
  readonly rsmRegistry: any;
  readonly rsmResponseColumns: any;
  readonly rsmSeed: any;
  readonly setRsmAlphaType: any;
  readonly setRsmBlocks: any;
  readonly setRsmCenterPoints: any;
  readonly setRsmConfidence: any;
  readonly setRsmContourGrid: any;
  readonly setRsmContourMode: any;
  readonly setRsmContourPairX: any;
  readonly setRsmContourPairY: any;
  readonly setRsmContourResponse: any;
  readonly setRsmDatasetId: any;
  readonly setRsmDesignKey: any;
  readonly setRsmFactorRows: any;
  readonly setRsmGoalChoices: any;
  readonly setRsmPredictModelId: any;
  readonly setRsmPredictText: any;
  readonly setRsmRandomize: any;
  readonly setRsmResponseColumns: any;
  readonly setRsmSeed: any;
};

export function ExperimentalDesignStage({
  datasets,
  doeStrings,
  handleRsmContour,
  handleRsmDesign,
  handleRsmExport,
  handleRsmFit,
  handleRsmOptimize,
  handleRsmPredict,
  rsmAlphaType,
  rsmBlocks,
  rsmCenterPoints,
  rsmConfidence,
  rsmContourBusy,
  rsmContourError,
  rsmContourGrid,
  rsmContourMode,
  rsmContourPairX,
  rsmContourPairY,
  rsmContourResponse,
  rsmContourResult,
  rsmDatasetId,
  rsmDesignBusy,
  rsmDesignError,
  rsmDesignKey,
  rsmDesignResult,
  rsmExportArtifact,
  rsmFactorRows,
  rsmFitBusy,
  rsmFitError,
  rsmFitResult,
  rsmGoalChoices,
  rsmModels,
  rsmOptimizeBusy,
  rsmOptimizeError,
  rsmOptimizeResult,
  rsmPredictBusy,
  rsmPredictError,
  rsmPredictModelId,
  rsmPredictResult,
  rsmPredictText,
  rsmRandomize,
  rsmRegistry,
  rsmResponseColumns,
  rsmSeed,
  setRsmAlphaType,
  setRsmBlocks,
  setRsmCenterPoints,
  setRsmConfidence,
  setRsmContourGrid,
  setRsmContourMode,
  setRsmContourPairX,
  setRsmContourPairY,
  setRsmContourResponse,
  setRsmDatasetId,
  setRsmDesignKey,
  setRsmFactorRows,
  setRsmGoalChoices,
  setRsmPredictModelId,
  setRsmPredictText,
  setRsmRandomize,
  setRsmResponseColumns,
  setRsmSeed,
}: ExperimentalDesignStageProps) {
  return (
    <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {doeStrings.introNote}
            </p>
            {rsmRegistry !== null ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(doeStrings.registryLineTemplate, [
                  rsmRegistry.designs.map((d: any) => d.label).join(" · "),
                  rsmRegistry.goals.join(" / "),
                  rsmRegistry.demo_dataset.name,
                  String(rsmRegistry.demo_dataset.runs),
                  rsmRegistry.demo_dataset.responses.join(" + "),
                ])}
              </p>
            ) : null}

            {/* the factor editor (§6.7's Select Factors / Define Factor
                Ranges — the declared ranges drive the coding) */}
            <div className="mt-4">
              <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                {doeStrings.factorsTitle}
              </p>
              <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[var(--color-muted)] text-left">
                      <th className="px-2 py-1 font-medium">{doeStrings.headerName}</th>
                      <th className="px-2 py-1 font-medium">{doeStrings.headerLow}</th>
                      <th className="px-2 py-1 font-medium">{doeStrings.headerHigh}</th>
                      <th className="px-2 py-1 font-medium">{doeStrings.headerUnit}</th>
                      <th className="px-2 py-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {rsmFactorRows.map((row: any, i: any) => (
                      <tr key={i} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(event) => {
                              setRsmFactorRows((prev: any) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), name: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={fmtN(doeStrings.factorNameAriaTemplate, [String(i + 1)])}
                            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="number"
                            value={row.low}
                            onChange={(event) => {
                              setRsmFactorRows((prev: any) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), low: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={fmtN(doeStrings.factorLowAriaTemplate, [String(i + 1)])}
                            className="w-24 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="number"
                            value={row.high}
                            onChange={(event) => {
                              setRsmFactorRows((prev: any) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), high: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={fmtN(doeStrings.factorHighAriaTemplate, [String(i + 1)])}
                            className="w-24 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(event) => {
                              setRsmFactorRows((prev: any) => {
                                const next = [...prev];
                                next[i] = { ...(next[i] ?? { name: "", low: "", high: "", unit: "" }), unit: event.target.value };
                                return next;
                              });
                            }}
                            aria-label={fmtN(doeStrings.factorUnitAriaTemplate, [String(i + 1)])}
                            className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={fmtN(doeStrings.removeFactorAriaTemplate, [String(i + 1)])}
                            disabled={rsmFactorRows.length <= 2}
                            onClick={() => {
                              setRsmFactorRows((prev: any) => prev.filter((_: any, j: any) => j !== i));
                            }}
                          >
                            {doeStrings.removeButton}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={rsmFactorRows.length >= 10}
                onClick={() => {
                  setRsmFactorRows((prev: any) => [
                    ...prev,
                    { name: "", low: "0", high: "1", unit: "" },
                  ]);
                }}
              >
                {doeStrings.addFactorButton}
              </Button>
            </div>

            {/* the design configuration (§6.7's Choose DOE Design /
                Generate Design) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                design
                <select
                  value={rsmDesignKey}
                  onChange={(event) =>
                    setRsmDesignKey(
                      event.target.value as
                        | "ccd"
                        | "box_behnken"
                        | "full_factorial",
                    )
                  }
                  aria-label={doeStrings.designAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(rsmRegistry?.designs ?? []).map((d: any) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.alphaTypeLabel}
                <select
                  value={rsmAlphaType}
                  onChange={(event) =>
                    setRsmAlphaType(
                      event.target.value as "rotatable" | "faced" | "custom",
                    )
                  }
                  aria-label={doeStrings.alphaTypeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="rotatable">{doeStrings.alphaRotatableOption}</option>
                  <option value="faced">{doeStrings.alphaFacedOption}</option>
                  <option value="custom">{doeStrings.alphaCustomOption}</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.centerPointsLabel}
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={rsmCenterPoints}
                  onChange={(event) => setRsmCenterPoints(Number(event.target.value))}
                  aria-label={doeStrings.centerPointsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.seedLabel}
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={rsmSeed}
                  onChange={(event) => setRsmSeed(Number(event.target.value))}
                  aria-label={doeStrings.seedAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={rsmRandomize}
                  onChange={(event) => setRsmRandomize(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={doeStrings.randomizeAria}
                />
                {doeStrings.randomizeLabel}
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={rsmBlocks}
                  onChange={(event) => setRsmBlocks(event.target.checked)}
                  className="h-4 w-4"
                  aria-label={doeStrings.blocksAria}
                />
                {doeStrings.blocksLabel}
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={rsmDesignBusy} onClick={() => void handleRsmDesign()}>
                {rsmDesignBusy ? doeStrings.generatingLabel : doeStrings.generateButton}
              </Button>
              {rsmDesignError !== null ? (
                <p className="text-xs text-[var(--color-status-error)]">
                  {rsmDesignError}
                </p>
              ) : null}
            </div>

            {rsmDesignResult !== null ? (
              <div className="mt-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(doeStrings.designLineTemplate, [
                    rsmDesignResult.design.type,
                    String(rsmDesignResult.design.runs),
                    String(rsmDesignResult.design.center_points),
                    String(rsmDesignResult.design.replicates),
                    rsmDesignResult.design.blocks
                      ? doeStrings.blocksYesPhrase
                      : doeStrings.blocksNoPhrase,
                  ])}
                  {rsmDesignResult.design.alpha !== null
                    ? fmtN(doeStrings.alphaSuffixTemplate, [
                        rsmDesignResult.design.alpha.toFixed(3),
                      ])
                    : ""}{" "}
                  {fmtN(doeStrings.censusSuffixTemplate, [
                    Object.entries(rsmDesignResult.run_type_counts)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · "),
                  ])}
                </p>
                <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerOrder}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerRun}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerType}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerBlock}</th>
                        {rsmDesignResult.factors.map((f: any) => (
                          <th key={f.name} className="px-2 py-1 font-medium">
                            {f.name}
                            {f.unit !== null ? ` (${f.unit})` : ""}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rsmDesignResult.runs.map((run: any) => (
                        <tr
                          key={run.run_id}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="px-2 py-1 font-mono">{run.run_order}</td>
                          <td className="px-2 py-1 font-mono">{run.run_id}</td>
                          <td className="px-2 py-1">{run.run_type}</td>
                          <td className="px-2 py-1 font-mono">{run.block}</td>
                          {rsmDesignResult.factors.map((f: any) => (
                            <td key={f.name} className="px-2 py-1 font-mono">
                              {run.actual[f.name] !== undefined
                                ? run.actual[f.name]?.toFixed(2) ?? "—"
                                : "—"}
                              <span className="text-[var(--color-muted-foreground)]">
                                {" "}
                                ({run.coded[f.name] !== undefined ? run.coded[f.name]?.toFixed(2) ?? "—" : "—"})
                              </span>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="mt-2 list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
                  {rsmDesignResult.assumptions.map((note: any) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {rsmDesignResult.export_note}
                </p>
              </div>
            ) : null}

            {/* the fit configuration (§6.7's Select Dataset / Import
                Experimental Results / Fit Response Surface) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.observedLabel}
                <select
                  value={rsmDatasetId ?? ""}
                  onChange={(event) => {
                    setRsmDatasetId(
                      event.target.value.length > 0 ? event.target.value : null,
                    );
                    setRsmResponseColumns([]);
                  }}
                  aria-label={doeStrings.datasetAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="">
                    {doeStrings.demoExperimentOption}
                  </option>
                  {datasets.map((d: any) => (
                    <option key={d.dataset_id} value={d.dataset_id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.confidenceLabel}
                <input
                  type="number"
                  min={0.5}
                  max={0.999}
                  step={0.01}
                  value={rsmConfidence}
                  onChange={(event) => setRsmConfidence(Number(event.target.value))}
                  aria-label={doeStrings.confidenceAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
            </div>
            {rsmDatasetId !== null ? (
              <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-[var(--color-border)] p-2">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(doeStrings.responseColumnsTemplate, [
                    String(rsmResponseColumns.length),
                  ])}
                </p>
                {(datasets.find((d: any) => d.dataset_id === rsmDatasetId)?.columns ?? [])
                  .filter((col: any) => !rsmFactorRows.some((f: any) => f.name === col))
                  .map((col: any) => (
                    <label
                      key={col}
                      className="flex items-center gap-2 py-0.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={rsmResponseColumns.includes(col)}
                        onChange={(event) => {
                          setRsmResponseColumns((prev: any) =>
                            event.target.checked
                              ? [...prev, col]
                              : prev.filter((c: any) => c !== col),
                          );
                        }}
                        aria-label={fmtN(doeStrings.responseColumnAriaTemplate, [col])}
                        className="h-4 w-4"
                      />
                      {col}
                    </label>
                  ))}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button size="sm" disabled={rsmFitBusy} onClick={() => void handleRsmFit()}>
                {rsmFitBusy ? doeStrings.fittingLabel : doeStrings.fitButton}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={rsmFitResult === null}
                onClick={() => void handleRsmExport()}
              >
                {doeStrings.exportBundleButton}
              </Button>
              {rsmFitError !== null ? (
                <p className="text-xs text-[var(--color-status-error)]">
                  {rsmFitError}
                </p>
              ) : null}
            </div>
            {rsmExportArtifact !== null ? (
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(doeStrings.artifactLineTemplate, [
                  rsmExportArtifact.filename,
                  String(rsmExportArtifact.size_bytes),
                  rsmExportArtifact.sha256.slice(0, 16),
                ])}
              </p>
            ) : null}

            {rsmFitResult !== null ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(doeStrings.fitLineTemplate, [
                    rsmFitResult.model.rsm.factors.join(" · "),
                    rsmFitResult.model.rsm.responses.join(" · "),
                    String(rsmFitResult.data.n_runs),
                    rsmFitResult.data.dropped_rows > 0
                      ? fmtN(doeStrings.droppedSuffixTemplate, [
                          String(rsmFitResult.data.dropped_rows),
                        ])
                      : "",
                    String(rsmFitResult.model.rsm.n_terms),
                    String(rsmFitResult.model.rsm.df_residual),
                    rsmFitResult.provenance.synthetic
                      ? doeStrings.syntheticDemoPhrase
                      : fmtN(doeStrings.datasetPhraseTemplate, [
                          rsmFitResult.provenance.dataset_name,
                        ]),
                  ])}
                </p>
                {rsmFitResult.data.aliasing !== null ? (
                  <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(doeStrings.aliasingTemplate, [
                      rsmFitResult.data.aliasing.note,
                    ])}
                  </p>
                ) : null}
                {rsmFitResult.data.hierarchy_notes.length > 0 ? (
                  <ul className="list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
                    {rsmFitResult.data.hierarchy_notes.map((note: any) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                ) : null}

                {/* the per-response statistics + coefficient tables */}
                {rsmFitResult.model.rsm.responses.map((response: any) => {
                  const stats = rsmFitResult.fit_statistics[response] ?? {
                    n_runs: 0,
                    df_residual: 0,
                    rank: 0,
                    r2: 0,
                    adj_r2: 0,
                    pred_r2: 0,
                    rmse: 0,
                    press: 0,
                    confidence: 0.95,
                    outliers_flagged: 0,
                    influential_flagged: 0,
                    cooks_threshold: 1,
                    machine_precision_fit: false,
                    diagnostics_note: null,
                    thresholds_note: "",
                  };
                  const coefficients =
                    rsmFitResult.coefficients[response] ?? [];
                  const anova = rsmFitResult.anova[response] ?? {};
                  const diagnostics =
                    rsmFitResult.diagnostics[response] ?? [];
                  return (
                    <div
                      key={response}
                      className="rounded-md border border-[var(--color-border)] p-3"
                    >
                      <p className="text-sm font-medium">
                        {fmtN(doeStrings.responseStatsTemplate, [
                          response,
                          stats.r2.toFixed(4),
                          stats.adj_r2.toFixed(4),
                          stats.pred_r2.toFixed(4),
                          stats.rmse.toPrecision(3),
                          String(stats.outliers_flagged),
                          String(stats.influential_flagged),
                        ])}
                      </p>
                      {stats.diagnostics_note !== null ? (
                        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                          {stats.diagnostics_note}
                        </p>
                      ) : null}
                      <div className="mt-2 max-h-48 overflow-y-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                            <tr>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerTerm}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerEstimate}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerStdError}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerT}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerP}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerCi95}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {coefficients.map((row: any) => (
                              <tr
                                key={row.term}
                                className="border-t border-[var(--color-border)]"
                              >
                                <td className="px-2 py-1">{row.label}</td>
                                <td className="px-2 py-1 font-mono">
                                  {row.estimate.toFixed(4)}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.std_error !== null
                                    ? row.std_error.toFixed(4)
                                    : "—"}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.t !== null ? row.t.toFixed(2) : "—"}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.p !== null && row.p < 1e-4
                                    ? "<1e-4"
                                    : row.p !== null
                                      ? row.p.toFixed(4)
                                      : "—"}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {row.ci_low !== null && row.ci_high !== null
                                    ? `[${row.ci_low.toFixed(3)}, ${row.ci_high.toFixed(3)}]`
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(doeStrings.anovaLineTemplate, [
                          anova["regression"] !== undefined &&
                          (anova["regression"] as Record<string, unknown>)["f"] !==
                            null
                            ? String(
                                (anova["regression"] as Record<string, unknown>)["f"],
                              ).slice(0, 8)
                            : "—",
                          anova["pure_error"] === null
                            ? doeStrings.pureErrorNullPhrase
                            : doeStrings.presentPhrase,
                          anova["lack_of_fit"] === null
                            ? doeStrings.lackOfFitNullPhrase
                            : doeStrings.presentPhrase,
                        ])}
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(doeStrings.diagnosticsLineTemplate, [
                          String(diagnostics.length),
                          diagnostics.length > 0
                            ? diagnostics[0]?.residual.toPrecision(3) ?? "—"
                            : "—",
                          diagnostics.length > 0
                            ? diagnostics[0]?.leverage.toFixed(3) ?? "—"
                            : "—",
                          diagnostics.length > 0
                            ? diagnostics[0]?.cooks_distance.toPrecision(3) ?? "—"
                            : "—",
                        ])}
                      </p>
                    </div>
                  );
                })}

                {/* the models comparison surface */}
                {rsmModels.length > 0 ? (
                  <div className="max-h-40 overflow-y-auto rounded-md border border-[var(--color-border)]">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                        <tr>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerModel}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerFactors}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerResponses}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerRuns}</th>
                          <th className="px-2 py-1 font-medium">{doeStrings.headerRank}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rsmModels.map((m: any) => (
                          <tr
                            key={m.model_id}
                            className="border-t border-[var(--color-border)]"
                          >
                            <td className="px-2 py-1 font-mono">
                              {m.model_id}
                            </td>
                            <td className="px-2 py-1">
                              {m.rsm.factors.join(", ")}
                            </td>
                            <td className="px-2 py-1">
                              {m.rsm.responses.join(", ")}
                            </td>
                            <td className="px-2 py-1 font-mono">
                              {m.n_train_rows}
                            </td>
                            <td className="px-2 py-1 font-mono">
                              {m.rsm.rank}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* the prediction lane (§6.5 with the zone vocabulary) */}
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div>
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {doeStrings.predictModelIdLabel}
                  <input
                    type="text"
                    value={rsmPredictModelId}
                    onChange={(event) => setRsmPredictModelId(event.target.value)}
                    aria-label={doeStrings.predictModelIdAria}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                  />
                </label>
                <label className="mt-2 block text-xs text-[var(--color-muted-foreground)]">
                  {doeStrings.pointsLabel}
                  <textarea
                    value={rsmPredictText}
                    onChange={(event) => setRsmPredictText(event.target.value)}
                    aria-label={doeStrings.predictPointsAria}
                    rows={3}
                    placeholder='[{"temperature_c": 70, "ph": 7, "substrate_mM": 30}]'
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                  />
                </label>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={rsmPredictBusy}
                  onClick={() => void handleRsmPredict()}
                >
                  {rsmPredictBusy ? doeStrings.predictingSurfaceLabel : doeStrings.predictSurfaceButton}
                </Button>
                {rsmPredictError !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-status-error)]">
                    {rsmPredictError}
                  </p>
                ) : null}
              </div>
              {rsmPredictResult !== null ? (
                <div className="max-h-64 overflow-y-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">#</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerZone}</th>
                        {rsmPredictResult.responses.map((r: any) => (
                          <th key={r} className="px-2 py-1 font-medium">
                            {r} (PI {Math.round(rsmPredictResult.confidence * 100)}%)
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rsmPredictResult.rows.map((row: any) => (
                        <tr
                          key={row.run}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="px-2 py-1 font-mono">{row.run}</td>
                          <td
                            className={`px-2 py-1 ${
                              row.zone === "outside_design"
                                ? "text-[var(--color-status-error)]"
                                : "text-[var(--color-muted-foreground)]"
                            }`}
                          >
                            {row.zone}
                          </td>
                          {rsmPredictResult.responses.map((r: any) => {
                            const block = row[r];
                            return (
                              <td key={r} className="px-2 py-1 font-mono">
                                {typeof block === "object" && block !== null
                                  ? `${(block as { fitted: number }).fitted.toFixed(2)} [${(block as { pi_low: number }).pi_low.toFixed(2)}, ${(block as { pi_high: number }).pi_high.toFixed(2)}]`
                                  : "—"}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {rsmPredictResult.extrapolation.count > 0 ? (
                    <p className="border-t border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-status-error)]">
                      {fmtN(doeStrings.extrapolationTemplate, [
                        String(rsmPredictResult.extrapolation.count),
                        rsmPredictResult.extrapolation.runs.join(", "),
                      ])}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* the contour / surface lane (§6.7's Explore Contours and
                3D Surfaces — the Plotly lane) */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.factorXLabel}
                <select
                  value={rsmContourPairX ?? ""}
                  onChange={(event) => setRsmContourPairX(event.target.value)}
                  aria-label={doeStrings.contourFactorXAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(rsmFitResult?.configuration.factors ?? rsmRegistry?.demo_dataset.factors ?? []).map(
                    (f: any) => (
                      <option key={f.name} value={f.name}>
                        {f.name}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.factorYLabel}
                <select
                  value={rsmContourPairY ?? ""}
                  onChange={(event) => setRsmContourPairY(event.target.value)}
                  aria-label={doeStrings.contourFactorYAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(rsmFitResult?.configuration.factors ?? rsmRegistry?.demo_dataset.factors ?? []).map(
                    (f: any) => (
                      <option key={f.name} value={f.name}>
                        {f.name}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                mode
                <select
                  value={rsmContourMode}
                  onChange={(event) =>
                    setRsmContourMode(
                      event.target.value as "response" | "desirability",
                    )
                  }
                  aria-label={doeStrings.contourModeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="response">{doeStrings.responseSurfaceOption}</option>
                  <option value="desirability">
                    {doeStrings.desirabilityOverlayOption}
                  </option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {doeStrings.gridPointsLabel}
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={rsmContourGrid}
                  onChange={(event) =>
                    setRsmContourGrid(Number(event.target.value))
                  }
                  aria-label={doeStrings.contourGridAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                />
              </label>
              {rsmContourMode === "response" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {doeStrings.contourResponseLabel}
                  <select
                    value={rsmContourResponse ?? ""}
                    onChange={(event) =>
                      setRsmContourResponse(event.target.value)
                    }
                    aria-label={doeStrings.contourResponseAria}
                    className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                  >
                    {(rsmFitResult?.model.rsm.responses ?? rsmRegistry?.demo_dataset.responses ?? []).map(
                      (r: any) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              ) : null}
            </div>
            <Button
              size="sm"
              className="mt-2"
              disabled={rsmContourBusy}
              onClick={() => void handleRsmContour()}
            >
              {rsmContourBusy ? doeStrings.griddingLabel : doeStrings.exploreButton}
            </Button>
            {rsmContourError !== null ? (
              <p className="mt-1 text-xs text-[var(--color-status-error)]">
                {rsmContourError}
              </p>
            ) : null}
            {rsmContourResult !== null ? (
              <div className="mt-3">
                <PlotlyFigure
                  ariaLabel={`the ${rsmContourResult.z_name} contour over ${rsmContourResult.factor_x.name} x ${rsmContourResult.factor_y.name}`}
                  height={320}
                  data={[
                    {
                      type: "contour",
                      x: rsmContourResult.factor_y.actual,
                      y: rsmContourResult.factor_x.actual,
                      z: rsmContourResult.z,
                      // §5.3 — the hover names the real grid cell: both
                      // factor values and the modelled response
                      hovertemplate:
                        `${rsmContourResult.factor_y.name} %{x:.4g}` +
                        `<br>${rsmContourResult.factor_x.name} %{y:.4g}` +
                        `<br>${rsmContourResult.z_name} %{z:.4g}<extra></extra>`,
                      colorscale: "Viridis",
                      colorbar: {
                        title: {
                          text: rsmContourResult.z_name,
                          side: "right",
                        },
                      },
                    },
                  ]}
                  layout={{
                    title: {
                      text: `${rsmContourResult.z_name} over ${rsmContourResult.factor_x.name} x ${rsmContourResult.factor_y.name}${Object.keys(rsmContourResult.fixed).length > 0 ? ` (fixed: ${Object.entries(rsmContourResult.fixed).map(([n, v]: any) => `${n}=${v.actual}`).join(", ")})` : ""}`,
                    },
                    xaxis: {
                      title: {
                        text: `${rsmContourResult.factor_y.name}${rsmContourResult.factor_y.unit !== null ? ` (${rsmContourResult.factor_y.unit})` : ""}`,
                      },
                    },
                    yaxis: {
                      title: {
                        text: `${rsmContourResult.factor_x.name}${rsmContourResult.factor_x.unit !== null ? ` (${rsmContourResult.factor_x.unit})` : ""}`,
                      },
                    },
                    margin: { t: 40, r: 0, b: 40, l: 40 },
                  }}
                />
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {rsmContourResult.note}
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {rsmContourResult.units_note}
                </p>
                {Object.keys(rsmContourResult.fixed).length > 0 ? (
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(doeStrings.fixedFactorsTemplate, [
                      Object.entries(rsmContourResult.fixed)
                        .map(
                          ([name, v]: any) =>
                            `${name}=${v.actual} (coded ${v.coded})`,
                        )
                        .join(" · "),
                    ])}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* the desirability optimisation (§6.7's Optimize Multiple
                Responses — the goal editor per response) */}
            {(rsmFitResult?.model.rsm.responses ?? rsmRegistry?.demo_dataset.responses ?? []).length >
            0 ? (
              <div className="mt-4">
                <p className="text-xs font-medium text-[var(--color-muted-foreground)]">
                  {doeStrings.goalsTitle}
                </p>
                <div className="mt-2 overflow-hidden rounded-md border border-[var(--color-border)]">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-muted)] text-left">
                      <tr>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerResponse}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerGoal}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerLow}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerHigh}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerTarget}</th>
                        <th className="px-2 py-1 font-medium">{doeStrings.headerWeight}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(rsmFitResult?.model.rsm.responses ??
                        rsmRegistry?.demo_dataset.responses ??
                        []).map((r: any) => {
                        const choice = rsmGoalChoices[r] ?? {
                          goal: "maximize" as const,
                          low: "",
                          high: "",
                          target: "",
                          weight: "1",
                        };
                        return (
                          <tr
                            key={r}
                            className="border-t border-[var(--color-border)]"
                          >
                            <td className="px-2 py-1">{r}</td>
                            <td className="px-2 py-1">
                              <select
                                value={choice.goal}
                                onChange={(event) => {
                                  const goal = event.target.value as RsmGoalSpec["goal"];
                                  setRsmGoalChoices((prev: any) => ({
                                    ...prev,
                                    [r]: { ...choice, goal },
                                  }));
                                }}
                                aria-label={fmtN(doeStrings.goalForAriaTemplate, [r])}
                                className="rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 text-xs"
                              >
                                <option value="maximize">{doeStrings.goalMaximizeOption}</option>
                                <option value="minimize">{doeStrings.goalMinimizeOption}</option>
                                <option value="target">{doeStrings.goalTargetOption}</option>
                                <option value="range">{doeStrings.goalRangeOption}</option>
                              </select>
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                value={choice.low}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev: any) => ({
                                    ...prev,
                                    [r]: { ...choice, low: event.target.value },
                                  }));
                                }}
                                aria-label={fmtN(doeStrings.lowForAriaTemplate, [r])}
                                className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                value={choice.high}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev: any) => ({
                                    ...prev,
                                    [r]: { ...choice, high: event.target.value },
                                  }));
                                }}
                                aria-label={fmtN(doeStrings.highForAriaTemplate, [r])}
                                className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                value={choice.target}
                                disabled={choice.goal !== "target"}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev: any) => ({
                                    ...prev,
                                    [r]: {
                                      ...choice,
                                      target: event.target.value,
                                    },
                                  }));
                                }}
                                aria-label={fmtN(doeStrings.targetForAriaTemplate, [r])}
                                className="w-20 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs disabled:opacity-50"
                              />
                            </td>
                            <td className="px-2 py-1">
                              <input
                                type="number"
                                min={0.1}
                                step={0.5}
                                value={choice.weight}
                                onChange={(event) => {
                                  setRsmGoalChoices((prev: any) => ({
                                    ...prev,
                                    [r]: {
                                      ...choice,
                                      weight: event.target.value,
                                    },
                                  }));
                                }}
                                aria-label={fmtN(doeStrings.weightForAriaTemplate, [r])}
                                className="w-16 rounded border border-[var(--color-border)] bg-[var(--color-background)] px-1 py-0.5 font-mono text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Button
                  size="sm"
                  className="mt-2"
                  disabled={rsmOptimizeBusy}
                  onClick={() => void handleRsmOptimize()}
                >
                  {rsmOptimizeBusy ? doeStrings.optimisingLabel : doeStrings.optimiseButton}
                </Button>
                {rsmOptimizeError !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-status-error)]">
                    {rsmOptimizeError}
                  </p>
                ) : null}
                {rsmOptimizeResult !== null ? (
                  <div className="mt-3 space-y-3">
                    <div className="rounded-md border border-[var(--color-border)] p-3">
                      <p className="text-sm font-medium">
                        {fmtN(doeStrings.combinedDesirabilityTemplate, [
                          rsmOptimizeResult.candidate.combined_desirability.toFixed(
                            6,
                          ),
                        ])}
                      </p>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {Object.entries(rsmOptimizeResult.candidate.x_actual)
                          .map(([n, v]: any) => `${n}=${v.toFixed(2)}`)
                          .join(" · ")}
                      </p>
                      <div className="mt-2 max-h-32 overflow-y-auto rounded-md border border-[var(--color-border)]">
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                            <tr>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerResponse}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerGoal}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerPrediction}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerD}</th>
                              <th className="px-2 py-1 font-medium">{doeStrings.headerBounds}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(
                              rsmOptimizeResult.candidate.responses,
                            ).map(([r, block]: any) => (
                              <tr
                                key={r}
                                className="border-t border-[var(--color-border)]"
                              >
                                <td className="px-2 py-1">{r}</td>
                                <td className="px-2 py-1">{block.goal}</td>
                                <td className="px-2 py-1 font-mono">
                                  {block.prediction.toFixed(3)}
                                </td>
                                <td className="px-2 py-1 font-mono">
                                  {block.individual_desirability.toFixed(4)}
                                </td>
                                <td className="px-2 py-1 text-xs text-[var(--color-muted-foreground)]">
                                  {Object.entries(block.bounds)
                                    .map(([k, v]) => `${k}=${v}`)
                                    .join(", ")}{" "}
                                  ({block.bounds_source})
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                        {fmtN(doeStrings.sensitivityTemplate, [
                          rsmOptimizeResult.sensitivity
                            .map(
                              (s: any) =>
                                `${s.factor}: ΔD ${s.low.delta.toFixed(4)} / ${s.high.delta.toFixed(4)}`,
                            )
                            .join(" · "),
                        ])}
                      </p>
                    </div>
                    <div className="max-h-48 overflow-y-auto rounded-md border border-[var(--color-border)]">
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-[var(--color-muted)] text-left">
                          <tr>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerAlternative}</th>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerDAlternative}</th>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerSettings}</th>
                            <th className="px-2 py-1 font-medium">{doeStrings.headerPredictions}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rsmOptimizeResult.pareto_alternatives.map((a: any, i: any) => (
                            <tr
                              key={`${a.kind}-${a.response}-${i}`}
                              className="border-t border-[var(--color-border)]"
                            >
                              <td className="px-2 py-1">
                                {a.kind} · {a.response}
                              </td>
                              <td className="px-2 py-1 font-mono">
                                {a.combined_desirability !== null
                                  ? a.combined_desirability.toFixed(4)
                                  : "—"}
                              </td>
                              <td className="px-2 py-1 font-mono">
                                {Object.values(a.x_actual)
                                  .map((v: any) => v.toFixed(2))
                                  .join(" / ")}
                              </td>
                              <td className="px-2 py-1 font-mono">
                                {Object.entries(a.predictions)
                                  .map(([r, v]: any) => `${r}: ${v.toFixed(2)}`)
                                  .join(" · ")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <ul className="list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
                      <li>{rsmOptimizeResult.pareto_note}</li>
                      <li>{rsmOptimizeResult.region_note}</li>
                      <li>{rsmOptimizeResult.bounds_source_note}</li>
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
    </>
  );
}

type ExportStageProps = {
  readonly digestStatus: any;
  readonly exportArtifact: any;
  readonly exportBusy: any;
  readonly exportError: any;
  readonly exportFormat: any;
  readonly exportSaveOutcome: any;
  readonly exportStrings: any;
  readonly handleDownload: any;
  readonly handleExport: any;
  readonly predictResult: any;
  readonly setExportFormat: any;
};

export function ExportStage({
  digestStatus,
  exportArtifact,
  exportBusy,
  exportError,
  exportFormat,
  exportSaveOutcome,
  exportStrings,
  handleDownload,
  handleExport,
  predictResult,
  setExportFormat,
}: ExportStageProps) {
  return (
    <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                format
                <select
                  value={exportFormat}
                  onChange={(event) => setExportFormat(event.target.value as typeof exportFormat)}
                  className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="csv">CSV</option>
                  <option value="tsv">TSV</option>
                  <option value="xlsx">XLSX</option>
                </select>
              </label>
              <Button size="sm" disabled={predictResult === null || exportBusy} onClick={() => void handleExport()}>
                {exportBusy ? exportStrings.exportingLabel : exportStrings.exportButton}
              </Button>
              {exportArtifact !== null ? (
                <Button size="sm" variant="outline" onClick={() => void handleDownload()}>
                  <ArrowDownToLine aria-hidden className="h-4 w-4" />
                  {fmtN(exportStrings.downloadButtonTemplate, [
                    exportArtifact.filename,
                  ])}
                </Button>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {exportStrings.exportNote}
            </p>
            {exportError !== null ? <div className="mt-3"><ErrorBanner message={exportError} /></div> : null}
            {exportArtifact !== null ? (
              <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                {fmtN(exportStrings.artifactLineTemplate, [
                  exportArtifact.artifact_id,
                  String(exportArtifact.size_bytes),
                  exportArtifact.sha256.slice(0, 16),
                ])}
              </p>
            ) : null}
            {exportSaveOutcome !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
                {exportSaveOutcome.saved
                  ? fmtN(exportStrings.savedLineTemplate, [
                      exportSaveOutcome.filename,
                      String(exportSaveOutcome.size_bytes),
                      exportSaveOutcome.channel,
                    ])
                  : exportStrings.saveCancelledLine}
              </p>
            ) : null}
            {digestStatus !== null ? (
              <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">{digestStatus}</p>
            ) : null}
          </CardContent>
        </Card>
    </>
  );
}
