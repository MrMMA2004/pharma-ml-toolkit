import { api } from "@/services/api/client";

export interface LigandLibraryRecord {
  readonly name: string;
  readonly smiles: string;
}

interface CanonicalIdentity {
  readonly standard_inchi: string;
  readonly standard_inchi_key: string;
  readonly molecular_formula: string;
  readonly canonical_isomeric_smiles: readonly string[];
}

interface CanonicalLigandEntry extends CanonicalIdentity {
  readonly records: readonly {
    readonly row: number;
    readonly name: string;
    readonly input_smiles: string;
    readonly canonical_isomeric_smiles: string;
  }[];
}

interface MatchedLigandEntry extends CanonicalIdentity {
  readonly left_records: CanonicalLigandEntry["records"];
  readonly right_records: CanonicalLigandEntry["records"];
  readonly left_count: number;
  readonly right_count: number;
}

export interface LigandReconciliationResult {
  readonly identity_basis: string;
  readonly counts: {
    readonly left_input_records: number;
    readonly right_input_records: number;
    readonly left_unique_valid_structures: number;
    readonly right_unique_valid_structures: number;
    readonly exact_matches: number;
    readonly left_only: number;
    readonly right_only: number;
    readonly rejected: number;
  };
  readonly matched: readonly MatchedLigandEntry[];
  readonly left_only: readonly CanonicalLigandEntry[];
  readonly right_only: readonly CanonicalLigandEntry[];
  readonly rejected: readonly {
    readonly side: "left" | "right";
    readonly row: number;
    readonly name: string;
    readonly smiles: string;
    readonly error: string;
  }[];
}

export async function reconcileLigandLibraries(
  left: readonly LigandLibraryRecord[],
  right: readonly LigandLibraryRecord[],
): Promise<LigandReconciliationResult> {
  const response = await api.post<unknown>("/api/v1/docking/ligands/reconcile", {
    left,
    right,
  });
  if (typeof response !== "object" || response === null) {
    throw new Error("The ligand reconciliation endpoint returned an invalid response.");
  }
  const value = response as Record<string, unknown>;
  if (
    typeof value["identity_basis"] !== "string" ||
    typeof value["counts"] !== "object" ||
    value["counts"] === null ||
    !Array.isArray(value["matched"]) ||
    !Array.isArray(value["left_only"]) ||
    !Array.isArray(value["right_only"]) ||
    !Array.isArray(value["rejected"])
  ) {
    throw new Error("The ligand reconciliation response does not satisfy its canonical identity contract.");
  }
  return value as unknown as LigandReconciliationResult;
}
