import { useEffect, useMemo, useState } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  convertUnits,
  UNIT_SCALES,
  unitsForDimension,
  type UnitDimension,
} from "@/features/pkpd/unitConverter";

export interface PKPDQuickCalculatorRow {
  readonly tool: string;
  readonly metric: string;
  readonly value: number;
  readonly unit: string;
  readonly formula: string;
  readonly note?: string;
}

interface Props {
  readonly onResultsChange?: (rows: readonly PKPDQuickCalculatorRow[]) => void;
}

function readNumber(value: string, allowZero = false): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  if (allowZero ? parsed < 0 : parsed <= 0) return null;
  return parsed;
}

function display(value: number | null, digits = 4): string {
  return value === null ? "—" : value.toLocaleString("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

function NumberInput({
  id,
  label,
  unit,
  value,
  onChange,
  min,
  optional = false,
}: {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly min?: string;
  readonly optional?: boolean;
}) {
  return (
    <label htmlFor={id} className="flex min-w-0 flex-col gap-1 text-xs">
      <span className="font-medium text-[var(--color-foreground)]">
        {label} <span className="text-[var(--color-muted-foreground)]">({unit})</span>
        {optional ? <span className="font-normal text-[var(--color-muted-foreground)]"> · optional</span> : null}
      </span>
      <input
        id={id}
        aria-label={`${label} (${unit})`}
        type="number"
        inputMode="decimal"
        min={min}
        step="any"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-sm tabular-nums"
      />
    </label>
  );
}

function Metric({
  label,
  value,
  unit,
  formula,
  status,
}: {
  readonly label: string;
  readonly value: number | null;
  readonly unit: string;
  readonly formula: string;
  readonly status?: string;
}) {
  return (
    <div className="min-w-0 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3">
      <div className="text-xs text-[var(--color-muted-foreground)]">{label}</div>
      <div className="mt-1 break-words text-lg font-semibold tabular-nums">
        {display(value, 6)} <span className="text-xs font-normal text-[var(--color-muted-foreground)]">{unit}</span>
      </div>
      <div className="mt-1 break-words font-mono text-[10px] text-[var(--color-muted-foreground)]">{formula}</div>
      {status ? <div className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">{status}</div> : null}
    </div>
  );
}

function CreatinineClearanceCalculator({
  onRows,
}: {
  readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void;
}) {
  const [ageText, setAgeText] = useState("");
  const [weightText, setWeightText] = useState("");
  const [scrText, setScrText] = useState("");
  const [correction, setCorrection] = useState<"standard" | "female">("standard");
  const age = readNumber(ageText);
  const weight = readNumber(weightText);
  const scr = readNumber(scrText);
  const ageValid = age !== null && Number.isInteger(age) && age >= 18 && age <= 120;
  const factor = correction === "female" ? 0.85 : 1;
  const crcl =
    ageValid && weight !== null && scr !== null
      ? ((140 - age) * weight * factor) / (72 * scr)
      : null;

  useEffect(() => {
    onRows(
      crcl === null
        ? []
        : [{
            tool: "Creatinine clearance",
            metric: "cockcroft_gault_crcl",
            value: crcl,
            unit: "mL/min",
            formula: "(140 − age) × weight / (72 × SCr) × correction",
            note: `Adult Cockcroft–Gault estimate; correction factor ${factor}. Not eGFR. Weight selection is user-supplied.`,
          }],
    );
  }, [crcl, factor, onRows]);

  return (
    <Card data-testid="pkpd-crcl-calculator">
      <CardHeader>
        <CardTitle className="text-base">Creatinine clearance</CardTitle>
        <CardDescription>
          Adult Cockcroft–Gault estimate. Enter serum creatinine in mg/dL and the body weight selected for the calculation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberInput id="pkpd-crcl-age" label="Age" unit="years (adult)" value={ageText} onChange={setAgeText} min="18" />
          <NumberInput id="pkpd-crcl-weight" label="Calculation weight" unit="kg" value={weightText} onChange={setWeightText} min="0.000001" />
          <NumberInput id="pkpd-crcl-scr" label="Serum creatinine" unit="mg/dL" value={scrText} onChange={setScrText} min="0.000001" />
          <label className="flex min-w-0 flex-col gap-1 text-xs">
            Cockcroft–Gault correction
            <select
              aria-label="Cockcroft–Gault correction"
              value={correction}
              onChange={(event) => setCorrection(event.target.value === "female" ? "female" : "standard")}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-2 text-sm"
            >
              <option value="standard">Standard (× 1.00)</option>
              <option value="female">Female factor (× 0.85)</option>
            </select>
          </label>
        </div>
        {crcl !== null ? (
          <Metric
            label="Estimated creatinine clearance"
            value={crcl}
            unit="mL/min"
            formula="CrCl = (140 − age) × weight / (72 × SCr) × correction"
            status="Estimate only; not eGFR or a drug-specific dosing instruction."
          />
        ) : (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">
            Enter an integer age from 18–120 years, positive weight and positive serum creatinine in mg/dL.
          </p>
        )}
        <p className="text-[11px] text-[var(--color-muted-foreground)]">
          The equation does not select ideal/adjusted body weight and does not account for non-steady-state serum creatinine. Confirm the appropriate weight convention and clinical interpretation separately.
        </p>
      </CardContent>
    </Card>
  );
}

function BodySurfaceAreaCalculator({
  onRows,
}: {
  readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void;
}) {
  const [weightText, setWeightText] = useState("");
  const [heightText, setHeightText] = useState("");
  const weight = readNumber(weightText);
  const height = readNumber(heightText);
  const bsa =
    weight !== null && height !== null
      ? Math.sqrt((weight * height) / 3600)
      : null;

  useEffect(() => {
    onRows(
      bsa === null
        ? []
        : [{
            tool: "Body surface area",
            metric: "mosteller_bsa",
            value: bsa,
            unit: "m²",
            formula: "sqrt(height_cm × weight_kg / 3600)",
          }],
    );
  }, [bsa, onRows]);

  return (
    <Card data-testid="pkpd-bsa-calculator">
      <CardHeader>
        <CardTitle className="text-base">Body surface area</CardTitle>
        <CardDescription>Mosteller formula using user-supplied height and weight.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberInput id="pkpd-bsa-weight" label="Weight" unit="kg" value={weightText} onChange={setWeightText} min="0.000001" />
          <NumberInput id="pkpd-bsa-height" label="Height" unit="cm" value={heightText} onChange={setHeightText} min="0.000001" />
        </div>
        {bsa === null ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">Enter positive finite weight and height values.</p>
        ) : (
          <Metric label="Body surface area" value={bsa} unit="m²" formula="BSA = sqrt(height(cm) × weight(kg) / 3600)" />
        )}
      </CardContent>
    </Card>
  );
}

function LoadingMaintenanceCalculator({
  onRows,
}: {
  readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void;
}) {
  const [targetConcentrationText, setTargetConcentrationText] = useState("");
  const [vdText, setVdText] = useState("");
  const [clearanceText, setClearanceText] = useState("");
  const [targetCssText, setTargetCssText] = useState("");
  const [intervalText, setIntervalText] = useState("");
  const [bioavailabilityText, setBioavailabilityText] = useState("1");
  const targetConcentration = readNumber(targetConcentrationText);
  const vd = readNumber(vdText);
  const clearance = readNumber(clearanceText);
  const targetCss = readNumber(targetCssText);
  const interval = readNumber(intervalText);
  const bioavailability = readNumber(bioavailabilityText);
  const loadingDose =
    targetConcentration !== null && vd !== null
      ? targetConcentration * vd
      : null;
  const maintenanceDose =
    clearance !== null &&
    targetCss !== null &&
    interval !== null &&
    bioavailability !== null &&
    bioavailability <= 1
      ? (clearance * targetCss * interval) / bioavailability
      : null;

  useEffect(() => {
    const rows: PKPDQuickCalculatorRow[] = [];
    if (loadingDose !== null) {
      rows.push({
        tool: "Loading and maintenance dose",
        metric: "loading_dose_iv_assumption",
        value: loadingDose,
        unit: "mg",
        formula: "LD = target_concentration × Vd (IV assumption, F = 1)",
        note: "Loading-dose result assumes intravenous administration and immediate target distribution.",
      });
    }
    if (maintenanceDose !== null) {
      rows.push({
        tool: "Loading and maintenance dose",
        metric: "maintenance_dose_per_interval",
        value: maintenanceDose,
        unit: "mg per interval",
        formula: "MD = CL × target_Css × tau / F",
        note: "Linear one-compartment maintenance-dose arithmetic; F applies to the maintenance dose.",
      });
    }
    onRows(rows);
  }, [loadingDose, maintenanceDose, onRows]);

  const invalidF =
    bioavailabilityText.trim() !== "" &&
    (bioavailability === null || bioavailability > 1);

  return (
    <Card data-testid="pkpd-loading-maintenance-calculator">
      <CardHeader>
        <CardTitle className="text-base">Loading &amp; maintenance dose</CardTitle>
        <CardDescription>
          Transparent one-compartment arithmetic. The loading-dose output assumes IV administration (F = 1); F is applied to the maintenance dose.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <NumberInput id="pkpd-dose-target-conc" label="Target concentration" unit="mg/L" value={targetConcentrationText} onChange={setTargetConcentrationText} min="0.000001" />
          <NumberInput id="pkpd-dose-vd" label="Volume of distribution" unit="L" value={vdText} onChange={setVdText} min="0.000001" />
          <NumberInput id="pkpd-dose-clearance" label="Clearance CL" unit="L/h" value={clearanceText} onChange={setClearanceText} min="0.000001" />
          <NumberInput id="pkpd-dose-target-css" label="Target Css" unit="mg/L" value={targetCssText} onChange={setTargetCssText} min="0.000001" />
          <NumberInput id="pkpd-dose-interval" label="Dosing interval tau" unit="h" value={intervalText} onChange={setIntervalText} min="0.000001" />
          <NumberInput id="pkpd-dose-bioavailability" label="Bioavailability F" unit="0–1" value={bioavailabilityText} onChange={setBioavailabilityText} min="0.000001" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Metric label="Loading dose (IV, F = 1)" value={loadingDose} unit="mg" formula="LD = target concentration × Vd" />
          <Metric label="Maintenance dose per interval" value={maintenanceDose} unit="mg" formula="MD = CL × target Css × tau / F" />
        </div>
        {invalidF ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">Bioavailability F must be greater than zero and no greater than one.</p>
        ) : null}
        <p className="text-[11px] text-[var(--color-muted-foreground)]">
          Assumes linear, one-compartment pharmacokinetics and consistent concentration/volume/time units. This calculator does not account for salt form, infusion duration, distribution phase, drug-specific limits or a patient's clinical context.
        </p>
      </CardContent>
    </Card>
  );
}

function HalfLifeConverter({
  onRows,
}: {
  readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void;
}) {
  const [halfLifeText, setHalfLifeText] = useState("");
  const [keText, setKeText] = useState("");
  const halfLife = readNumber(halfLifeText);
  const ke = readNumber(keText);
  const keFromHalfLife = halfLife === null ? null : Math.LN2 / halfLife;
  const halfLifeFromKe = ke === null ? null : Math.LN2 / ke;

  useEffect(() => {
    const rows: PKPDQuickCalculatorRow[] = [];
    if (keFromHalfLife !== null) {
      rows.push({
        tool: "Half-life and elimination-rate converter",
        metric: "elimination_rate_from_half_life",
        value: keFromHalfLife,
        unit: "h⁻¹",
        formula: "ke = ln(2) / t½",
      });
    }
    if (halfLifeFromKe !== null) {
      rows.push({
        tool: "Half-life and elimination-rate converter",
        metric: "half_life_from_elimination_rate",
        value: halfLifeFromKe,
        unit: "h",
        formula: "t½ = ln(2) / ke",
      });
    }
    onRows(rows);
  }, [keFromHalfLife, halfLifeFromKe, onRows]);

  return (
    <Card data-testid="pkpd-half-life-converter">
      <CardHeader>
        <CardTitle className="text-base">Half-life ↔ elimination rate</CardTitle>
        <CardDescription>Two-way first-order elimination conversion; either input can be used independently.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberInput id="pkpd-half-life" label="Half-life t½" unit="h" value={halfLifeText} onChange={setHalfLifeText} min="0.000001" />
          <NumberInput id="pkpd-ke" label="Elimination rate ke" unit="h⁻¹" value={keText} onChange={setKeText} min="0.000001" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Metric label="ke from half-life" value={keFromHalfLife} unit="h⁻¹" formula="ke = ln(2) / t½" />
          <Metric label="Half-life from ke" value={halfLifeFromKe} unit="h" formula="t½ = ln(2) / ke" />
        </div>
      </CardContent>
    </Card>
  );
}

function RenalDoseCalculator({ onRows }: { readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void }) {
  const [normalDose, setNormalDose] = useState("500");
  const [currentCrcl, setCurrentCrcl] = useState("40");
  const [normalCrcl, setNormalCrcl] = useState("100");
  const dose = readNumber(normalDose);
  const current = readNumber(currentCrcl, true);
  const normal = readNumber(normalCrcl);
  const valid = dose !== null && current !== null && normal !== null;
  const floor = normal === null ? null : normal * 0.25;
  const effectiveCrcl = valid && floor !== null ? Math.max(current, floor) : null;
  const adjusted = valid && effectiveCrcl !== null ? dose * effectiveCrcl / normal : null;
  const floored = valid && floor !== null && current < floor;
  const aboveNormal = valid && current > normal;

  useEffect(() => {
    onRows(adjusted === null ? [] : [{
      tool: "Renal dose adjustment",
      metric: "adjusted_dose",
      value: adjusted,
      unit: "mg",
      formula: "normal_dose × max(current_CrCl, 0.25 × normal_CrCl) / normal_CrCl",
      note: floored ? "The 25% CrCl floor was applied." : aboveNormal ? "CrCl above the reference value was scaled upward." : "Linear CrCl scaling.",
    }]);
  }, [adjusted, floored, aboveNormal, onRows]);

  return (
    <Card data-testid="pkpd-renal-dose-calculator">
      <CardHeader>
        <CardTitle className="text-base">Renal dose adjustment</CardTitle>
        <CardDescription>
          Linear CrCl scaling with a configurable normal reference and a 25% floor. This is a generic mathematical model, not a drug-specific dosing recommendation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberInput id="pkpd-renal-normal-dose" label="Normal dose" unit="mg" value={normalDose} onChange={setNormalDose} min="0.000001" />
          <NumberInput id="pkpd-renal-current-crcl" label="Current CrCl" unit="mL/min" value={currentCrcl} onChange={setCurrentCrcl} min="0" />
          <NumberInput id="pkpd-renal-normal-crcl" label="Reference CrCl" unit="mL/min" value={normalCrcl} onChange={setNormalCrcl} min="0.000001" />
        </div>
        {adjusted === null ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">Enter a positive dose, CrCl ≥ 0 and a positive reference CrCl.</p>
        ) : (
          <Metric label="Renal-adjusted dose" value={adjusted} unit="mg" formula="dose = normal dose × max(CrCl, 25% × normal CrCl) / normal CrCl" status={floored ? "25% minimum CrCl floor applied." : aboveNormal ? "Clearance is above the reference value; dose is scaled upward." : "Linear scaling applied."} />
        )}
      </CardContent>
    </Card>
  );
}

