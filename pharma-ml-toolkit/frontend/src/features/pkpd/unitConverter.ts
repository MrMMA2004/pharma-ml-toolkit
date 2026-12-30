export type UnitDimension = "mass" | "volume" | "amount" | "concentration" | "time";

export const UNIT_SCALES: Readonly<Record<UnitDimension, Readonly<Record<string, number>>>> = {
  mass: { kg: 1e3, g: 1, mg: 1e-3, ug: 1e-6, "µg": 1e-6, mcg: 1e-6, ng: 1e-9, pg: 1e-12 },
  volume: { L: 1, mL: 1e-3, ml: 1e-3, uL: 1e-6, "µL": 1e-6, nL: 1e-9 },
  amount: { mol: 1, mmol: 1e-3, umol: 1e-6, "µmol": 1e-6, nmol: 1e-9 },
  concentration: { M: 1, mM: 1e-3, uM: 1e-6, "µM": 1e-6, nM: 1e-9, pM: 1e-12 },
  time: { s: 1, min: 60, h: 3600, hr: 3600, d: 86400, day: 86400 },
};

export class UnitConversionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnitConversionError";
  }
}

export function unitsForDimension(dimension: UnitDimension): string[] {
  return Object.keys(UNIT_SCALES[dimension]).sort();
}

export function dimensionOf(unit: string): UnitDimension {
  const clean = unit.trim();
  for (const [dimension, units] of Object.entries(UNIT_SCALES) as Array<[UnitDimension, Readonly<Record<string, number>>]>) {
    if (Object.prototype.hasOwnProperty.call(units, clean)) return dimension;
  }
  throw new UnitConversionError(`Unknown unit "${clean}". Choose a unit from the selected dimension.`);
}

export function convertUnits(value: number, fromUnit: string, toUnit: string): number {
  if (!Number.isFinite(value)) throw new UnitConversionError("Value must be finite.");
  const from = fromUnit.trim();
  const to = toUnit.trim();
  const fromDimension = dimensionOf(from);
  const toDimension = dimensionOf(to);
  if (fromDimension !== toDimension) {
    throw new UnitConversionError(`Cannot convert ${fromDimension} "${from}" to ${toDimension} "${to}".`);
  }
  const fromScale = UNIT_SCALES[fromDimension][from];
<<<<<<< HEAD
  const toScale = UNIT_SCALES[toDimension][to];
=======
  const toScale = UNIT_SCA[toDimension][to];
>>>>>>> origin/audit/legacy-webgui-to-windows-2026-12-29
  if (fromScale === undefined || toScale === undefined) {
    throw new UnitConversionError("The selected unit is not registered for its dimension.");
  }
  return value * fromScale / toScale;
}
