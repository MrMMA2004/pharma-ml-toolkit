/**
 * Advanced validation service client.
 *
 * Inputs refer only to registered session datasets. The backend remains
 * responsible for exact key-overlap checks and scientific validation.
 */

import { api } from "@/services/api/client";
import type { components } from "@/types/api.d";

export type NestedValidationRequest = components["schemas"]["NestedValidationRequest"];
export type UncertaintyRequest = components["schemas"]["UncertaintyRequest"];
export type ProbabilityCalibrationRequest =
  components["schemas"]["ProbabilityCalibrationRequest"];

export type AdvancedValidationResult = Readonly<Record<string, unknown>>;

function parseResult(raw: unknown, what: string): AdvancedValidationResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${what}: the backend returned an invalid result object`);
  }
  return raw as AdvancedValidationResult;
}

export const advancedValidationApi = {
  async nested(request: NestedValidationRequest): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/advanced-validation/nested", request),
      "nested validation",
    );
  },

  async uncertainty(request: UncertaintyRequest): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/advanced-validation/uncertainty", request),
      "uncertainty analysis",
    );
  },

  async probabilityCalibration(
    request: ProbabilityCalibrationRequest,
  ): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.post<unknown>(
        "/api/v1/ml/advanced-validation/probability-calibration",
        request,
      ),
      "probability calibration",
    );
  },
};


export const nestedValidationJobsApi = {
  async start(request: NestedValidationRequest): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.post<unknown>("/api/v1/ml/advanced-validation/nested/jobs", request),
      "nested validation job",
    );
  },

  async list(): Promise<readonly AdvancedValidationResult[]> {
    const response = parseResult(
      await api.get<unknown>("/api/v1/ml/advanced-validation/nested/runs"),
      "nested validation run list",
    );
    const runs = response["runs"];
    if (!Array.isArray(runs)) {
      throw new Error("nested validation run list: the backend did not return a runs array");
    }
    return runs.map((run) => parseResult(run, "nested validation run"));
  },

  async status(runId: string): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.get<unknown>(`/api/v1/ml/advanced-validation/nested/runs/${encodeURIComponent(runId)}`),
      "nested validation status",
    );
  },

  async cancel(runId: string): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.post<unknown>(`/api/v1/ml/advanced-validation/nested/runs/${encodeURIComponent(runId)}/cancel`, {}),
      "nested validation cancellation",
    );
  },

  async resume(runId: string): Promise<AdvancedValidationResult> {
    return parseResult(
      await api.post<unknown>(`/api/v1/ml/advanced-validation/nested/runs/${encodeURIComponent(runId)}/resume`, {}),
      "nested validation resume",
    );
  },
};