function InfusionCalculator({ onRows }: { readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void }) {
  const [clText, setClText] = useState("3.2");
  const [cssText, setCssText] = useState("5");
  const [rateText, setRateText] = useState("16");
  const [keText, setKeText] = useState("0.07");
  const [evDoseText, setEvDoseText] = useState("500");
  const [evAucText, setEvAucText] = useState("40");
  const [ivDoseText, setIvDoseText] = useState("100");
  const [ivAucText, setIvAucText] = useState("20");
  const cl = readNumber(clText);
  const css = readNumber(cssText);
  const rate = readNumber(rateText);
  const ke = readNumber(keText);
  const evDose = readNumber(evDoseText);
  const evAuc = readNumber(evAucText);
  const ivDose = readNumber(ivDoseText);
  const ivAuc = readNumber(ivAucText);
  const targetRate = cl !== null && css !== null ? cl * css : null;
  const achievedCss = cl !== null && rate !== null ? rate / cl : null;
  const volume = cl !== null && ke !== null ? cl / ke : null;
  const bioavailability =
    evDose !== null && evAuc !== null && ivDose !== null && ivAuc !== null && ivAuc > 0
      ? (evAuc * ivDose) / (ivAuc * evDose)
      : null;
  const bioavailabilityPct = bioavailability === null ? null : bioavailability * 100;
  const bioavailabilityNote =
    bioavailabilityPct !== null && bioavailabilityPct > 100
      ? "F exceeds 100%; review dose/AUC units, sampling, and study comparability."
      : undefined;

  useEffect(() => {
    const rows: PKPDQuickCalculatorRow[] = [];
    if (targetRate !== null) rows.push({ tool: "IV infusion & distribution", metric: "infusion_rate_for_target_Css", value: targetRate, unit: "mg/h", formula: "R = CL × Css" });
    if (achievedCss !== null) rows.push({ tool: "IV infusion & distribution", metric: "Css_at_rate", value: achievedCss, unit: "mg/L", formula: "Css = R / CL" });
    if (volume !== null) rows.push({ tool: "IV infusion & distribution", metric: "volume_of_distribution", value: volume, unit: "L", formula: "Vd = CL / ke" });
    if (bioavailabilityPct !== null) rows.push({ tool: "IV infusion & distribution", metric: "absolute_bioavailability", value: bioavailabilityPct, unit: "%", formula: "F = (AUC_EV × Dose_IV) / (AUC_IV × Dose_EV)", note: bioavailabilityNote });
    onRows(rows);
  }, [targetRate, achievedCss, volume, bioavailabilityPct, bioavailabilityNote, onRows]);

  return (
    <Card data-testid="pkpd-infusion-calculator">
      <CardHeader>
        <CardTitle className="text-base">IV infusion &amp; distribution</CardTitle>
        <CardDescription>
          Calculate infusion rate for a target steady-state concentration, concentration at a rate, Vd from CL/ke, and optional absolute bioavailability. Use consistent dose and AUC units.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberInput id="pkpd-infusion-cl" label="Clearance CL" unit="L/h" value={clText} onChange={setClText} min="0.000001" />
          <NumberInput id="pkpd-infusion-css" label="Target Css" unit="mg/L" value={cssText} onChange={setCssText} min="0.000001" />
          <NumberInput id="pkpd-infusion-rate" label="Infusion rate" unit="mg/h" value={rateText} onChange={setRateText} min="0.000001" />
          <NumberInput id="pkpd-infusion-ke" label="Elimination rate ke" unit="1/h" value={keText} onChange={setKeText} min="0.000001" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberInput id="pkpd-infusion-ev-dose" label="Extravascular dose" unit="mg" value={evDoseText} onChange={setEvDoseText} min="0.000001" optional />
          <NumberInput id="pkpd-infusion-ev-auc" label="Extravascular AUC" unit="mg·h/L" value={evAucText} onChange={setEvAucText} min="0.000001" optional />
          <NumberInput id="pkpd-infusion-iv-dose" label="IV dose" unit="mg" value={ivDoseText} onChange={setIvDoseText} min="0.000001" optional />
          <NumberInput id="pkpd-infusion-iv-auc" label="IV AUC" unit="mg·h/L" value={ivAucText} onChange={setIvAucText} min="0.000001" optional />
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Rate for target Css" value={targetRate} unit="mg/h" formula="R = CL × Css" />
          <Metric label="Css at infusion rate" value={achievedCss} unit="mg/L" formula="Css = R / CL" />
          <Metric label="Volume of distribution" value={volume} unit="L" formula="Vd = CL / ke" />
          <Metric label="Absolute bioavailability" value={bioavailabilityPct} unit="%" formula="F = (AUC_EV × Dose_IV) / (AUC_IV × Dose_EV)" status={bioavailabilityNote} />
        </div>
        {targetRate === null || achievedCss === null || volume === null ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">CL, Css, infusion rate and ke must all be positive finite values.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function TdmCalculator({ onRows }: { readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void }) {
  const [doseText, setDoseText] = useState("1000");
  const [measuredText, setMeasuredText] = useState("15");
  const [targetText, setTargetText] = useState("10");
  const [minimumText, setMinimumText] = useState("");
  const dose = readNumber(doseText);
  const measured = readNumber(measuredText);
  const target = readNumber(targetText);
  const minimum = minimumText.trim() === "" ? null : readNumber(minimumText);
  const ratio = measured !== null && target !== null ? target / measured : null;
  const ratioError = ratio !== null && (ratio < 0.2 || ratio > 5);
  const rawDose = dose !== null && ratio !== null && !ratioError ? dose * ratio : null;
  const minimumError = minimumText.trim() !== "" && minimum === null;
  const adjusted =
    rawDose === null || minimumError
      ? null
      : minimum === null
        ? rawDose
        : Math.max(rawDose, minimum);
  const floored = adjusted !== null && rawDose !== null && adjusted > rawDose;

  useEffect(() => {
    onRows(adjusted === null ? [] : [{
      tool: "TDM trough adjustment",
      metric: "adjusted_dose",
      value: adjusted,
      unit: "mg",
      formula: "current_dose × target_trough / measured_trough",
      note: floored ? "Minimum-dose floor applied." : "Linear kinetics assumption; factor-5 ratio band passed.",
    }]);
  }, [adjusted, floored, onRows]);

  return (
    <Card data-testid="pkpd-tdm-calculator">
      <CardHeader>
        <CardTitle className="text-base">TDM trough adjustment</CardTitle>
        <CardDescription>
          Proportional dose adjustment from a measured steady-state trough. A factor-5 guard prevents large linear extrapolations.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberInput id="pkpd-tdm-dose" label="Current dose" unit="mg" value={doseText} onChange={setDoseText} min="0.000001" />
          <NumberInput id="pkpd-tdm-measured" label="Measured trough" unit="mg/L" value={measuredText} onChange={setMeasuredText} min="0.000001" />
          <NumberInput id="pkpd-tdm-target" label="Target trough" unit="mg/L" value={targetText} onChange={setTargetText} min="0.000001" />
          <NumberInput id="pkpd-tdm-minimum" label="Minimum dose" unit="mg" value={minimumText} onChange={setMinimumText} min="0.000001" optional />
        </div>
        {adjusted !== null ? (
          <Metric label="Adjusted dose" value={adjusted} unit="mg" formula="dose × target trough / measured trough" status={floored ? "Minimum-dose floor applied." : ratio !== null && ratio < 1 ? "Dose decreased." : ratio !== null && ratio > 1 ? "Dose increased." : "Dose unchanged."} />
        ) : null}
        {ratioError ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">Target/measured ratio is outside 0.2–5. Linear extrapolation is refused; check units, steady-state sampling and data entry.</p>
        ) : dose === null || measured === null || target === null || minimumError ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">Enter positive current dose, measured trough and target trough. Minimum dose is optional but must be positive when supplied.</p>
        ) : null}
        <p className="text-[11px] text-[var(--color-muted-foreground)]">Assumption: concentration is proportional to dose under linear pharmacokinetics. Confirm sampling time, steady state, adherence and drug-specific guidance separately.</p>
      </CardContent>
    </Card>
  );
}

