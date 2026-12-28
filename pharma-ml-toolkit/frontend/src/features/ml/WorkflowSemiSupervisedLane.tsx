import { Fragment } from "react";
import { Network } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ErrorBanner, JobRunCard } from "@/features/ml/MLPageHelperViews";
import { fmtN } from "@/services/i18n";
import { formatValue } from "@/components/evaluation/EvaluationCharts";
import {
  WORKFLOW_JOB_MAX_NODES,
  WORKFLOW_MAX_SEED,
  WORKFLOW_MAX_SYNTHETIC,
  WORKFLOW_MIN_SYNTHETIC,
  WORKFLOW_SYNC_MAX_NODES,
} from "@/services/ml/client";

type WorkflowBuilderStageProps = {
  readonly builderStrings: any;
  readonly handleWfRunResult: any;
  readonly handleWfTemplateChange: any;
  readonly handleWorkflowBatchRun: any;
  readonly handleWorkflowCompare: any;
  readonly handleWorkflowRun: any;
  readonly handleWorkflowRunsLedger: any;
  readonly handleWorkflowValidate: any;
  readonly handleWorkflowPreflight?: any;
  readonly handleWorkflowAssetUpload?: any;
  readonly handleWorkflowSpecSave?: any;
  readonly handleWorkflowSpecs?: any;
  readonly handleWorkflowSpecLoad?: any;
  readonly setWfSpecName?: any;
  readonly setWfBatchItemsText?: any;
  readonly setWfBatchSeedsText: any;
  readonly setWfMode: any;
  readonly setWfNSynthetic: any;
  readonly setWfSeed: any;
  readonly setWfSpecText: any;
  readonly toggleWorkflowCompareId: any;
  readonly toggleWorkflowRunDetail: any;
  readonly wfBatch: any;
  readonly wfBatchBusy: any;
  readonly wfBatchItemsText: any;
  readonly wfBatchSeedsText: any;
  readonly wfBusy: any;
  readonly wfCompare: any;
  readonly wfCompareBusy: any;
  readonly wfCompareError: any;
  readonly wfCompareIds: any;
  readonly wfDetailCell: any;
  readonly wfDetailRunId: any;
  readonly wfError: any;
  readonly wfJobId: any;
  readonly wfLedgerBusy: any;
  readonly wfMode: any;
  readonly wfNSynthetic: any;
  readonly wfRun: any;
  readonly wfRuns: any;
  readonly wfSeed: any;
  readonly wfSpecText: any;
  readonly wfStepTitles: any;
  readonly wfSteps: any;
  readonly wfTemplate: any;
  readonly wfTemplateId: any;
  readonly wfTemplates: any;
  readonly wfValidate: any;
  readonly wfPreflight?: any;
  readonly wfPreflightBusy?: boolean;
  readonly wfAsset?: any;
  readonly wfAssetBusy?: boolean;
  readonly wfSpecs?: any;
  readonly wfSpecName?: string;
  readonly wfSpecBusy?: boolean;
};

