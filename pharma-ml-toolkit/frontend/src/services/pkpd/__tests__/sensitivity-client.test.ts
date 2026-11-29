import { describe, expect, it } from "vitest";

import { parseSensitivityResponse } from "@/services/pkpd/client";

/**
 * PK-4 (the roadmap's row 30) — the sensitivity client pair: the
 * strict parser over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the answer mirrors field-for-field (the model's own echo, the
 *   sa.csv rows — QuantityPath/Parameter/PKParameter/Value, a
 *   legitimate 0.0 elasticity stays 0.0 — the engine's own
 *   cumulative-0.9 thresholded ranking, and the 31-entry
 *   standard-PK-parameter registry rows); a malformed answer is the
 *   parser's own refusal (a missing rows array, a null Value, a
 *   registry row without its dimension, a bogus model literal, a
 *   non-numeric params echo).
 */

const SENSITIVITY_ANSWER: Record<string, unknown> = {
  model: "iv-bolus",
  pk_parameter: "AUC_inf",
  dose: 100.0,
  params: { CL: 5.0, V: 20.0 },
  number_of_steps: 2,
  variation_range: 0.1,
  output_path: "Organism|PeripheralVenousBlood|Drug",
  rows: [
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "CL",
      PKParameter: "AUC_inf",
      Value: -1.0,
    },
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "V",
      PKParameter: "AUC_inf",
      Value: 0.0,
    },
  ],
  thresholded_rows: [
    {
      QuantityPath: "Organism|PeripheralVenousBlood|Drug",
      Parameter: "CL",
      PKParameter: "AUC_inf",
      Value: -1.0,
    },
  ],
  registry: [
    {
      name: "C_max",
      displayName: "C_max",
      mode: "Always",
      dimension: "Concentration (molar)",
    },
    {
      name: "AUC_inf",
      displayName: "AUC_inf",
      mode: "Single",
      dimension: "AUC (molar)",
    },
    {
      name: "Vss",
      displayName: "Vss",
      mode: "Single",
      dimension: "Volume per body weight",
    },
  ],
};

