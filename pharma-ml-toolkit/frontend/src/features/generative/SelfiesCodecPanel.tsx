import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { saveArtifact } from "@/services/artifacts/download";
import {
  generativeApi,
  type SelfiesRoundtripResult,
} from "@/services/generative/client";

const SAMPLE_SMILES = [
  "CCO",
  "CCN",
  "CC(=O)Oc1ccccc1C(=O)O",
  "c1ccccc1",
  "C1CC",
].join("\n");

function splitSmiles(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

function numberText(value: number): string {
  return Number.isFinite(value) ? Number(value.toPrecision(5)).toString() : "—";
}

/**
 * Standalone SMILES → SELFIES → SMILES codec audit.
 *
 * Encoding, decoding and canonical comparison run in the production
 * Python engine. The panel preserves every row and saves the registered
 * CSV through the desktop artifact broker.
 */
export function SelfiesCodecPanel() {
  const [smilesText, setSmilesText] = useState(SAMPLE_SMILES);
  const [result, setResult] = useState<SelfiesRoundtripResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const smiles = useMemo(() => splitSmiles(smilesText), [smilesText]);
  const inputError =
    smiles.length === 0
      ? "Enter at least one SMILES string."
      : smiles.length > 50
        ? "The SELFIES round-trip audit accepts at most 50 SMILES."
        : smiles.some((value) => value.length > 4096)
          ? "Each SMILES entry is limited to 4096 characters."
          : null;

  async function runAudit() {
    if (inputError !== null) {
      setError(inputError);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      setResult(await generativeApi.selfiesRoundtrip({ smiles }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function downloadCsv() {
    if (result === null) return;
    setSaveBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveArtifact({
        artifact_id: result.artifact.artifact_id,
        filename: result.artifact.filename,
        sha256: result.artifact.sha256,
      });
      setNotice(
        saved.saved
          ? `Saved ${saved.filename}${saved.path ? ` to ${saved.path}` : ""}. Digest verification: ${saved.digest_verified === true ? "passed" : "not available"}.`
          : "The CSV save dialog was cancelled; no file was written.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaveBusy(false);
    }
  }

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-base">SELFIES codec and canonical round-trip audit</CardTitle>
        <CardDescription>
          Encode a bounded SMILES batch to SELFIES, decode it back, and compare
          RDKit canonical SMILES. Invalid inputs and row-level failures remain
          visible; they are not silently dropped.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
          SMILES (one per line; maximum 50)
          <textarea
            aria-label="SELFIES audit SMILES"
            value={smilesText}
            onChange={(event) => {
              setSmilesText(event.target.value);
              setResult(null);
              setError(null);
              setNotice(null);
            }}
            spellCheck={false}
            className="mt-1 min-h-28 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void runAudit()} disabled={busy || inputError !== null}>
            {busy ? "Auditing…" : "Run codec and audit"}
          </Button>
          {result !== null ? (
            <Button variant="outline" onClick={() => void downloadCsv()} disabled={saveBusy}>
              {saveBusy ? "Preparing verified CSV…" : "Download CSV"}
            </Button>
          ) : null}
          <span className="text-xs text-[var(--color-muted-foreground)]">
            {smiles.length}/50 rows · RDKit-backed
          </span>
        </div>

        {inputError !== null ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">{inputError}</p>
        ) : null}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-3 py-2 text-sm">
            {error}
          </div>
        ) : null}
        {notice !== null ? (
          <div role="status" className="rounded-md border border-[var(--color-border)] px-3 py-2 text-sm">
            {notice}
          </div>
        ) : null}

        {result !== null ? (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Canonical match</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {result.nCanonicalMatch}/{result.nInput}
                </div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Round-trip fidelity</div>
                <div className="mt-1 text-lg font-semibold tabular-nums">
                  {(result.fidelity * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Parse / encode / decode</div>
                <div className="mt-1 text-sm font-semibold tabular-nums">
                  {result.nParsed} / {result.nEncoded} / {result.nDecoded}
                </div>
              </div>
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-muted-foreground)]">Alphabet / mean / max length</div>
                <div className="mt-1 text-sm font-semibold tabular-nums">
                  {result.alphabetSize} / {numberText(result.meanSelfiesLen)} / {result.maxSelfiesLen}
                </div>
              </div>
            </div>

            <p className="text-xs text-[var(--color-muted-foreground)]">
              Funnel: {result.nInput} input → {result.nParsed} RDKit-parsed → {result.nEncoded} encoded → {result.nDecoded} decoded → {result.nCanonicalMatch} canonical-equal. RDKit {result.rdkitVersion}.
            </p>

            <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
              <table className="min-w-full text-xs">
                <thead className="bg-[var(--color-muted)]/40">
                  <tr>
                    <th className="px-3 py-2 text-left">Input SMILES</th>
                    <th className="px-3 py-2 text-left">SELFIES</th>
                    <th className="px-3 py-2 text-left">Decoded SMILES</th>
                    <th className="px-3 py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.index} className="border-t border-[var(--color-border)] align-top">
                      <td className="max-w-56 break-all px-3 py-2 font-mono">{row.smiles}</td>
                      <td className="max-w-56 break-all px-3 py-2 font-mono">{row.selfies ?? "—"}</td>
                      <td className="max-w-56 break-all px-3 py-2 font-mono">{row.decoded ?? "—"}</td>
                      <td className="max-w-64 px-3 py-2">
                        {row.ok ? "Canonical match" : (row.error ?? "Round-trip mismatch")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {result.mismatchExamples.length > 0 ? (
              <p className="text-xs text-[var(--color-status-warning)]">
                Canonical mismatch examples: {result.mismatchExamples.map(([original, decoded]) => `${original} → ${decoded}`).join(" · ")}
              </p>
            ) : null}
            {result.encodeErrors.length > 0 ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                Encoder rejections: {result.encodeErrors.length}; all affected input rows remain in the table and CSV.
              </p>
            ) : null}
            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {result.scientific_note}
            </p>
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              Artifact: {result.artifact.filename} · SHA-256 {result.artifact.sha256.slice(0, 16)}…
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