export function WorkflowBuilderStage({
  builderStrings,
  handleWfRunResult,
  handleWfTemplateChange,
  handleWorkflowBatchRun,
  handleWorkflowCompare,
  handleWorkflowRun,
  handleWorkflowRunsLedger,
  handleWorkflowValidate,
  handleWorkflowPreflight,
  handleWorkflowAssetUpload,
  handleWorkflowSpecSave,
  handleWorkflowSpecs,
  handleWorkflowSpecLoad,
  setWfSpecName,
  setWfBatchItemsText,
  setWfBatchSeedsText,
  setWfMode,
  setWfNSynthetic,
  setWfSeed,
  setWfSpecText,
  toggleWorkflowCompareId,
  toggleWorkflowRunDetail,
  wfBatch,
  wfBatchBusy,
  wfBatchItemsText,
  wfBatchSeedsText,
  wfBusy,
  wfCompare,
  wfCompareBusy,
  wfCompareError,
  wfCompareIds,
  wfDetailCell,
  wfDetailRunId,
  wfError,
  wfJobId,
  wfLedgerBusy,
  wfMode,
  wfNSynthetic,
  wfRun,
  wfRuns,
  wfSeed,
  wfSpecText,
  wfStepTitles,
  wfSteps,
  wfTemplate,
  wfTemplateId,
  wfTemplates,
  wfValidate,
  wfPreflight,
  wfPreflightBusy,
  wfAsset,
  wfAssetBusy,
  wfSpecs,
  wfSpecName,
  wfSpecBusy,
}: WorkflowBuilderStageProps) {
  return (
        <>
        <Card>
          <CardContent>
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {builderStrings.introNote}
              {wfSteps !== null ? (
                <>
                  {" "}
                  {fmtN(builderStrings.registryLineTemplate, [
                    String(wfSteps.steps.length),
                    String(wfSteps.engine.port_kinds.length),
                    wfSteps.engine.port_kinds.join(" · "),
                  ])}
                </>
              ) : null}
              {" "}
              {builderStrings.syntheticNote}
            </p>
            {wfTemplate !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.templateLineTemplate, [
                    wfTemplate.name,
                    String(wfTemplate.node_count),
                    wfTemplate.nodes.map((n: any) => n.node_id).join(" → "),
                  ])}
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {wfTemplate.nodes
                    .map((n: any) =>
                        `${n.node_id}: ${
                          wfStepTitles.get(n.step_id) ?? n.step_id
                        }`,
                    )
                    .join(" → ")}
                  {typeof wfTemplate.metadata["leakage_note"] === "string" ? (
                    <>
                      {" "}
                      {builderStrings.leakageSuffix}
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {builderStrings.templateLabel}
                <select
                  value={wfTemplateId}
                  onChange={(event) =>
                    handleWfTemplateChange(event.target.value)
                  }
                  aria-label={builderStrings.templateAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  {(wfTemplates?.templates ?? []).map((t: any) => (
                    <option key={t.template_id} value={t.template_id}>
                      {t.template_id} ({t.node_count} nodes)
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                mode
                <select
                  value={wfMode}
                  onChange={(event) =>
                    setWfMode(event.target.value as "sync" | "job")
                  }
                  aria-label={builderStrings.runModeAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                >
                  <option value="sync">{builderStrings.syncOptionLabel}</option>
                  <option value="job">{builderStrings.jobOptionLabel}</option>
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(builderStrings.seedLabelTemplate, [
                  String(WORKFLOW_MAX_SEED),
                ])}
                <input
                  type="number"
                  value={wfSeed}
                  onChange={(event) => setWfSeed(Number(event.target.value))}
                  aria-label={builderStrings.seedAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(builderStrings.recordsLabelTemplate, [
                  String(WORKFLOW_MIN_SYNTHETIC),
                  String(WORKFLOW_MAX_SYNTHETIC),
                ])}
                <input
                  type="number"
                  value={wfNSynthetic}
                  onChange={(event) =>
                    setWfNSynthetic(Number(event.target.value))
                  }
                  aria-label={builderStrings.syntheticRecordsAria}
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
            </div>
            <label className="mt-3 block text-xs text-[var(--color-muted-foreground)]">
              {builderStrings.specLabel}
              <textarea
                value={wfSpecText}
                onChange={(event) => setWfSpecText(event.target.value)}
                aria-label={builderStrings.specAria}
                rows={8}
                spellCheck={false}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-2 font-mono text-xs"
              />
            </label>
            {handleWorkflowPreflight !== undefined ? (
              <div className="mt-3 rounded-md border border-[var(--color-border)] p-2">
                <div className="flex flex-wrap items-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void handleWorkflowPreflight()}
                    disabled={wfPreflightBusy === true}
                  >
                    {wfPreflightBusy === true
                      ? builderStrings.preflightBusyLabel
                      : builderStrings.preflightButton}
                  </Button>
                  {wfPreflight !== null && wfPreflight !== undefined ? (
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {wfPreflight.ready === true
                        ? fmtN(builderStrings.preflightReadyLine, [
                            String(wfPreflight.node_count),
                          ])
                        : fmtN(builderStrings.preflightNotReadyLine, [
                            String(
                              (wfPreflight.nodes ?? []).filter(
                                (node: any) => node.ready !== true,
                              ).length,
                            ),
                          ])}
                    </p>
                  ) : null}
                </div>
                {handleWorkflowAssetUpload !== undefined ? (
                  <label className="mt-2 block text-xs text-[var(--color-muted-foreground)]">
                    {builderStrings.assetLabel}
                    <input
                      type="file"
                      accept=".pdb,.pdbqt,.gro,.psf,.tpr,.xtc,.dcd,.trr"
                      aria-label={builderStrings.assetAria}
                      disabled={wfAssetBusy === true}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file !== undefined) {
                          void handleWorkflowAssetUpload(file);
                        }
                      }}
                      className="mt-1 block w-full text-xs"
                    />
                  </label>
                ) : null}
                {wfAsset !== null && wfAsset !== undefined ? (
                  <p className="mt-1 break-all font-mono text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(builderStrings.assetReadyTemplate, [
                      String(wfAsset.ref ?? ""),
                      String(wfAsset.sha256 ?? "").slice(0, 16),
                    ])}
                  </p>
                ) : null}
                {handleWorkflowSpecSave !== undefined ? (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <label className="text-xs text-[var(--color-muted-foreground)]">
                      {builderStrings.specNameLabel}
                      <input
                        value={wfSpecName ?? ""}
                        onChange={(event) =>
                          setWfSpecName?.(event.target.value)
                        }
                        aria-label={builderStrings.specNameAria}
                        className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 text-xs"
                      />
                    </label>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleWorkflowSpecSave()}
                      disabled={wfSpecBusy === true}
                    >
                      {builderStrings.specSaveButton}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleWorkflowSpecs?.()}
                      disabled={wfSpecBusy === true}
                    >
                      {builderStrings.specsRefreshButton}
                    </Button>
                  </div>
                ) : null}
                {Array.isArray(wfSpecs) && wfSpecs.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs">
                    {wfSpecs.map((item: any) => (
                      <li
                        key={item.spec_id}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <span className="font-mono">
                          {item.spec_id} · {item.name} · {item.node_count}
                        </span>
                        {handleWorkflowSpecLoad !== undefined ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void handleWorkflowSpecLoad(item.spec_id)
                            }
                          >
                            {builderStrings.specLoadButton}
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {fmtN(builderStrings.runBoundsTemplate, [
                String(WORKFLOW_SYNC_MAX_NODES),
                String(WORKFLOW_JOB_MAX_NODES),
              ])}
            </p>
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowValidate()}
                disabled={wfBusy}
              >
                {wfBusy ? builderStrings.validatingLabel : builderStrings.validateButton}
              </Button>
              <Button
                size="sm"
                onClick={() => void handleWorkflowRun()}
                disabled={wfBusy}
              >
                {wfBusy ? builderStrings.runningLabel : builderStrings.runButton}
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-end justify-end gap-2">
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {builderStrings.batchSeedsLabel}
                <input
                  value={wfBatchSeedsText}
                  onChange={(event) =>
                    setWfBatchSeedsText(event.target.value)
                  }
                  aria-label={builderStrings.batchSeedsAria}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {builderStrings.batchItemsLabel}
                <textarea
                  value={wfBatchItemsText}
                  onChange={(event) =>
                    setWfBatchItemsText(event.target.value)
                  }
                  aria-label={builderStrings.batchItemsAria}
                  rows={2}
                  className="mt-1 block w-96 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] p-1 font-mono text-xs"
                />
              </label>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowBatchRun()}
                disabled={wfBusy || wfBatchBusy}
              >
                {wfBatchBusy
                  ? builderStrings.batchRunningLabel
                  : builderStrings.batchRunButton}
              </Button>
            </div>
            {wfError !== null ? (
              <div className="mt-3">
                <ErrorBanner message={wfError} />
              </div>
            ) : null}
            {wfBatch !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.batchResultTemplate, [
                    String(wfBatch.count),
                  ])}
                </p>
                <ul className="mt-1 space-y-1 font-mono text-xs">
                  {wfBatch.mode === "sync"
                    ? wfBatch.batches.map((batch: any) => (
                        <li key={batch.label}>
                          {fmtN(builderStrings.batchSyncRowTemplate, [
                            batch.label,
                            String(batch.seed),
                            batch.run.state,
                            String(batch.run.node_counts["COMPLETED"] ?? 0),
                          ])}
                        </li>
                      ))
                    : wfBatch.jobs.map((job: any) => (
                        <li key={job.label}>
                          {fmtN(builderStrings.batchJobRowTemplate, [
                            job.label,
                            String(job.seed),
                            job.job_id,
                            job.job_state,
                          ])}
                        </li>
                      ))}
                </ul>
              </div>
            ) : null}
            {wfValidate !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {wfValidate.valid
                    ? fmtN(builderStrings.validLineTemplate, [
                        String(wfValidate.node_count),
                        wfValidate.spec_digest.slice(0, 16),
                      ])
                    : fmtN(builderStrings.invalidLineTemplate, [
                        String(wfValidate.errors.length),
                      ])}
                </p>
                {wfValidate.topological_order !== null ? (
                  <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                    {fmtN(builderStrings.topologicalLineTemplate, [
                      wfValidate.topological_order.join(" → "),
                    ])}
                  </p>
                ) : null}
                {wfValidate.errors.length > 0 ? (
                  <ul className="mt-1 list-disc pl-4 text-xs text-[var(--color-destructive)]">
                    {wfValidate.errors.map((e: any) => (
                      <li key={e} className="font-mono">
                        {e}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            {wfJobId !== null ? (
              <div className="mt-3">
                <JobRunCard
                  jobId={wfJobId}
                  resultLabel="the workflow run record"
                  onResult={handleWfRunResult}
                />
              </div>
            ) : null}
            {wfRun !== null ? (
              <>
                <p className="mt-4 text-xs text-[var(--color-foreground)]">
                  {fmtN(builderStrings.runLineTemplate, [
                    wfRun.run_id,
                    wfRun.workflow_name,
                    wfRun.state,
                    String(wfRun.seed),
                    String(wfRun.node_counts["COMPLETED"] ?? 0),
                    String(wfRun.node_counts["FAILED"] ?? 0),
                    String(wfRun.node_counts["SKIPPED"] ?? 0),
                    String(wfRun.node_counts["CANCELLED"] ?? 0),
                  ])}
                </p>
                <div className="mt-2 max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">{builderStrings.headerNode}</th>
                        <th className="text-left font-normal">{builderStrings.headerStep}</th>
                        <th className="text-left font-normal">{builderStrings.headerState}</th>
                        <th className="text-left font-normal">
                          {builderStrings.headerErrorReason}
                        </th>
                        <th className="text-left font-normal">
                          {builderStrings.headerArtifacts}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfRun.nodes.map((n: any) => (
                        <tr
                          key={n.node_id}
                          className="border-t border-[var(--color-border)] align-top"
                        >
                          <td className="py-1 font-mono">{n.node_id}</td>
                          <td className="font-mono">
                            {wfStepTitles.get(n.step_id) ?? n.step_id}
                          </td>
                          <td className="font-mono">{n.state}</td>
                          <td
                            className="font-mono text-[var(--color-destructive)]"
                          >
                            {n.error ?? n.skipped_reason ?? "—"}
                          </td>
                          <td className="font-mono">
                            {n.artifacts
                              .map((a: any) =>
                                  `${a.port} (${a.kind}, ${a.digest_kind}, ${a.lineage.length} upstream)`,
                              )
                              .join("; ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(builderStrings.reproducibilityTemplate, [
                    wfRun.reproducibility.toolkit_version,
                    wfRun.reproducibility.python,
                    wfRun.reproducibility.implementation,
                    wfRun.reproducibility.platform,
                    wfRun.reproducibility.spec_digest.slice(0, 16),
                    wfRun.reproducibility.determinism_note,
                  ])}
                </p>
              </>
            ) : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowRunsLedger()}
                disabled={wfLedgerBusy}
              >
                {wfLedgerBusy ? builderStrings.ledgerReadingLabel : builderStrings.ledgerButton}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleWorkflowCompare()}
                disabled={wfCompareBusy || wfCompareIds.length < 2}
              >
                {wfCompareBusy
                  ? builderStrings.compareBusyLabel
                  : fmtN(builderStrings.compareButtonTemplate, [
                      String(wfCompareIds.length),
                    ])}
              </Button>
            </div>
            {wfCompareError !== null ? (
              <div className="mt-2">
                <ErrorBanner message={wfCompareError} />
              </div>
            ) : null}
            {wfCompare !== null ? (
              <div className="mt-3" data-testid="wf-compare">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.compareLineTemplate, [
                    wfCompare.workflow_name,
                    String(wfCompare.runs.length),
                    wfCompare.spec_digest.slice(0, 16),
                  ])}
                </p>
                <div className="mt-2 max-h-72 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">
                          {builderStrings.compareHeaderMetric}
                        </th>
                        <th className="text-left font-normal">
                          {builderStrings.compareHeaderDirection}
                        </th>
                        {wfCompare.runs.map((row: any) => (
                          <th key={row.run_id} className="text-left font-normal">
                            {fmtN(builderStrings.compareHeaderRunTemplate, [
                              String(row.seed),
                            ])}
                          </th>
                        ))}
                        <th className="text-left font-normal">
                          {builderStrings.compareHeaderBest}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfCompare.metrics.map((row: any) => (
                        <tr
                          key={row.metric}
                          className="border-t border-[var(--color-border)]"
                        >
                          <td className="py-1 font-mono">{row.metric}</td>
                          <td className="font-mono">
                            {row.direction ?? builderStrings.compareNoDirection}
                          </td>
                          {wfCompare.runs.map((runRow: any) => (
                            <td key={runRow.run_id} className="font-mono">
                              {row.values[runRow.run_id]?.toFixed(4) ?? "—"}
                            </td>
                          ))}
                          <td className="font-mono">
                            {row.best_run_id !== null
                              ? wfCompare.runs.find((r: any) => r.run_id === row.best_run_id,
                                )?.seed !== undefined
                                ? `seed ${String(
                                    wfCompare.runs.find((r: any) => r.run_id === row.best_run_id,
                                    )?.seed,
                                  )}`
                                : row.best_run_id
                              : builderStrings.compareNoDirection}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                  {wfCompare.notice}
                </p>
              </div>
            ) : null}
            {wfRuns !== null ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {fmtN(builderStrings.ledgerTitleTemplate, [
                    String(wfRuns.runs.length),
                    wfRuns.note,
                  ])}
                </p>
                {wfRuns.runs.length > 0 ? (
                  <table className="mt-1 w-full text-xs">
                    <thead>
                      <tr className="text-[var(--color-muted-foreground)]">
                        <th className="py-1 text-left font-normal">{builderStrings.headerSelect}</th>
                        <th className="text-left font-normal">{builderStrings.headerRun}</th>
                        <th className="text-left font-normal">{builderStrings.headerWorkflow}</th>
                        <th className="text-left font-normal">{builderStrings.headerState}</th>
                        <th className="text-left font-normal">{builderStrings.headerSeed}</th>
                        <th className="text-left font-normal">{builderStrings.headerNodes}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wfRuns.runs.map((row: any) => (
                        <Fragment key={row.run_id}>
                          <tr
                            className="cursor-pointer border-t border-[var(--color-border)] hover:bg-[var(--color-accent)]/50"
                            tabIndex={0}
                            aria-label={fmtN(builderStrings.runAriaTemplate, [row.run_id])}
                            onClick={() => void toggleWorkflowRunDetail(row.run_id)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                void toggleWorkflowRunDetail(row.run_id);
                              }
                            }}
                          >
                            <td className="py-1">
                              <input
                                type="checkbox"
                                checked={wfCompareIds.includes(row.run_id)}
                                aria-label={fmtN(builderStrings.selectRunAriaTemplate, [
                                  row.run_id,
                                ])}
                                onClick={(event) => event.stopPropagation()}
                                onChange={() => toggleWorkflowCompareId(row.run_id)}
                              />
                            </td>
                            <td className="py-1 font-mono">{row.run_id}</td>
                            <td className="font-mono">
                              {row.workflow_name}
                            </td>
                            <td className="font-mono">{row.state}</td>
                            <td className="font-mono">{row.seed}</td>
                            <td className="font-mono">
                              {Object.entries(row.node_counts)
                                .map(([state, count]) => `${count} ${state.toLowerCase()}`)
                                .join(" / ") || "—"}
                            </td>
                          </tr>
                          {wfDetailRunId === row.run_id ? (
                            <tr className="border-t border-[var(--color-border)]">
                              <td colSpan={6} className="px-2 py-2">
                                {wfDetailCell(row.run_id)}
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        </>
  );
}

type SemiSupervisedLearningStageProps = {
  readonly classificationCatalog: any;
  readonly handleSemiEvaluate: any;
  readonly handleSemiEvaluateResult: any;
  readonly handleSemiRegressionTrain: any;
  readonly handleSemiResult: any;
  readonly handleSemiTrain: any;
  readonly isClassification: any;
  readonly isRegression: any;
  readonly regressionCatalog: any;
  readonly selected: any;
  readonly semiStrings: any;
  readonly setSsBaseEstimator: any;
  readonly setSsGamma: any;
  readonly setSsKBest: any;
  readonly setSsKernel: any;
  readonly setSsMaskFractionText: any;
  readonly setSsMaxIter: any;
  readonly setSsMethod: any;
  readonly setSsNNeighbors: any;
  readonly setSsRandomState: any;
  readonly setSsThreshold: any;
  readonly setSsrAcceptQuantile: any;
  readonly setSsrBaseEstimator: any;
  readonly setSsrEnsembleSize: any;
  readonly setSsrHoldoutFraction: any;
  readonly setSsrMaskFractionText: any;
  readonly setSsrMaxIter: any;
  readonly setSsrRandomState: any;
  readonly ssBaseEstimator: any;
  readonly ssError: any;
  readonly ssEvalBusy: any;
  readonly ssEvalError: any;
  readonly ssEvalJobId: any;
  readonly ssEvalResult: any;
  readonly ssGamma: any;
  readonly ssJobId: any;
  readonly ssKBest: any;
  readonly ssKernel: any;
  readonly ssMaskFractionText: any;
  readonly ssMaxIter: any;
  readonly ssMethod: any;
  readonly ssNNeighbors: any;
  readonly ssRandomState: any;
  readonly ssResult: any;
  readonly ssThreshold: any;
  readonly ssrAcceptQuantile: any;
  readonly ssrBaseEstimator: any;
  readonly ssrBusy: any;
  readonly ssrEnsembleSize: any;
  readonly ssrError: any;
  readonly ssrHoldoutFraction: any;
  readonly ssrMaskFractionText: any;
  readonly ssrMaxIter: any;
  readonly ssrRandomState: any;
  readonly ssrResult: any;
};

export function SemiSupervisedLearningStage({
  classificationCatalog,
  handleSemiEvaluate,
  handleSemiEvaluateResult,
  handleSemiRegressionTrain,
  handleSemiResult,
  handleSemiTrain,
  isClassification,
  isRegression,
  regressionCatalog,
  selected,
  semiStrings,
  setSsBaseEstimator,
  setSsGamma,
  setSsKBest,
  setSsKernel,
  setSsMaskFractionText,
  setSsMaxIter,
  setSsMethod,
  setSsNNeighbors,
  setSsRandomState,
  setSsThreshold,
  setSsrAcceptQuantile,
  setSsrBaseEstimator,
  setSsrEnsembleSize,
  setSsrHoldoutFraction,
  setSsrMaskFractionText,
  setSsrMaxIter,
  setSsrRandomState,
  ssBaseEstimator,
  ssError,
  ssEvalBusy,
  ssEvalError,
  ssEvalJobId,
  ssEvalResult,
  ssGamma,
  ssJobId,
  ssKBest,
  ssKernel,
  ssMaskFractionText,
  ssMaxIter,
  ssMethod,
  ssNNeighbors,
  ssRandomState,
  ssResult,
  ssThreshold,
  ssrAcceptQuantile,
  ssrBaseEstimator,
  ssrBusy,
  ssrEnsembleSize,
  ssrError,
  ssrHoldoutFraction,
  ssrMaskFractionText,
  ssrMaxIter,
  ssrRandomState,
  ssrResult,
}: SemiSupervisedLearningStageProps) {
  return (
        <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {semiStrings.selectFirstNote}
              </p>
            ) : !isClassification ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {fmtN(semiStrings.classificationOnlyNoteTemplate, [
                  selected.task ?? "inferred",
                ])}
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    method
                    <select
                      value={ssMethod}
                      onChange={(event) => setSsMethod(event.target.value as typeof ssMethod)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="self_training">{semiStrings.methodSelfTrainingOption}</option>
                      <option value="label_spreading">{semiStrings.methodLabelSpreadingOption}</option>
                      <option value="label_propagation">{semiStrings.methodLabelPropagationOption}</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {semiStrings.baseEstimatorLabel}
                    <select
                      value={ssBaseEstimator}
                      onChange={(event) => setSsBaseEstimator(event.target.value)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{semiStrings.baseDefaultOption}</option>
                      {classificationCatalog.map((entry: any) => (
                        <option key={entry.name} value={entry.name}>{entry.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    mask_fraction
                    <input
                      type="number"
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={ssMaskFractionText}
                      placeholder="marker-native"
                      onChange={(event) => setSsMaskFractionText(event.target.value)}
                      className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    threshold
                    <input
                      type="number"
                      min={0.01}
                      max={0.99}
                      step={0.05}
                      value={ssThreshold}
                      onChange={(event) => setSsThreshold(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    k_best
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ssKBest}
                      onChange={(event) => setSsKBest(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    max_iter
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={ssMaxIter}
                      onChange={(event) => setSsMaxIter(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    kernel
                    <select
                      value={ssKernel}
                      onChange={(event) => setSsKernel(event.target.value as typeof ssKernel)}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="knn">knn</option>
                      <option value="rbf">rbf</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    n_neighbors
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={ssNNeighbors}
                      onChange={(event) => setSsNNeighbors(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    gamma
                    <input
                      type="number"
                      min={0.1}
                      step={1}
                      value={ssGamma}
                      onChange={(event) => setSsGamma(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    random state
                    <input
                      type="number"
                      value={ssRandomState}
                      onChange={(event) => setSsRandomState(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <Button size="sm" onClick={() => void handleSemiTrain()}>
                    <Network aria-hidden className="h-4 w-4" />
                    {semiStrings.trainButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {semiStrings.introNote}
                </p>
                {ssError !== null ? <div className="mt-3"><ErrorBanner message={ssError} /></div> : null}
                {ssJobId !== null ? (
                  <div className="mt-3">
                    <JobRunCard jobId={ssJobId} resultLabel="the semi-supervised fit" onResult={handleSemiResult} />
                  </div>
                ) : null}
                {ssResult !== null ? (
                  <div className="mt-4">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        method: {ssResult.method}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        n_labeled: {ssResult.n_labeled}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        n_unlabeled: {ssResult.n_unlabeled}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        n_pseudo_labeled: {ssResult.n_pseudo_labeled}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        fit_seconds: {ssResult.fit_seconds.toFixed(2)}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        target: {ssResult.target}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {Object.entries(ssResult.params).map(([key, value]) => (
                        <span key={key} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          {key}: {formatValue(value)}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {ssResult.classes.map((cls: any, i: any) => (
                        <span key={i} className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          class {formatValue(cls)}
                        </span>
                      ))}
                    </div>
                    {ssResult.confidence_summary !== null ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          confidence min: {ssResult.confidence_summary.min.toFixed(4)}
                        </span>
                        <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          confidence mean: {ssResult.confidence_summary.mean.toFixed(4)}
                        </span>
                        <span className="rounded bg-[var(--color-muted)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]">
                          confidence max: {ssResult.confidence_summary.max.toFixed(4)}
                        </span>
                      </div>
                    ) : null}
                    <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(semiStrings.labelsPreviewTemplate, [
                        String(ssResult.labels_preview.length),
                        String(ssResult.n_labels),
                        ssResult.labels_preview.map((label: any) => formatValue(label)).join(", "),
                      ])}
                      {ssResult.model_id !== null
                        ? fmtN(semiStrings.registeredSuffixTemplate, [
                            ssResult.model_id,
                          ])
                        : semiStrings.noModelSuffix}
                    </p>
                  </div>
                ) : null}

                {/* stage 11b (r303): the held-out evaluation card — the
                    tested-but-non-GUI /evaluate route's first product
                    consumer */}
                <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-foreground)]">
                      {semiStrings.heldoutTitle}
                    </span>
                    <span className="rounded-md bg-[var(--color-muted)] px-2 py-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      {semiStrings.engineBadge}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <span className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(semiStrings.evalSpecNoteTemplate, [ssMethod])}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={ssEvalBusy}
                      onClick={() => void handleSemiEvaluate()}
                    >
                      {ssEvalBusy ? semiStrings.evaluatingLabel : semiStrings.evaluateButton}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {semiStrings.evalNote}
                  </p>
                  {ssEvalError !== null ? <div className="mt-3"><ErrorBanner message={ssEvalError} /></div> : null}
                  {ssEvalJobId !== null ? (
                    <div className="mt-3">
                      <JobRunCard jobId={ssEvalJobId} resultLabel="the held-out semi-supervised evaluation" onResult={handleSemiEvaluateResult} />
                    </div>
                  ) : null}
                  {ssEvalResult !== null ? (
                    <div className="mt-3">
                      <div className="flex flex-wrap gap-2">
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.heldoutAccuracyLabel}{" "}
                          {ssEvalResult.heldout_accuracy === null ? "—" : ssEvalResult.heldout_accuracy.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.heldoutF1Label}{" "}
                          {ssEvalResult.heldout_f1_macro === null ? "—" : ssEvalResult.heldout_f1_macro.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.baselineAccuracyLabel}{" "}
                          {ssEvalResult.baseline_accuracy === null ? "—" : ssEvalResult.baseline_accuracy.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.baselineF1Label}{" "}
                          {ssEvalResult.baseline_f1_macro === null ? "—" : ssEvalResult.baseline_f1_macro.toFixed(4)}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.deltaVsBaselineLabel}{" "}
                          {ssEvalResult.delta_vs_baseline === null
                            ? "—"
                            : `${ssEvalResult.delta_vs_baseline >= 0 ? "+" : ""}${ssEvalResult.delta_vs_baseline.toFixed(4)}`}
                        </span>
                        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                          {semiStrings.repeatsLabel}{" "}
                          {ssEvalResult.n_repeats}
                        </span>
                      </div>
                      {ssEvalResult.delta_vs_baseline !== null && ssEvalResult.delta_vs_baseline < 0 ? (
                        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                          {semiStrings.negativeDeltaNote}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </CardContent>
        </Card>
        {/* part26 R21 — the semi-supervised REGRESSION card: the
            classification card's twin, gated the mirror way (this one
            refuses classification datasets); ensemble-agreement
            self-training over CONTINUOUS targets with the per-iteration
            audit and the mandated supervised-baseline comparison */}
        <Card className="mt-4">
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {semiStrings.selectFirstRegressionNote}
              </p>
            ) : !isRegression ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {fmtN(semiStrings.regressionRefusalNoteTemplate, [
                  selected.task ?? "inferred",
                ])}
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-[var(--color-foreground)]">
                  {semiStrings.regressionTitle}
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {semiStrings.baseEstimatorLabel}
                    <select
                      aria-label={semiStrings.regressionBaseEstimatorAria}
                      value={ssrBaseEstimator}
                      onChange={(event) => setSsrBaseEstimator(event.target.value)}
                      className="mt-1 w-44 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    >
                      <option value="">{semiStrings.regressionBaseDefaultOption}</option>
                      {regressionCatalog.map((entry: any) => (
                        <option key={entry.name} value={entry.name}>{entry.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    mask_fraction
                    <input
                      aria-label={semiStrings.regressionMaskFractionAria}
                      type="number"
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={ssrMaskFractionText}
                      placeholder="marker-native"
                      onChange={(event) => setSsrMaskFractionText(event.target.value)}
                      className="mt-1 w-28 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    ensemble_size
                    <input
                      aria-label={semiStrings.regressionEnsembleSizeAria}
                      type="number"
                      min={2}
                      max={20}
                      value={ssrEnsembleSize}
                      onChange={(event) => setSsrEnsembleSize(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    accept_quantile
                    <input
                      aria-label={semiStrings.regressionAcceptQuantileAria}
                      type="number"
                      min={0.05}
                      max={0.95}
                      step={0.05}
                      value={ssrAcceptQuantile}
                      onChange={(event) => setSsrAcceptQuantile(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    max_iter
                    <input
                      aria-label={semiStrings.regressionMaxIterationsAria}
                      type="number"
                      min={1}
                      max={50}
                      value={ssrMaxIter}
                      onChange={(event) => setSsrMaxIter(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    holdout_fraction
                    <input
                      aria-label={semiStrings.regressionHoldoutFractionAria}
                      type="number"
                      min={0.1}
                      max={0.5}
                      step={0.05}
                      value={ssrHoldoutFraction}
                      onChange={(event) => setSsrHoldoutFraction(Number(event.target.value))}
                      className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    random state
                    <input
                      aria-label={semiStrings.regressionRandomStateAria}
                      type="number"
                      value={ssrRandomState}
                      onChange={(event) => setSsrRandomState(Number(event.target.value))}
                      className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                    />
                  </label>
                  <Button
                    size="sm"
                    onClick={() => void handleSemiRegressionTrain()}
                    disabled={ssrBusy}
                  >
                    <Network aria-hidden className="h-4 w-4" />
                    {ssrBusy ? semiStrings.regressionTrainingLabel : semiStrings.regressionTrainButton}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {semiStrings.regressionIntroNote}
                </p>
                {ssrError !== null ? (
                  <div className="mt-3">
                    <ErrorBanner message={ssrError} />
                  </div>
                ) : null}
                {ssrResult !== null ? (
                  <div className="mt-4">
                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.labeledRowsTemplate, [
                          String(ssrResult.nLabeledStart),
                          String(ssrResult.nLabeledEnd),
                          String(ssrResult.nPseudoLabeled),
                        ])}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.stoppingTemplate, [
                          ssrResult.stoppingReason,
                        ])}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.fitSecondsTemplate, [
                          ssrResult.fitSeconds.toFixed(2),
                        ])}
                      </span>
                      <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                        {fmtN(semiStrings.holdoutRowsTemplate, [
                          String(ssrResult.baselineComparison.holdoutSize),
                        ])}
                      </span>
                    </div>
                    <table className="mt-3 w-full text-xs">
                      <caption className="sr-only">
                        {semiStrings.auditCaption}
                      </caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-2 py-1">{semiStrings.headerIter}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerCandidates}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerAccepted}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerRejected}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerMeanSigma}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerThreshold}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ssrResult.iterations.map((row: any) => (
                          <tr key={row.iteration} className="border-b border-[var(--color-border)]">
                            <td className="px-2 py-1">{row.iteration}</td>
                            <td className="px-2 py-1">{row.nCandidateUnlabeled}</td>
                            <td className="px-2 py-1">{row.nAccepted}</td>
                            <td className="px-2 py-1">{row.nRejected}</td>
                            <td className="px-2 py-1">{row.meanUncertainty.toFixed(3)}</td>
                            <td className="px-2 py-1">{row.acceptThreshold.toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <table className="mt-3 w-full text-xs">
                      <caption className="sr-only">
                        {semiStrings.baselineCaption}
                      </caption>
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted-foreground)]">
                          <th scope="col" className="px-2 py-1">{semiStrings.headerModel}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerMae}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerRmse}</th>
                          <th scope="col" className="px-2 py-1">{semiStrings.headerR2}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-[var(--color-border)]">
                          <td className="px-2 py-1">{semiStrings.rowSupervisedBaseline}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.mae.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.rmse.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.supervised.r2.toFixed(4)}</td>
                        </tr>
                        <tr className="border-b border-[var(--color-border)]">
                          <td className="px-2 py-1">{semiStrings.rowSemiSupervisedRow}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.semiSupervised.mae.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.semiSupervised.rmse.toFixed(4)}</td>
                          <td className="px-2 py-1">{ssrResult.baselineComparison.semiSupervised.r2.toFixed(4)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
        </>
  );
}
