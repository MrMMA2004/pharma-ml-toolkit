import { Card, CardContent } from "@/components/ui/card";
import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";
import { useTranslation } from "@/services/i18n";
import type { DatasetView, SplitStrategy } from "@/services/datasets/client";

type PreprocessStageProps = {
  readonly preprocess: boolean;
  readonly setPreprocess: (value: boolean) => void;
};

export function PreprocessStage({ preprocess, setPreprocess }: PreprocessStageProps) {
  const { t } = useTranslation();
  const preprocessStrings = t.mlPreprocess;
  return (
    <>
        <Card>
          <CardContent>
            <label className="flex items-center gap-2 text-sm text-[var(--color-foreground)]">
              <input
                type="checkbox"
                checked={preprocess}
                onChange={(event) => setPreprocess(event.target.checked)}
                className="h-4 w-4"
              />
              {preprocessStrings.checkboxLabel}
            </label>
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {preprocessStrings.policyNote}
            </p>
          </CardContent>
        </Card>

    </>
  );
}

type SplitCvStageProps = {
  readonly cv: number;
  readonly setCv: (value: number) => void;
  readonly tune: boolean;
  readonly setTune: (value: boolean) => void;
  readonly nJobs: number;
  readonly setNJobs: (value: number) => void;
  readonly randomState: number;
  readonly setRandomState: (value: number) => void;
  readonly splitStrategy: "none" | SplitStrategy;
  readonly setSplitStrategy: (value: "none" | SplitStrategy) => void;
  readonly splitSmilesColumn: string;
  readonly setSplitSmilesColumn: (value: string) => void;
  readonly splitGroupColumn: string;
  readonly setSplitGroupColumn: (value: string) => void;
  readonly splitTestSize: number;
  readonly setSplitTestSize: (value: number) => void;
  readonly selected: DatasetView | null;
};

export function SplitCvStage({
  cv,
  setCv,
  tune,
  setTune,
  nJobs,
  setNJobs,
  randomState,
  setRandomState,
  splitStrategy,
  setSplitStrategy,
  splitSmilesColumn,
  setSplitSmilesColumn,
  splitGroupColumn,
  setSplitGroupColumn,
  splitTestSize,
  setSplitTestSize,
  selected,
}: SplitCvStageProps) {
  const { t } = useTranslation();
  const splitStrings = t.mlSplitCV;
  return (
    <>
        <Card>
          <CardContent>
            <div className="flex flex-wrap items-end gap-3">
              {/* part23 Stage D §6.3/§6.4 — the split/CV knobs ride the
                  shared SuggestedValueInput: label + one-line scientific
                  explanation + suggestions anchored on the backend's own
                  schema + the real bounds mirrored. cv: routes/ml.py
                  TrainRequest `cv: int = Field(default=5, ge=2, le=10)`.
                  random_state: `int = 42` — the schema declares NO bound,
                  so none is mirrored (never invented). test_size:
                  TrainSplitSpec `gt=0.0, lt=1.0` — an OPEN interval, so no
                  closed min/max is mirrored either; 0.2 is the schema's
                  own default and 0.25 the workflow lane's held-out
                  fallback. The form always sends a number, so a null (the
                  field emptied) keeps the previous value — the payload
                  contract is unchanged. */}
              <SuggestedValueInput
                label={splitStrings.cvFoldsLabel}
                explanation={splitStrings.cvFoldsExplanation}
                value={cv}
                onChange={(value) => {
                  if (value !== null) {
                    setCv(value);
                  }
                }}
                suggestions={[3, 5, 10]}
                min={2}
                max={10}
                integer
                defaultValue={5}
              />
              <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
                <input
                  type="checkbox"
                  checked={tune}
                  onChange={(event) => setTune(event.target.checked)}
                  className="h-4 w-4"
                />
                {splitStrings.tuneLabel}
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                n_jobs
                <input
                  type="number"
                  min={-1}
                  max={64}
                  value={nJobs}
                  onChange={(event) => setNJobs(Number(event.target.value))}
                  className="mt-1 w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                />
              </label>
              <span className="basis-full text-[10px] leading-snug text-[var(--color-muted-foreground)]">
                {splitStrings.nJobsNote}
              </span>
              <SuggestedValueInput
                label={splitStrings.randomSeedLabel}
                explanation={splitStrings.randomSeedExplanation}
                value={randomState}
                onChange={(value) => {
                  if (value !== null) {
                    setRandomState(value);
                  }
                }}
                suggestions={[0, 42, 123, 2024]}
                integer
                defaultValue={42}
              />
              <label className="text-xs text-[var(--color-muted-foreground)]">
                {splitStrings.splitStrategyLabel}
                <select
                  value={splitStrategy}
                  onChange={(event) =>
                    setSplitStrategy(event.target.value as "none" | SplitStrategy)}
                  className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="none">{splitStrings.strategyNone}</option>
                  <option value="random">random</option>
                  <option value="stratified">stratified</option>
                  <option value="scaffold">scaffold</option>
                  <option value="group">group</option>
                  <option value="kennard_stone">kennard_stone</option>
                  <option value="temporal">temporal</option>
                </select>
              </label>
              {splitStrategy === "scaffold" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {splitStrings.smilesColumnLabel}
                  <select
                    value={splitSmilesColumn}
                    onChange={(event) => setSplitSmilesColumn(event.target.value)}
                    className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{splitStrings.smilesAutoDetect}</option>
                    {(selected?.columns ?? []).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {splitStrategy === "group" ? (
                <label className="text-xs text-[var(--color-muted-foreground)]">
                  {splitStrings.groupColumnLabel}
                  <select
                    value={splitGroupColumn}
                    onChange={(event) => setSplitGroupColumn(event.target.value)}
                    className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                  >
                    <option value="">{splitStrings.groupColumnSelect}</option>
                    {(selected?.columns ?? []).map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {splitStrategy !== "none" ? (
                <SuggestedValueInput
                  label={splitStrings.heldOutSizeLabel}
                  explanation={splitStrings.heldOutSizeExplanation}
                  value={splitTestSize}
                  onChange={(value) => {
                    if (value !== null) {
                      setSplitTestSize(value);
                    }
                  }}
                  suggestions={[0.2, 0.25, 0.3]}
                  step={0.05}
                  defaultValue={0.2}
                />
              ) : null}
            </div>
            {splitStrategy === "group" && splitGroupColumn === "" ? (
              <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
                {splitStrings.groupColumnRequiredNote}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {splitStrings.policyNote}
            </p>
          </CardContent>
        </Card>

    </>
  );
}