function UnitConverterCard({ onRows }: { readonly onRows: (rows: PKPDQuickCalculatorRow[]) => void }) {
  const [dimension, setDimension] = useState<UnitDimension>("mass");
  const [valueText, setValueText] = useState("500");
  const [fromUnit, setFromUnit] = useState("mg");
  const [toUnit, setToUnit] = useState("g");
  const units = unitsForDimension(dimension);
  const parsed = readNumber(valueText, true);
  const result = parsed === null ? null : convertUnits(parsed, fromUnit, toUnit);
  const factor =
    (UNIT_SCALES[dimension][fromUnit] ?? Number.NaN) /
    (UNIT_SCALES[dimension][toUnit] ?? Number.NaN);

  const changeDimension = (next: UnitDimension) => {
    const nextUnits = unitsForDimension(next);
    setDimension(next);
    setFromUnit(nextUnits[0] ?? "");
    setToUnit(nextUnits[1] ?? nextUnits[0] ?? "");
  };

  useEffect(() => {
    onRows(result === null ? [] : [{
      tool: "Unit converter",
      metric: `${fromUnit}_to_${toUnit}`,
      value: result,
      unit: toUnit,
      formula: `${valueText} ${fromUnit} × ${factor}`,
      note: `Dimension: ${dimension}.`,
    }]);
  }, [result, fromUnit, toUnit, valueText, factor, dimension, onRows]);

  return (
    <Card data-testid="pkpd-unit-converter">
      <CardHeader>
        <CardTitle className="text-base">Dimension-aware unit converter</CardTitle>
        <CardDescription>
          Convert mass, volume, amount, concentration and time. Cross-dimension conversions are rejected; no molecular-weight conversion is inferred.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex min-w-0 flex-col gap-1 text-xs">
            Dimension
            <select aria-label="PK/PD unit dimension" value={dimension} onChange={(event) => changeDimension(event.target.value as UnitDimension)} className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm">
              <option value="mass">Mass</option>
              <option value="volume">Volume</option>
              <option value="amount">Amount</option>
              <option value="concentration">Concentration</option>
              <option value="time">Time</option>
            </select>
          </label>
          <NumberInput id="pkpd-unit-value" label="Value" unit={fromUnit} value={valueText} onChange={setValueText} min="0" />
          <label className="flex min-w-0 flex-col gap-1 text-xs">
            From
            <select aria-label="PK/PD unit source" value={fromUnit} onChange={(event) => setFromUnit(event.target.value)} className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm font-mono">
              {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-xs">
            To
            <select aria-label="PK/PD unit target" value={toUnit} onChange={(event) => setToUnit(event.target.value)} className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm font-mono">
              {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
            </select>
          </label>
        </div>
        {result === null ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">Enter a finite value greater than or equal to zero.</p>
        ) : (
          <Metric label="Converted value" value={result} unit={toUnit} formula={`dimension-safe factor × ${display(factor, 9)}`} />
        )}
      </CardContent>
    </Card>
  );
}

export function PKPDQuickCalculators({ onResultsChange }: Props) {
  const [crclRows, setCrclRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [bsaRows, setBsaRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [loadingMaintenanceRows, setLoadingMaintenanceRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [halfLifeRows, setHalfLifeRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [renalRows, setRenalRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [infusionRows, setInfusionRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [tdmRows, setTdmRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const [unitRows, setUnitRows] = useState<PKPDQuickCalculatorRow[]>([]);
  const rows = useMemo(
    () => [...crclRows, ...bsaRows, ...loadingMaintenanceRows, ...halfLifeRows, ...renalRows, ...infusionRows, ...tdmRows, ...unitRows],
    [crclRows, bsaRows, loadingMaintenanceRows, halfLifeRows, renalRows, infusionRows, tdmRows, unitRows],
  );

  useEffect(() => {
    onResultsChange?.(rows);
  }, [onResultsChange, rows]);

  return (
    <section className="mt-5 space-y-3" aria-label="PK/PD quick calculators">
      <div>
        <h3 className="text-sm font-semibold">Pharmacotherapy quick calculators</h3>
        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
          Restored from the legacy Playground and Web Console. These are transparent arithmetic tools, separate from the selected pharmacometric model and not patient-specific prescribing advice.
        </p>
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <CreatinineClearanceCalculator onRows={setCrclRows} />
        <BodySurfaceAreaCalculator onRows={setBsaRows} />
        <LoadingMaintenanceCalculator onRows={setLoadingMaintenanceRows} />
        <HalfLifeConverter onRows={setHalfLifeRows} />
        <RenalDoseCalculator onRows={setRenalRows} />
        <InfusionCalculator onRows={setInfusionRows} />
        <TdmCalculator onRows={setTdmRows} />
        <UnitConverterCard onRows={setUnitRows} />
      </div>
    </section>
  );
}
