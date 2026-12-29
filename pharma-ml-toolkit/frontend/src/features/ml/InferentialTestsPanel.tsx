import { useMemo, useRef, useState } from "react";
import { BarChart3, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import {
  inferentialApi,
  type InferentialAnalysisResult,
  type InferentialGroupInput,
  type InferentialPairwiseResult,
} from "@/services/ml/inferential";

const TEXTAREA_CLASS =
  "min-h-36 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-sm";
const NUMBER_FORMAT = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 4,
});

function formatNumber(value: number): string {
  return NUMBER_FORMAT.format(value);
}

function parseGroups(source: string): InferentialGroupInput[] {
  const groups: InferentialGroupInput[] = [];
  const labels = new Set<string>();
  const lines = source.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    if (rawLine === undefined) continue;
    const line = rawLine.trim();
    if (line.length === 0) continue;
    const separator = line.indexOf(":");
    if (separator <= 0) {
      throw new Error(`Line ${index + 1}: use "Group label: value, value, …".`);
    }
    const label = line.slice(0, separator).trim();
    const rawValues = line.slice(separator + 1).split(",").map((part) => part.trim());
    if (label.length === 0) {
      throw new Error(`Line ${index + 1}: group label is empty.`);
    }
    const key = label.toLocaleLowerCase();
    if (labels.has(key)) {
      throw new Error(`Line ${index + 1}: duplicate group label "${label}".`);
    }
    if (rawValues.some((part) => part.length === 0)) {
      throw new Error(`Line ${index + 1}: remove empty values between commas.`);
    }
    const values = rawValues.map(Number);
    if (values.some((value) => !Number.isFinite(value))) {
      throw new Error(`Line ${index + 1}: all observations must be finite numbers.`);
    }
    if (values.length < 2) {
      throw new Error(`Line ${index + 1}: each group needs at least two observations.`);
    }
    if (values.length > 10_000) {
      throw new Error(`Line ${index + 1}: a group cannot exceed 10,000 observations.`);
    }
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
      (values.length - 1);
    if (!Number.isFinite(variance) || variance <= 0) {
      throw new Error(`Line ${index + 1}: group "${label}" must have non-zero variance.`);
    }
    labels.add(key);
    groups.push({ label, values });
  }

  if (groups.length < 2) {
    throw new Error("Provide at least two groups, one group per line.");
  }
  if (groups.length > 12) {
    throw new Error("A maximum of 12 groups is supported in one analysis.");
  }
  const total = groups.reduce((sum, group) => sum + group.values.length, 0);
  if (total > 100_000) {
    throw new Error("The analysis is limited to 100,000 observations in total.");
  }
  return groups;
}

function resultRows(result: InferentialAnalysisResult): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [
    ...result.groups.map((group) => ({
      section: "Group summary",
      group: group.label,
      n: group.n,
      mean: group.mean,
      standard_deviation: group.std,
    })),
    {
      section: "Welch ANOVA",
      method: result.anova.method,
      df1: result.anova.df1,
      df2: result.anova.df2,
      F: result.anova.F,
      p_value: result.anova.p_value,
    },
    ...result.tukey.map((row) => ({
      section: "Tukey HSD",
      group_a: row.group_a,
      group_b: row.group_b,
      mean_difference: row.difference,
      standard_error: row.standard_error,
      statistic: row.statistic,
      adjusted_p_value: row.p_adjusted,
    })),
    ...result.games_howell.map((row) => ({
      section: "Games–Howell",
      group_a: row.group_a,
      group_b: row.group_b,
      mean_difference: row.difference,
      standard_error: row.standard_error,
      statistic: row.statistic,
      adjusted_p_value: row.p_adjusted,
    })),
  ];
  return rows;
}

