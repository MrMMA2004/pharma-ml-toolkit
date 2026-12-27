import { Card, CardContent } from "@/components/ui/card";
import { fmtN, useTranslation } from "@/services/i18n";
import type { ModelCatalogEntry } from "@/services/ml/client";
import { ErrorBanner } from "@/features/ml/MLPageHelperViews";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";

type SelectAlgorithmStageProps = {
  readonly selectedTask: "classification" | "regression" | null;
  readonly catalog: readonly ModelCatalogEntry[];
  readonly catalogBusy: boolean;
  readonly catalogError: string | null;
  readonly selectedModel: string;
  readonly setSelectedModel: (value: string) => void;
  readonly computeNote: string | null;
};

export function SelectAlgorithmStage({
  selectedTask,
  catalog,
  catalogBusy,
  catalogError,
  selectedModel,
  setSelectedModel,
  computeNote,
}: SelectAlgorithmStageProps) {
  const { t } = useTranslation();
  const algorithmStrings = t.mlAlgorithm;
  return (
    <>
        <Card>
          <CardContent>
            {selectedTask === null ? (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {algorithmStrings.emptyState}
              </p>
            ) : (
              <>
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {fmtN(algorithmStrings.taskFilterTemplate, [selectedTask])}
                  {catalogBusy ? algorithmStrings.fetchingCatalog : ""}
                </p>
                {catalogError !== null ? <div className="mt-3"><ErrorBanner message={catalogError} /></div> : null}
                <div className="mt-3 overflow-hidden rounded-lg border border-[var(--color-border)]">
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--color-muted)]">
                        <tr>
                          {[
                            algorithmStrings.headerName,
                            algorithmStrings.headerTask,
                            algorithmStrings.headerAvailable,
                            algorithmStrings.headerNotes,
                          ].map((header) => (
                            <th key={header} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {catalog.map((entry) => (
                          <tr
                            key={entry.name}
                            onClick={() => {
                              if (entry.available) {
                                setSelectedModel(entry.name);
                              }
                            }}
                            className={`border-t border-[var(--color-border)] ${
                              entry.available
                                ? `cursor-pointer ${
                                    entry.name === selectedModel
                                      ? "bg-[var(--color-accent)]"
                                      : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                                  }`
                                : "bg-[var(--color-card)] opacity-60"
                            }`}
                          >
                            <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">{entry.name}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.task}</td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                              {entry.available
                                ? algorithmStrings.availableYes
                                : algorithmStrings.availableUnavailable}
                              {entry.requires !== null
                                ? fmtN(algorithmStrings.requiresTemplate, [entry.requires])
                                : ""}
                            </td>
                            <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">{entry.notes}</td>
                          </tr>
                        ))}
                        {catalog.length === 0 && catalogBusy === false ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-4 text-center text-[var(--color-muted-foreground)]">
                              {algorithmStrings.catalogEmptyRow}
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                  {algorithmStrings.tableNote}
                </p>
                {/* part26 R16 — the read-only Compute note over the
                    MEASURED compute-device report: no GPU selector is
                    offered for boosting (the train route constructs
                    the boosting estimators CPU-first), and none is
                    faked — the note states exactly what the host
                    measured, per engine */}
                {computeNote !== null ? (
                  <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                    {computeNote}
                  </p>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>
    </>
  );
}

type ConfigureHyperparametersStageProps = {
  readonly modelParamsText: string;
  readonly setModelParamsText: (value: string) => void;
  readonly modelParamsError: string | null;
  readonly suggestedParams: Record<string, readonly (number | string)[]>;
  readonly parsedParams: Record<string, unknown>;
  readonly writeSuggestedParam: (name: string, value: number | string | null) => void;
};

export function ConfigureHyperparametersStage({
  modelParamsText,
  setModelParamsText,
  modelParamsError,
  suggestedParams,
  parsedParams,
  writeSuggestedParam,
}: ConfigureHyperparametersStageProps) {
  const { t } = useTranslation();
  const hyperparamStrings = t.mlHyperparameters;
  return (
    <>
        <Card>
          <CardContent>
            {/* r762 — the suggested-values lane over the selected
                model's own catalog `params` block (the registry's
                default search grid): one row per parameter. All-number
                grids ride the shared SuggestedValueInput (the split/CV
                precedent) with min/max mirrored from the grid's own
                data — never invented bounds; grids carrying strings
                (penalty/solver vocabularies) ride a select over the
                registry's own values, because SuggestedValueInput is
                numeric-only by its §6.3 contract. Row edits write the
                complete override object into the textarea below (the
                one submit contract); the raw JSON stays the escape
                hatch. (r765 addendum-2 union: the section moved into
                the extracted lane module with the stage.) */}
            {Object.keys(suggestedParams).length > 0 ? (
              <section
                aria-label={hyperparamStrings.suggestedSectionAria}
                className="mb-4"
              >
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {hyperparamStrings.suggestedTitle}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                  {hyperparamStrings.suggestedNote}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-3">
                  {Object.entries(suggestedParams).map(
                    ([name, values]) => {
                      const numbers = values.filter(
                        (value): value is number => typeof value === "number",
                      );
                      const pinned = parsedParams[name];
                      if (numbers.length > 0 && numbers.length === values.length) {
                        const allIntegers = numbers.every(
                          (value) => Number.isInteger(value),
                        );
                        return (
                          <SuggestedValueInput
                            key={name}
                            label={name}
                            explanation={hyperparamStrings.suggestedRowExplanation}
                            value={typeof pinned === "number" ? pinned : null}
                            onChange={(value) =>
                              writeSuggestedParam(name, value)
                            }
                            suggestions={numbers}
                            // This is the catalog search-grid span, not
                            // the estimator's legal domain. It is descriptive
                            // only; custom values remain editable and the
                            // backend owns final parameter validation.
                            suggestedRange={{
                              min: Math.min(...numbers),
                              max: Math.max(...numbers),
                            }}
                            integer={allIntegers}
                          />
                        );
                      }
                      return (
                        <div key={name} className="suggested-value-input">
                          {/* the string-grid rows mirror the
                              SuggestedValueInput's own structure (label
                              + one-line explanation + control) so the
                              two row kinds read as one lane; the
                              SuggestedValueInput itself is numeric-only
                              by its §6.3 contract, so the string
                              vocabulary rides the select over the
                              registry's own values */}
                          <label
                            htmlFor={`hyperparam-${name}`}
                            className="block text-xs font-medium text-[var(--color-foreground)]"
                          >
                            {name}
                          </label>
                          <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                            {hyperparamStrings.suggestedRowExplanation}
                          </p>
                          <select
                            id={`hyperparam-${name}`}
                            className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm text-[var(--color-foreground)]"
                            value={
                              typeof pinned === "number" ||
                              typeof pinned === "string"
                                ? String(pinned)
                                : ""
                            }
                            onChange={(event) => {
                              const picked = event.target.value;
                              if (picked === "") {
                                writeSuggestedParam(name, null);
                                return;
                              }
                              // preserve the grid's own type: the option
                              // value is its string form, the write rides
                              // the original entry
                              const found = values.find(
                                (value) => String(value) === picked,
                              );
                              writeSuggestedParam(name, found ?? null);
                            }}
                          >
                            <option value="">
                              {hyperparamStrings.suggestedUnsetOption}
                            </option>
                            {values.map((value) => (
                              <option key={String(value)} value={String(value)}>
                                {String(value)}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    },
                  )}
                </div>
              </section>
            ) : null}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                {hyperparamStrings.fieldLabel}
              </span>
              <textarea
                value={modelParamsText}
                onChange={(event) => setModelParamsText(event.target.value)}
                placeholder={hyperparamStrings.placeholderExample}
                rows={4}
                spellCheck={false}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs"
              />
            </label>
            {modelParamsError !== null ? (
              <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
                {modelParamsError}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {hyperparamStrings.policyNote}
            </p>
          </CardContent>
        </Card>
    </>
  );
}
