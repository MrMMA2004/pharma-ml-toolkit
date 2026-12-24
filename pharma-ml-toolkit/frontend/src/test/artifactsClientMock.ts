import { vi } from "vitest";

/**
 * Shared mock for `@/services/artifacts/client`.
 *
 * Covers the whole surface the pages call: `download`, `list` (workflow
 * artifact fallback) and `listByWorkflow`. Use it from a test with:
 *
 *   vi.mock("@/services/artifacts/client", async () => {
 *     const { createArtifactsClientMock } = await import(
 *       "@/test/artifactsClientMock"
 *     );
 *     return createArtifactsClientMock();
 *   });
 */
export function createArtifactsClientMock() {
  return {
    artifactsApi: {
      download: vi.fn(),
      exportBundle: vi.fn(),
      list: vi.fn(async () => []),
      listByWorkflow: vi.fn(async () => []),
    },
    parseArtifactView: vi.fn(),
  };
}
