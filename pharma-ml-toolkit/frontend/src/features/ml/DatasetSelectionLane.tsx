import { Card, CardContent, CardHeader, CardDescription, CardTitle } from "@/components/ui/card";
import { fmtN, useTranslation } from "@/services/i18n";
import type { DatasetView } from "@/services/datasets/client";
import { ErrorBanner, FeatureChips } from "@/features/ml/MLPageHelperViews";

type DatasetSelectionStageProps = {
  readonly registryError: string | null;
  readonly datasets: readonly DatasetView[];
  readonly selectedId: string | null;
  readonly selectDataset: (datasetId: string) => void;
  readonly selected: DatasetView | null;
  readonly selectionError: string | null;
};

export function DatasetSelectionStage({
  registryError,
  datasets,
  selectedId,
  selectDataset,
  selected,
  selectionError,
}: DatasetSelectionStageProps) {
  const { t } = useTranslation();
  const mlStrings = t.mlSelectDataset;
  const registryStrings = t.datasetsInspect;
  return (
    <>
        {registryError !== null ? <ErrorBanner message={registryError} /> : null}
        <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
          <div className="max-h-48 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-[var(--color-muted)]">
                <tr>
                  {[
                    registryStrings.headerName,
                    registryStrings.headerRows,
                    registryStrings.headerColumns,
                    registryStrings.headerTarget,
                    registryStrings.headerTask,
                    registryStrings.headerCreated,
                  ].map((header) => (
                    <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datasets.map((entry) => (
                  <tr
                    key={entry.dataset_id}
                    onClick={() => void selectDataset(entry.dataset_id)}
                    className={`cursor-pointer border-t border-[var(--color-border)] ${
                      entry.dataset_id === selectedId
                        ? "bg-[var(--color-accent)]"
                        : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[0]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.shape[1]}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.target ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.created_at}</td>
                  </tr>
                ))}
                {datasets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                      {mlStrings.emptyRegistry}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        {selectionError !== null ? <div className="mt-3"><ErrorBanner message={selectionError} /></div> : null}
        {selected !== null ? (
          <Card className="mt-4">
            <CardHeader>
              <CardTitle className="text-base">{selected.name}</CardTitle>
              <CardDescription>
                {fmtN(registryStrings.selectedMetaTemplate, [
                  String(selected.shape[0]),
                  String(selected.shape[1]),
                  String(selected.n_features),
                  selected.target ?? registryStrings.noTarget,
                  selected.task ?? registryStrings.inferredTask,
                ])}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {mlStrings.controlPlaneNote}
              </p>
            </CardContent>
          </Card>
        ) : null}

    </>
  );
}

type TargetFeaturesStageProps = {
  readonly selected: DatasetView | null;
};

export function TargetFeaturesStage({ selected }: TargetFeaturesStageProps) {
  const { t } = useTranslation();
  const targetStrings = t.mlTargetFeatures;
  return (
    <>
        <Card>
          <CardContent>
            {selected === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {targetStrings.emptyState}
              </p>
            ) : (
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(targetStrings.targetChipTemplate, [
                      selected.target ?? targetStrings.targetFallback,
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(targetStrings.taskChipTemplate, [
                      selected.task ?? targetStrings.taskFallback,
                    ])}
                  </span>
                  <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
                    {fmtN(targetStrings.numericFeaturesTemplate, [
                      String(selected.n_features),
                    ])}
                  </span>
                </div>
                <FeatureChips title={targetStrings.featureChipsTitle} columns={selected.feature_names} />
                <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">
                  {targetStrings.loaderPolicyNote}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

    </>
  );
}
