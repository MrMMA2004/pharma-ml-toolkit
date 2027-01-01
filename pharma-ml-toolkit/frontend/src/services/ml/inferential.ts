/**
 * Inferential group comparison client — Welch ANOVA with Tukey HSD and
 * Games–Howell post-hoc comparisons. Response parsing is strict so a
 * malformed backend result cannot silently become an empty results panel.
 */

import { api } from "@/services/api/client";

export interface InferentialGroupInput {
  readonly label: string;
  readonly values: readonly number[];
}

export interface InferentialGroupSummary {
  readonly label: string;
  readonly n: number;
  readonly mean: number;
  readonly std: number;
}

export interface InferentialAnovaResult {
  readonly method: "Welch ANOVA";
  readonly df1: number;
  readonly df2: number;
  readonly F: number;
  readonly p_value: number;
}

export interface InferentialPairwiseResult {
  readonly method: "Tukey HSD" | "Games–Howell";
  readonly group_a: string;
  readonly group_b: string;
  readonly mean_a: number;
  readonly mean_b: number;
  readonly difference: number;
  readonly standard_error: number;
  readonly statistic: number;
  readonly p_adjusted: number;
}

export interface InferentialAnalysisResult {
  readonly groups: readonly InferentialGroupSummary[];
  readonly anova: InferentialAnovaResult;
  readonly tukey: readonly InferentialPairwiseResult[];
  readonly games_howell: readonly InferentialPairwiseResult[];
  readonly n_groups: number;
  readonly n_observations: number;
}

function expectObject(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${what}: expected an object`);
  }
  return raw as Record<string, unknown>;
}

function expectString(raw: unknown, what: string): string {
  if (typeof raw !== "string" || raw.length === 0) {
    throw new Error(`${what}: expected a non-empty string`);
  }
  return raw;
}

function expectNumber(raw: unknown, what: string): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Error(`${what}: expected a finite number`);
  }
  return raw;
}

function expectInteger(raw: unknown, what: string): number {
  const value = expectNumber(raw, what);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${what}: expected a non-negative integer`);
  }
  return value;
}

function parseGroups(raw: unknown): InferentialGroupSummary[] {
  if (!Array.isArray(raw)) {
    throw new Error("inferential groups: expected an array");
  }
  return raw.map((entry, index) => {
    const group = expectObject(entry, `inferential group ${index}`);
    return {
      label: expectString(group["label"], `groups[${index}].label`),
      n: expectInteger(group["n"], `groups[${index}].n`),
      mean: expectNumber(group["mean"], `groups[${index}].mean`),
      std: expectNumber(group["std"], `groups[${index}].std`),
    };
  });
}

function parsePairwise(
  raw: unknown,
  expectedMethod: InferentialPairwiseResult["method"],
): InferentialPairwiseResult[] {
  if (!Array.isArray(raw)) {
    throw new Error(`inferential ${expectedMethod}: expected an array`);
  }
  return raw.map((entry, index) => {
    const row = expectObject(entry, `${expectedMethod} row ${index}`);
    const method = expectString(row["method"], `${expectedMethod}.method`);
    if (method !== expectedMethod) {
      throw new Error(`${expectedMethod}: unexpected method ${method}`);
    }
    const pAdjusted = expectNumber(row["p_adjusted"], `${expectedMethod}.p_adjusted`);
    if (pAdjusted < 0 || pAdjusted > 1) {
      throw new Error(`${expectedMethod}: adjusted p-value is outside [0, 1]`);
    }
    return {
      method: expectedMethod,
      group_a: expectString(row["group_a"], `${expectedMethod}.group_a`),
      group_b: expectString(row["group_b"], `${expectedMethod}.group_b`),
      mean_a: expectNumber(row["mean_a"], `${expectedMethod}.mean_a`),
      mean_b: expectNumber(row["mean_b"], `${expectedMethod}.mean_b`),
      difference: expectNumber(row["difference"], `${expectedMethod}.difference`),
      standard_error: expectNumber(row["standard_error"], `${expectedMethod}.standard_error`),
      statistic: expectNumber(row["statistic"], `${expectedMethod}.statistic`),
      p_adjusted: pAdjusted,
    };
  });
}

export const inferentialApi = {
  async analyze(
    groups: readonly InferentialGroupInput[],
  ): Promise<InferentialAnalysisResult> {
    const raw = await api.post<Record<string, unknown>>(
      "/api/v1/inferential/analyze",
      { groups },
    );
    const anovaRaw = expectObject(raw["anova"], "inferential ANOVA");
    const method = expectString(anovaRaw["method"], "inferential ANOVA method");
    if (method !== "Welch ANOVA") {
      throw new Error(`inferential ANOVA: unexpected method ${method}`);
    }
    const pValue = expectNumber(anovaRaw["p_value"], "inferential ANOVA p-value");
    if (pValue < 0 || pValue > 1) {
      throw new Error("inferential ANOVA p-value is outside [0, 1]");
    }
    const result: InferentialAnalysisResult = {
      groups: parseGroups(raw["groups"]),
      anova: {
        method,
        df1: expectNumber(anovaRaw["df1"], "inferential ANOVA df1"),
        df2: expectNumber(anovaRaw["df2"], "inferential ANOVA df2"),
        F: expectNumber(anovaRaw["F"], "inferential ANOVA F"),
        p_value: pValue,
      },
      tukey: parsePairwise(raw["tukey"], "Tukey HSD"),
      games_howell: parsePairwise(raw["games_howell"], "Games–Howell"),
      n_groups: expectInteger(raw["n_groups"], "inferential n_groups"),
      n_observations: expectInteger(raw["n_observations"], "inferential n_observations"),
    };
    if (result.groups.length !== result.n_groups) {
      throw new Error("inferential response: group count does not match the group summaries");
    }
    return result;
  },
};