describe("parseSensitivityResponse — the PK-4 client pair", () => {
  it("mirrors the answer field-for-field (the 0.0 elasticity stays 0.0)", () => {
    const parsed = parseSensitivityResponse(
      structuredClone(SENSITIVITY_ANSWER),
      "sensitivity",
    );
    expect(parsed.model).toEqual("iv-bolus");
    expect(parsed.pk_parameter).toEqual("AUC_inf");
    expect(parsed.dose).toEqual(100.0);
    expect(parsed.params).toEqual({ CL: 5.0, V: 20.0 });
    expect(parsed.number_of_steps).toEqual(2);
    expect(parsed.variation_range).toEqual(0.1);
    expect(parsed.output_path).toEqual(
      "Organism|PeripheralVenousBlood|Drug",
    );
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.Parameter).toEqual("CL");
    expect(parsed.rows[0]?.Value).toEqual(-1.0);
    expect(parsed.rows[1]?.Parameter).toEqual("V");
    expect(parsed.rows[1]?.Value).toEqual(0.0);
    expect(parsed.rows[1]?.PKParameter).toEqual("AUC_inf");
    expect(parsed.rows[1]?.QuantityPath).toEqual(
      "Organism|PeripheralVenousBlood|Drug",
    );
    // the engine's own cumulative-0.9 ranking
    expect(parsed.thresholded_rows).toHaveLength(1);
    expect(parsed.thresholded_rows[0]?.Parameter).toEqual("CL");
    // the registry frame rides the answer verbatim
    expect(parsed.registry).toHaveLength(3);
    expect(parsed.registry[0]?.name).toEqual("C_max");
    expect(parsed.registry[0]?.mode).toEqual("Always");
    expect(parsed.registry[0]?.dimension).toEqual("Concentration (molar)");
    expect(parsed.registry[2]?.name).toEqual("Vss");
  });

  it("accepts an empty thresholded ranking (an all-zero tornado)", () => {
    const allZero = structuredClone(SENSITIVITY_ANSWER);
    allZero.rows = [
      {
        QuantityPath: "Organism|PeripheralVenousBlood|Drug",
        Parameter: "CL",
        PKParameter: "Vd",
        Value: 0.0,
      },
      {
        QuantityPath: "Organism|PeripheralVenousBlood|Drug",
        Parameter: "V",
        PKParameter: "Vd",
        Value: 0.0,
      },
    ];
    allZero.thresholded_rows = [];
    const parsed = parseSensitivityResponse(allZero, "sensitivity");
    expect(parsed.thresholded_rows).toHaveLength(0);
    expect(parsed.rows).toHaveLength(2);
  });

  it("accepts the bateman model echo", () => {
    const bateman = structuredClone(SENSITIVITY_ANSWER);
    bateman.model = "bateman";
    bateman.pk_parameter = "t_max";
    bateman.params = { CL: 5.0, V: 20.0, ka: 1.5, F: 0.9 };
    const parsed = parseSensitivityResponse(bateman, "sensitivity");
    expect(parsed.model).toEqual("bateman");
    expect(parsed.pk_parameter).toEqual("t_max");
    expect(parsed.params).toEqual({ CL: 5.0, V: 20.0, ka: 1.5, F: 0.9 });
  });

  it("refuses a bogus model literal or a non-object answer", () => {
    const bogus = structuredClone(SENSITIVITY_ANSWER);
    bogus.model = "two-bolus";
    expect(() => parseSensitivityResponse(bogus, "sensitivity")).toThrow(
      /model is not "iv-bolus" or "bateman"/,
    );
    expect(() => parseSensitivityResponse(null, "sensitivity")).toThrow(
      /object/,
    );
    // a non-object answer fails the model narrowing (an array is an
    // object to typeof, but carries no model)
    expect(() =>
      parseSensitivityResponse([1, 2], "sensitivity"),
    ).toThrow(/model/);
  });

  it("refuses a missing or non-array rows block", () => {
    const missing = structuredClone(SENSITIVITY_ANSWER);
    delete (missing as Record<string, unknown>)["rows"];
    expect(() => parseSensitivityResponse(missing, "sensitivity")).toThrow(
      /rows: expected an array/,
    );
    const notArray = structuredClone(SENSITIVITY_ANSWER);
    notArray.rows = {};
    expect(() => parseSensitivityResponse(notArray, "sensitivity")).toThrow(
      /rows: expected an array/,
    );
    const empty = structuredClone(SENSITIVITY_ANSWER);
    empty.rows = [];
    expect(() => parseSensitivityResponse(empty, "sensitivity")).toThrow(
      /rows: 0 rows, at least 1 required/,
    );
  });

  it("refuses a row with a null or non-numeric Value", () => {
    const nullValue = structuredClone(SENSITIVITY_ANSWER);
    (nullValue["rows"] as Array<Record<string, unknown>>)[1]!["Value"] = null;
    expect(() => parseSensitivityResponse(nullValue, "sensitivity")).toThrow(
      /rows\[1\]: Value is not a finite number/,
    );
    const stringRow = structuredClone(SENSITIVITY_ANSWER);
    (stringRow["rows"] as Array<Record<string, unknown>>)[0]!["Value"] =
      "-1";
    expect(() => parseSensitivityResponse(stringRow, "sensitivity")).toThrow(
      /rows\[0\]: Value is not a finite number/,
    );
  });

  it("refuses a row missing its schema strings", () => {
    const noParameter = structuredClone(SENSITIVITY_ANSWER);
    delete (noParameter["rows"] as Array<Record<string, unknown>>)[0]![
      "Parameter"
    ];
    expect(() => parseSensitivityResponse(noParameter, "sensitivity")).toThrow(
      /Parameter/,
    );
    const noPath = structuredClone(SENSITIVITY_ANSWER);
    delete (noPath["rows"] as Array<Record<string, unknown>>)[0]![
      "QuantityPath"
    ];
    expect(() => parseSensitivityResponse(noPath, "sensitivity")).toThrow(
      /QuantityPath/,
    );
    const noRegistry = structuredClone(SENSITIVITY_ANSWER);
    noRegistry.registry = "the registry";
    expect(() => parseSensitivityResponse(noRegistry, "sensitivity")).toThrow(
      /registry is not a non-empty array/,
    );
    const emptyRegistry = structuredClone(SENSITIVITY_ANSWER);
    emptyRegistry.registry = [];
    expect(() =>
      parseSensitivityResponse(emptyRegistry, "sensitivity"),
    ).toThrow(/registry is not a non-empty array/);
  });

  it("refuses a registry row without its own fields", () => {
    for (const field of ["name", "displayName", "mode", "dimension"]) {
      const broken = structuredClone(SENSITIVITY_ANSWER);
      delete (broken["registry"] as Array<Record<string, unknown>>)[0]![
        field
      ];
      expect(() =>
        parseSensitivityResponse(broken, "sensitivity"),
      ).toThrow(new RegExp(field));
    }
  });

  it("refuses a non-numeric params echo or missing knobs", () => {
    const badParams = structuredClone(SENSITIVITY_ANSWER);
    badParams.params = { CL: 5.0, V: "20" };
    expect(() => parseSensitivityResponse(badParams, "sensitivity")).toThrow(
      /params\[V\]: not a finite number/,
    );
    const emptyParams = structuredClone(SENSITIVITY_ANSWER);
    emptyParams.params = {};
    expect(() =>
      parseSensitivityResponse(emptyParams, "sensitivity"),
    ).toThrow(/params carries no reference values/);
    const missingDose = structuredClone(SENSITIVITY_ANSWER);
    delete (missingDose as Record<string, unknown>)["dose"];
    expect(() =>
      parseSensitivityResponse(missingDose, "sensitivity"),
    ).toThrow(/dose\/number_of_steps\/variation_range/);
    const missingPath = structuredClone(SENSITIVITY_ANSWER);
    delete (missingPath as Record<string, unknown>)["output_path"];
    expect(() =>
      parseSensitivityResponse(missingPath, "sensitivity"),
    ).toThrow(/output_path/);
    const missingThresholded = structuredClone(SENSITIVITY_ANSWER);
    delete (missingThresholded as Record<string, unknown>)["thresholded_rows"];
    expect(() =>
      parseSensitivityResponse(missingThresholded, "sensitivity"),
    ).toThrow(/thresholded_rows: expected an array/);
  });
});
