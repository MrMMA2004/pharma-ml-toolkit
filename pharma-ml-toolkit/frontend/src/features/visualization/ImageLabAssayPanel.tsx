import { useEffect, useState } from "react";
import { Microscope, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import type { DatasetView } from "@/services/datasets/client";
import {
  imageLabApi,
  type ImageLabAssayRequest,
  type ImageLabAssayResponse,
} from "@/services/visualization/imageLab";

const INPUT_CLASS =
  "mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";
const LABEL_CLASS =
  "block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]";

function defaultColumn(columns: readonly string[], candidates: readonly string[]): string {
  const byLowerCase = new Map(columns.map((column) => [column.toLowerCase(), column]));
  for (const candidate of candidates) {
    const found = byLowerCase.get(candidate);
    if (found) return found;
  }
  return "";
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function ImageLabAssayPanel({
  selected,
  onResult,
}: {
  readonly selected: DatasetView | null;
  readonly onResult: (result: StageResultPayload | null) => void;
}) {
  const columns = selected?.columns ?? [];
  const [plateColumn, setPlateColumn] = useState("");
  const [wellColumn, setWellColumn] = useState("");
  const [cellLineColumn, setCellLineColumn] = useState("");
  const [treatmentColumn, setTreatmentColumn] = useState("");
  const [concentrationColumn, setConcentrationColumn] = useState("");
  const [replicateColumn, setReplicateColumn] = useState("");
  const [readoutColumn, setReadoutColumn] = useState("");
  const [controlColumn, setControlColumn] = useState("");
  const [plateFormat, setPlateFormat] = useState<ImageLabAssayRequest["plate_format"]>("96");
  const [normalization, setNormalization] = useState<ImageLabAssayRequest["normalization_method"]>("percent_of_vehicle");
  const [positiveDirection, setPositiveDirection] = useState<ImageLabAssayRequest["positive_control_direction"]>("lower");
  const [sampleLabel, setSampleLabel] = useState("sample");
  const [vehicleLabel, setVehicleLabel] = useState("vehicle");
  const [positiveLabel, setPositiveLabel] = useState("positive");
  const [blankLabel, setBlankLabel] = useState("");
  const [readoutUnit, setReadoutUnit] = useState("% viability");
  const [concentrationUnit, setConcentrationUnit] = useState("uM");
  const [result, setResult] = useState<ImageLabAssayResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPlateColumn(defaultColumn(columns, ["plate_id", "plate"]));
    setWellColumn(defaultColumn(columns, ["well", "well_id"]));
    setCellLineColumn(defaultColumn(columns, ["cell_line", "cellline", "cell line"]));
    setTreatmentColumn(defaultColumn(columns, ["treatment", "compound", "drug"]));
    setConcentrationColumn(defaultColumn(columns, ["concentration", "dose", "dose_um"]));
    setReplicateColumn(defaultColumn(columns, ["replicate", "replicate_id", "rep"]));
    setReadoutColumn(defaultColumn(columns, ["readout", "response", "viability", "signal"]));
    setControlColumn(defaultColumn(columns, ["control_type", "control", "well_type"]));
    setResult(null);
    setError(null);
    onResult(null);
  // Reset only when the dataset identity changes; the parent callback may be recreated on render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.dataset_id]);

  const chooseColumn = (
    label: string,
    value: string,
    setter: (next: string) => void,
  ) => (
    <label className={LABEL_CLASS}>{label}
      <select className={INPUT_CLASS} value={value} onChange={(event) => setter(event.target.value)}>
        <option value="">Select column</option>
        {columns.map((column) => <option key={column} value={column}>{column}</option>)}
      </select>
    </label>
  );

  const run = async () => {
    if (!selected) {
      setError("Select a registered dataset first.");
      return;
    }
    const required = [plateColumn, wellColumn, cellLineColumn, treatmentColumn, concentrationColumn, replicateColumn, readoutColumn, controlColumn];
    if (required.some((column) => !column)) {
      setError("Select all eight plate identity, assay and control columns.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await imageLabApi.normalizeAssay({
        dataset_id: selected.dataset_id,
        plate_id_column: plateColumn,
        well_column: wellColumn,
        cell_line_column: cellLineColumn,
        treatment_column: treatmentColumn,
        concentration_column: concentrationColumn,
        replicate_column: replicateColumn,
        readout_column: readoutColumn,
        control_type_column: controlColumn,
        plate_format: plateFormat,
        normalization_method: normalization,
        positive_control_direction: positiveDirection,
        sample_label: sampleLabel.trim(),
        vehicle_label: vehicleLabel.trim(),
        positive_label: positiveLabel.trim(),
        blank_label: blankLabel.trim() || null,
        readout_unit: readoutUnit.trim() || "a.u.",
        concentration_unit: concentrationUnit.trim() || "uM",
      });
      setResult(response);
      const samples = response.wells.filter((row) => row["control_role"] === "sample");
      const groups = new Map<string, Record<string, unknown>[]>();
      for (const row of samples) {
        const key = `${String(row["cell_line"])} · ${String(row["treatment"])}`;
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      const traces = [...groups.entries()].map(([name, wells]) => {
        const ordered = [...wells].sort((a, b) => (numeric(a["concentration"]) ?? 0) - (numeric(b["concentration"]) ?? 0));
        return {
          type: "scatter",
          mode: "markers+lines",
          name,
          x: ordered.map((row) => numeric(row["concentration"])),
          y: ordered.map((row) => numeric(row["normalized_readout"])),
          text: ordered.map((row) => `${String(row["plate_id"])} / ${String(row["well"])} · replicate ${String(row["replicate"])}`),
        };
      });
      const qcRows = response.qc.map((row) => ({ record_type: "plate_cell_line_qc", ...row }));
      const wellRows = response.wells.map((row) => ({ record_type: "well_readout", ...row }));
      onResult({
        title: "Image Lab plate assay normalization",
        rows: [...qcRows, ...wellRows],
        figures: traces.length === 0 ? [] : [{
          id: "image-lab-cell-line-dose-response",
          label: "Normalized cell-line response by concentration",
          description: `${response.normalization_formula}. Grouping: plate × cell line.`,
          plotly: {
            data: traces,
            layout: {
              title: { text: "Normalized cell-line assay response" },
              xaxis: { title: { text: `Concentration (${response.concentration_unit})` }, type: "linear" },
              yaxis: { title: { text: `Normalized readout (${response.normalization_method})` } },
              legend: { orientation: "h" },
            },
          },
        }],
      });
    } catch (caught) {
      setResult(null);
      onResult(null);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Microscope aria-hidden className="h-4 w-4" />
          Image Lab — cell-line plate assay
        </CardTitle>
        <CardDescription>
          Explicit per-well contract for 96/384/1536-well plates. Normalization is performed independently within each plate × cell-line group. Map the assay metadata and control labels; they are never inferred from column names or readout values.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {selected === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">Choose a registered dataset to configure the plate assay.</p>
        ) : (
          <>
            <p className="text-xs text-[var(--color-muted-foreground)]">Source: <strong className="text-[var(--color-foreground)]">{selected.name}</strong> · {selected.shape[0].toLocaleString()} rows</p>
            <div className="grid gap-3 md:grid-cols-4">
              {chooseColumn("Plate identifier", plateColumn, setPlateColumn)}
              {chooseColumn("Well address", wellColumn, setWellColumn)}
              {chooseColumn("Cell line", cellLineColumn, setCellLineColumn)}
              {chooseColumn("Treatment / compound", treatmentColumn, setTreatmentColumn)}
              {chooseColumn("Concentration", concentrationColumn, setConcentrationColumn)}
              {chooseColumn("Replicate identifier", replicateColumn, setReplicateColumn)}
              {chooseColumn("Raw readout", readoutColumn, setReadoutColumn)}
              {chooseColumn("Control-role column", controlColumn, setControlColumn)}
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <label className={LABEL_CLASS}>Plate format
                <select className={INPUT_CLASS} value={plateFormat} onChange={(event) => setPlateFormat(event.target.value as ImageLabAssayRequest["plate_format"])}>
                  <option value="96">96 wells</option><option value="384">384 wells</option><option value="1536">1536 wells</option>
                </select>
              </label>
              <label className={LABEL_CLASS}>Normalization
                <select className={INPUT_CLASS} value={normalization} onChange={(event) => setNormalization(event.target.value as ImageLabAssayRequest["normalization_method"])}>
                  <option value="percent_of_vehicle">% of vehicle (blank-corrected when blank wells exist)</option>
                  <option value="z_score_vehicle">Z-score vs vehicle</option>
                </select>
              </label>
              <label className={LABEL_CLASS}>Positive-control expected direction
                <select className={INPUT_CLASS} value={positiveDirection} onChange={(event) => setPositiveDirection(event.target.value as ImageLabAssayRequest["positive_control_direction"])}>
                  <option value="lower">Lower than vehicle</option><option value="higher">Higher than vehicle</option>
                </select>
              </label>
              <label className={LABEL_CLASS}>Readout unit
                <input className={INPUT_CLASS} value={readoutUnit} onChange={(event) => setReadoutUnit(event.target.value)} />
              </label>
              <label className={LABEL_CLASS}>Concentration unit
                <input className={INPUT_CLASS} value={concentrationUnit} onChange={(event) => setConcentrationUnit(event.target.value)} />
              </label>
            </div>
            <div className="rounded-md border border-[var(--color-border)] p-3">
              <p className="mb-3 text-xs font-semibold">Exact values in the control-role column</p>
              <div className="grid gap-3 md:grid-cols-4">
                <label className={LABEL_CLASS}>Sample label<input className={INPUT_CLASS} value={sampleLabel} onChange={(event) => setSampleLabel(event.target.value)} /></label>
                <label className={LABEL_CLASS}>Vehicle label<input className={INPUT_CLASS} value={vehicleLabel} onChange={(event) => setVehicleLabel(event.target.value)} /></label>
                <label className={LABEL_CLASS}>Positive-control label<input className={INPUT_CLASS} value={positiveLabel} onChange={(event) => setPositiveLabel(event.target.value)} /></label>
                <label className={LABEL_CLASS}>Blank label (optional)<input className={INPUT_CLASS} value={blankLabel} onChange={(event) => setBlankLabel(event.target.value)} placeholder="Leave empty when absent" /></label>
              </div>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">Each plate × cell-line group requires at least three vehicle and three positive controls. Blank controls are optional; when present they must be in triplicate. Every well address must fit the declared plate format and a plate/well pair must be unique.</p>
            <Button size="sm" onClick={() => void run()} disabled={busy}>
              <RefreshCw aria-hidden className="h-3.5 w-3.5" />
              {busy ? "Normalizing plate assay…" : "Validate and normalize assay"}
            </Button>
          </>
        )}
        {error !== null ? <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">{error}</div> : null}
        {result !== null ? (
          <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3 text-xs">
            <p className="font-semibold">Assay normalized — {result.n_samples} sample wells across {result.qc.length} plate × cell-line groups</p>
            <p className="text-[var(--color-muted-foreground)]">Formula: {result.normalization_formula}</p>
            {result.qc.map((qc, index) => (
              <div key={`${String(qc["plate_id"])}-${String(qc["cell_line"])}-${index}`} className="flex flex-wrap gap-x-4 gap-y-1">
                <span>{String(qc["plate_id"])} · {String(qc["cell_line"])}</span>
                <span>vehicle n={String(qc["vehicle_n"])}</span>
                <span>positive n={String(qc["positive_n"])}</span>
                <span>{qc["positive_control_direction_pass"] === true ? "Positive-control direction passed" : "Check positive-control direction"}</span>
              </div>
            ))}
            {result.limitations.map((limitation) => <p key={limitation} className="text-[var(--color-muted-foreground)]">{limitation}</p>)}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