function PairwiseTable({
  rows,
  title,
}: {
  readonly rows: readonly InferentialPairwiseResult[];
  readonly title: string;
}) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">{title}</h4>
      <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
        <table className="min-w-full text-xs">
          <thead className="bg-[var(--color-muted)]/40">
            <tr>
              {["Group A", "Group B", "Mean difference", "SE", "Statistic", "Adjusted p"].map((label) => (
                <th key={label} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.group_a}::${row.group_b}`} className="border-t border-[var(--color-border)]">
                <td className="whitespace-nowrap px-3 py-2">{row.group_a}</td>
                <td className="whitespace-nowrap px-3 py-2">{row.group_b}</td>
                <td className="px-3 py-2 font-mono">{formatNumber(row.difference)}</td>
                <td className="px-3 py-2 font-mono">{formatNumber(row.standard_error)}</td>
                <td className="px-3 py-2 font-mono">{formatNumber(row.statistic)}</td>
                <td className="px-3 py-2 font-mono">{formatNumber(row.p_adjusted)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Restores the archived Foundations inferential-tests tab inside the
 * existing ML → Distributions stage. Welch ANOVA, Tukey HSD and
 * Games–Howell all call the maintained backend statistical engines.
 */
export function InferentialTestsPanel({
  onResult,
}: {
  readonly onResult?: (payload: StageResultPayload | null) => void;
}) {
  const [groupsText, setGroupsText] = useState(
    "Control: 1.2, 1.4, 1.1, 1.5, 1.3\nDose A: 1.8, 2.0, 1.7, 2.1, 1.9\nDose B: 2.6, 2.4, 2.8, 2.7, 2.5",
  );
  const [result, setResult] = useState<InferentialAnalysisResult | null>(null);
  const [submittedGroups, setSubmittedGroups] = useState<readonly InferentialGroupInput[]>([]);
  const [submittedText, setSubmittedText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidated, setInvalidated] = useState(false);

  const groupsTextRef = useRef(groupsText);

  const resultIsCurrent = result !== null && submittedText === groupsText;

  const traces = useMemo<readonly PlotTrace[]>(
    () =>
      submittedGroups.map((group) => ({
        type: "box",
        name: group.label,
        x: group.values.map(() => group.label),
        y: group.values,
        boxpoints: "outliers",
        hovertemplate: "%{x}<br>Value: %{y}<extra></extra>",
      })),
    [submittedGroups],
  );

  const runAnalysis = async () => {
    const inputSnapshot = groupsText;
    setBusy(true);
    setError(null);
    try {
      const parsed = parseGroups(inputSnapshot);
      const response = await inferentialApi.analyze(parsed);
      if (groupsTextRef.current !== inputSnapshot) return;
      setSubmittedGroups(parsed);
      setSubmittedText(inputSnapshot);
      setResult(response);
      setInvalidated(false);
      const figures = [{
        id: "inferential-group-distributions",
        label: "Group distributions",
        description: "Box plots of the submitted independent observations.",
        plotly: {
          data: parsed.map((group) => ({
            type: "box",
            name: group.label,
            x: group.values.map(() => group.label),
            y: group.values,
            boxpoints: "outliers",
            hovertemplate: "%{x}<br>Value: %{y}<extra></extra>",
          })),
          layout: {
            title: { text: "Group distributions" },
            xaxis: { title: { text: "Group" } },
            yaxis: { title: { text: "Observation" } },
            boxmode: "group",
          },
        },
      }];
      onResult?.({
        title: "Inferential group analysis",
        rows: resultRows(response),
        figures,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 aria-hidden className="h-4 w-4" />
          Inferential group tests
        </CardTitle>
        <CardDescription>
          Welch one-way ANOVA with Tukey HSD and Games–Howell pairwise comparisons. Enter one independent group per line as “label: value, value, …”.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Independent groups</span>
          <textarea
            className={TEXTAREA_CLASS}
            value={groupsText}
            onChange={(event) => {
              groupsTextRef.current = event.target.value;
              setGroupsText(event.target.value);
              if (result !== null) {
                setResult(null);
                setSubmittedGroups([]);
                setSubmittedText("");
                setInvalidated(true);
                onResult?.(null);
              }
            }}
            aria-label="Independent groups"
            spellCheck={false}
          />
        </label>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          2–12 groups; at least two finite observations and non-zero within-group variance per group; up to 100,000 observations total. Group labels must be unique.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => void runAnalysis()} disabled={busy}>
            <Play aria-hidden className="h-3.5 w-3.5" />
            {busy ? "Analyzing…" : "Run inferential tests"}
          </Button>
          {resultIsCurrent ? (
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {result.n_groups} groups · {result.n_observations.toLocaleString()} observations
            </span>
          ) : null}
        </div>
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}
        {resultIsCurrent && result !== null ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">Welch F</p>
                <p className="mt-1 font-mono text-lg">{formatNumber(result.anova.F)}</p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">p-value</p>
                <p className="mt-1 font-mono text-lg">{formatNumber(result.anova.p_value)}</p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">Numerator df</p>
                <p className="mt-1 font-mono text-lg">{formatNumber(result.anova.df1)}</p>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs text-[var(--color-muted-foreground)]">Denominator df</p>
                <p className="mt-1 font-mono text-lg">{formatNumber(result.anova.df2)}</p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Group distributions</h4>
              <PlotlyFigure
                data={traces}
                height={320}
                ariaLabel="Box plots comparing the independent group observations"
                layout={{
                  xaxis: { title: { text: "Group" } },
                  yaxis: { title: { text: "Observation" } },
                  boxmode: "group",
                }}
              />
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Group summary</h4>
              <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
                <table className="min-w-full text-xs">
                  <thead className="bg-[var(--color-muted)]/40">
                    <tr>
                      {["Group", "n", "Mean", "Standard deviation"].map((label) => (
                        <th key={label} className="px-3 py-2 text-left font-semibold">{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.groups.map((group) => (
                      <tr key={group.label} className="border-t border-[var(--color-border)]">
                        <td className="px-3 py-2">{group.label}</td>
                        <td className="px-3 py-2 font-mono">{group.n}</td>
                        <td className="px-3 py-2 font-mono">{formatNumber(group.mean)}</td>
                        <td className="px-3 py-2 font-mono">{formatNumber(group.std)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <PairwiseTable rows={result.tukey} title="Tukey HSD — family-wise error control" />
            <PairwiseTable rows={result.games_howell} title="Games–Howell — unequal variances and sample sizes" />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              The two post-hoc procedures answer related but different assumptions: Tukey HSD uses a pooled-variance framework; Games–Howell is designed for unequal variances and unequal sample sizes. Interpret the selected procedure against the study design.
            </p>
          </div>
        ) : null}
        {invalidated ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Group inputs changed after this result. Run the analysis again to create a new result.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
