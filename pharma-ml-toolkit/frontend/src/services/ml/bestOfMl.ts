/**
 * Best-of-ML capability client. Each call is backed by an explicit,
 * session-registered dataset or caller-supplied transaction baskets.
 * It never swaps to a synthetic demonstration when data is absent.
 */

import { api } from "@/services/api/client";

export interface BestOfMlBaseRequest {
  readonly dataset_id: string;
}

export interface BestOfMlPrivacyRequest extends BestOfMlBaseRequest {
  readonly column: string;
  readonly budget_id: string;
  readonly epsilon_limit: number;
  readonly idempotency_key: string;
  readonly epsilon: number;
  readonly lower_bound: number;
  readonly upper_bound: number;
  readonly histogram_bins: number;
  readonly accountant_epsilon: number;
  readonly delta: number;
  readonly steps: number;
}

export interface BestOfMlRecommenderRequest extends BestOfMlBaseRequest {
  readonly user_column: string;
  readonly item_column: string;
  readonly rating_column: string;
  readonly method: "user" | "item";
  readonly neighbours: number;
  readonly top_n: number;
  readonly user_id?: string | null;
}

export interface BestOfMlAnnRequest extends BestOfMlBaseRequest {
  readonly features: readonly string[];
  readonly probes: 1 | 2;
  readonly k: number;
  readonly n_queries: number;
}

export interface BestOfMlAdversarialRequest extends BestOfMlBaseRequest {
  readonly features: readonly string[];
  readonly target: string;
  readonly task: "classification" | "regression";
  readonly test_fraction: number;
  readonly regression_tolerance: number;
  readonly seed: number;
}

export interface BestOfMlTimeSeriesRequest extends BestOfMlBaseRequest {
  readonly column: string;
  readonly order_by?: string | null;
  readonly period: number;
  readonly max_lag: number;
  readonly changepoint_alpha: number;
}

export interface BestOfMlAssociationRequest {
  readonly transactions: readonly (readonly string[])[];
  readonly min_support: number;
  readonly min_confidence: number;
  readonly max_length: number;
}

export type BestOfMlResult = Readonly<Record<string, unknown>>;

function parseResult(raw: unknown, what: string): BestOfMlResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${what}: the backend returned an invalid object`);
  }
  return raw as BestOfMlResult;
}

export const bestOfMlApi = {
  async privacy(request: BestOfMlPrivacyRequest): Promise<BestOfMlResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/best-of-ml/privacy", request),
      "differential privacy",
    );
  },

  // r777 (the feat absorption): the privacy budget read lane — the
  // authoritative spend/accounting view for one idempotency-registered budget.
  async privacyBudget(budgetId: string): Promise<unknown> {
    return (
      await api.get<unknown>(
        `/api/v1/ml/best-of-ml/privacy/budgets/${encodeURIComponent(budgetId)}`,
      )
    );
  },

  async recommender(request: BestOfMlRecommenderRequest): Promise<BestOfMlResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/best-of-ml/recommender", request),
      "recommender",
    );
  },

  async annSearch(request: BestOfMlAnnRequest): Promise<BestOfMlResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/best-of-ml/ann-search", request),
      "ANN search",
    );
  },

  async adversarial(request: BestOfMlAdversarialRequest): Promise<BestOfMlResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/best-of-ml/adversarial", request),
      "adversarial audit",
    );
  },

  async timeSeries(request: BestOfMlTimeSeriesRequest): Promise<BestOfMlResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/best-of-ml/time-series", request),
      "time-series analysis",
    );
  },

  async associationRules(request: BestOfMlAssociationRequest): Promise<BestOfMlResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/best-of-ml/association-rules", request),
      "association rules",
    );
  },
};
