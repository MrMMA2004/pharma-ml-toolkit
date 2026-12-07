/**
 * The Bacteriology & AMR workspace page — part24 (the tenth workspace).
 *
 * The sequential workflow (part24 Stage 10):
 *   Overview → Organisms → Isolates → Antibiotics → AST → Resistance →
 *   Genomics → Epidemiology → ML → Reports → Workspace Audit
 *
 * The part25 Phase-16 lane adds the Workspace Audit stage (the live
 * items-93–102 board) and the data-driven taxonomy import card in the
 * Organisms stage (NCBI taxdump / BacDive JSON, offline, BPPL-free).
 *
 * Everything renders from the REAL backend lanes (the `amrApi` service
 * over `/api/v1/amr/*`); the honest states rule: loading skeletons,
 * verbatim error surfaces, empty-state guidance — never fabricated
 * values. The research boundary banner rides the page top (part24
 * §2.4: research/laboratory analysis, NOT clinical diagnosis or
 * dosing). The ML lane is the part24 Batch 5 training lane (the
 * leakage-controlled genotype→phenotype predictor over clearly-labelled
 * SYNTHETIC cohorts); Reports is the manifest + sha256 export.
 */

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  Atom,
  BarChart3,
  Beaker,
  Biohazard,
  Boxes,
  ClipboardCheck,
  Database,
  FileDown,
  FlaskConical,
  History,
  LineChart,
  Microscope,
  Search,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { amrApi } from "@/services/amr/client";
import { artifactsApi } from "@/services/artifacts/client";
import type { ArtifactView } from "@/services/artifacts/client";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type {
  AmrFigureFamily,
  AmrStatusView,
  AntimicrobialView,
  AntibiogramRowView,
  BreakpointProvidersView,
  GenomeUploadView,
  SurveillanceImportView,
  TaxonomyImportsHistoryView,
  TaxonomyImportView,
  IsolateView,
  InterpretationView,
  OrganismView,
  ResistanceCallView,
  WorkspaceAuditView,
} from "@/services/amr/client";

/**
 * part27 Phase 5 (r444) — the shared-workflow-shell migration: the
 * ten stage lanes (Overview + the part24 Stage-10 sequence, the
 * Workspace Audit board included) ride the generic WorkflowShell.
 * The stage ids/labels/descriptions mirror the
 * workflows/definitions.ts registry verbatim (the parity pin in
 * definitions.test.ts fails the suite if either side drifts); every
 * domain lane, input, API call and result type stays in this page
 * exactly as part24/part25 built it — the shell owns only the chrome.
 */
const BACT_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "organisms",
    label: "Organisms",
    description:
      "Manage the reference organism vocabulary the surveillance hangs on.",
  },
  {
    id: "isolates",
    label: "Isolates",
    description:
      "Register the isolates — the laboratory's own entities with their provenance.",
  },
  {
    id: "antibiotics",
    label: "Antibiotics",
    description: "Manage the antibiotic vocabulary and its classes.",
  },
  {
    id: "ast",
    label: "AST & Breakpoints",
    description:
      "Enter the susceptibility measurements and interpret them through the versioned EUCAST / CLSI / FDA rulesets — raw AST/MIC becomes S/I/R calls.",
  },
  {
    id: "resistance",
    label: "Resistance",
    description:
      "Classify the resistance phenotypes — MDR/XDR/PDR by the standard definitions.",
  },
  {
    id: "genomics",
    label: "Genomics",
    description:
      "The genomics lane — resistance determinants over the isolate set.",
  },
  {
    id: "epidemiology",
    label: "Epidemiology",
    description:
      "The surveillance view — the resistance epidemiology over the isolate set.",
  },
  {
    id: "ml",
    label: "AMR ML",
    description:
      "The leakage-controlled genotype→phenotype training lane over clearly-labelled SYNTHETIC cohorts — no clinical claim.",
  },
  {
    id: "reports",
    label: "Reports",
    description:
      "Assemble the audit-ready outputs — the workflow's own report artifacts.",
  },
  {
    id: "audit",
    label: "Workspace Audit",
    description:
      "The live workspace audit — the executable findings board over this workspace's own lanes (items 93–102).",
  },
];

type BacteriologyStageId = "overview" | (typeof BACT_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5, r443,
 *  extended to this workspace at r444): { stageId, nonce } or null —
 *  the App forwards the routing pair for the shell-migrated workflows
 *  and the page consumes it once. */
export interface BacteriologyStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface BacteriologyPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: BacteriologyStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

const CATEGORY_STYLES: Record<string, string> = {
  S: "border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--color-foreground)]",
  I: "border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--color-foreground)] font-semibold",
  R: "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] font-semibold",
  NO_BREAKPOINT: "border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)]",
  NOT_APPLICABLE: "border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)]",
  NOT_TESTED: "border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)]",
  INSUFFICIENT_DATA: "border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)]",
};

const STATUS_STYLES: Record<string, string> = {
  yes: "font-semibold",
  no: "text-[var(--color-muted-foreground)]",
  indeterminate: "italic",
  insufficient_coverage: "italic",
  not_applicable: "text-[var(--color-muted-foreground)]",
};

export function BacteriologyPage({
  stageRequest = null,
  onStageRequestConsumed,
}: BacteriologyPageProps) {
  const [stage, setStage] = useState<BacteriologyStageId>("overview");

  // part27 Phase 5 (r444) — the global subsection search's exact-section
  // routing: consume the pending request once (the nonce lets repeated
  // requests to the same stage re-fire), and only honor stage ids the
  // shipped registry actually contains — an unknown id degrades to the
  // Overview, never a silent wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && BACT_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as BacteriologyStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  return (
    <WorkflowShell
      workflowId="bacteriology-amr"
      title="Bacteriology & AMR"
      purpose="Organisms → Isolates → Antibiotics → AST/MIC → versioned breakpoint interpretation (EUCAST / CLSI / FDA) → resistance phenotypes with MDR/XDR/PDR coverage → genomics adapters → antibiograms with Wilson 95% CIs → manifest exports."
      boundaryNotice="Research & laboratory data analysis only. Bacteriology & AMR is not a clinical diagnosis, treatment-selection or dosing system, and does not replace an accredited laboratory or an infectious-diseases specialist. Breakpoint tables ship as clearly-labelled synthetic demo rows until licensed verified data is imported."
      stages={BACT_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as BacteriologyStageId)}
      overviewExtra={<OverviewStage onGo={setStage} />}
    >
      {stage === "organisms" && <OrganismsStage />}
      {stage === "isolates" && <IsolatesStage />}
      {stage === "antibiotics" && <AntibioticsStage />}
      {stage === "ast" && <AstStage />}
      {stage === "resistance" && <ResistanceStage />}
      {stage === "genomics" && <GenomicsStage />}
      {stage === "epidemiology" && <EpidemiologyStage />}
      {stage === "ml" && <MlStage />}
      {stage === "reports" && <ReportsStage />}
      {stage === "audit" && <WorkspaceAuditStage />}
    </WorkflowShell>
  );
}

// ---------------------------------------------------------------------------
// Shared subcomponents
// ---------------------------------------------------------------------------

function ErrorSurface({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-6">
        <div className="flex items-center gap-2 text-[var(--color-foreground)]">
          <AlertTriangle aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
          <p className="text-sm">{error}</p>
        </div>
        {retry && (
          <Button onClick={retry} variant="outline" className="self-start">
            Retry
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function LoadingCard({ label }: { label: string }) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center gap-3 text-[var(--color-muted-foreground)]">
          <span
            aria-hidden
            className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]"
          />
          <span className="text-sm">{label}</span>
        </div>
      </CardContent>
    </Card>
  );
}

/** An accessible data table (caption + scope'd headers). */
function DataTable({
  caption,
  headers,
  rows,
  empty,
}: {
  caption: string;
  headers: string[];
  rows: React.ReactNode[][];
  empty: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-[var(--color-border)] px-4 py-6 text-center text-sm text-[var(--color-muted-foreground)]">
        {empty}
      </p>
    );
  }
  return (
    <div className="max-h-96 overflow-y-auto rounded-lg border border-[var(--color-border)]">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-[var(--color-card)]">
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col" className="border-b border-[var(--color-border)] px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-[var(--color-border)] last:border-0">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The overview's own domain content (r444: the shell's overviewExtra slot) —
// the live module-status board + the three guidance cards, exactly as
// part24 built them. The shell renders the registry cards above this.
// ---------------------------------------------------------------------------

function OverviewStage({ onGo }: { onGo: (s: BacteriologyStageId) => void }) {
  const [status, setStatus] = useState<AmrStatusView | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    amrApi
      .status()
      .then(setStatus)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(load, [load]);

  if (error) return <ErrorSurface error={error} retry={load} />;
  if (!status) return <LoadingCard label="Loading the module status board…" />;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <FlaskConical aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
          <CardTitle className="text-base">
            The AMR engine {status.engine_version}
          </CardTitle>
          <CardDescription>
            Ten workflow modules over one Python backend — the honest
            state of each lane, straight from the module board.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            caption="The AMR module status board"
            headers={["Module", "State", "Scope"]}
            rows={Object.entries(status.modules).map(([name, m]) => [
              name.replace(/_/g, " "),
              m.state,
              m.scope,
            ])}
            empty="No modules reported."
          />
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <Microscope aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
            <CardTitle className="text-base">Start with the catalogs</CardTitle>
            <CardDescription>
              Browse the provenance-carrying organism taxonomy (WHO BPPL
 tiers as public-health labels) and the antibiotic catalog with AWaRe
 classes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => onGo("organisms")}>
              <Search aria-hidden className="mr-1.5 h-4 w-4" />
              Browse organisms
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Beaker aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
            <CardTitle className="text-base">Load the demo cohort</CardTitle>
            <CardDescription>
              The clearly-labelled SYNTHETIC demo cohort (12 isolates +
              a 16-observation AST panel) makes every downstream stage
              explorable offline.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => onGo("isolates")}>
              <Database aria-hidden className="mr-1.5 h-4 w-4" />
              Go to isolates
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Biohazard aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
            <CardTitle className="text-base">Interpret with versioned standards</CardTitle>
            <CardDescription>
              EUCAST I means Susceptible, increased exposure — never
              mapped to CLSI Intermediate. Missing rows are honest
              NO_BREAKPOINT; nothing falls back across standards.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => onGo("ast")}>
              <Atom aria-hidden className="mr-1.5 h-4 w-4" />
              Open AST interpretation
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 2 — Organisms
// ---------------------------------------------------------------------------

function OrganismsStage() {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<OrganismView[] | null>(null);
  const [error, setError] = useState("");
  // the r426 detail drill-down (the DETAIL lane's consumer)
  const [detailTaxId, setDetailTaxId] = useState("");
  const [detail, setDetail] = useState<OrganismView | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState("");

  const load = useCallback(
    (q: string) => {
      setError("");
      amrApi
        .organisms(q)
        .then(setRows)
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    },
    [],
  );

  useEffect(() => {
    load("");
  }, [load]);

  const fetchDetail = () => {
    const taxId = Number(detailTaxId.trim());
    if (!Number.isInteger(taxId) || taxId <= 0) {
      setDetailError("name a numeric NCBI TaxID first (the rows above carry them)");
      return;
    }
    setDetailBusy(true);
    setDetailError("");
    setDetail(null);
    amrApi
      .organismDetail(taxId)
      .then(setDetail)
      .catch((e: unknown) =>
        setDetailError(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setDetailBusy(false));
  };

  return (
    <Card>
      <CardHeader>
        <Microscope aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Organism &amp; taxonomy catalog</CardTitle>
        <CardDescription>
          Searchable seed catalog (part24 §2.2 families) — every row
          carries NCBI TaxID, lineage, gram/morphology metadata and
          provenance. The WHO BPPL tier is a public-health priority
          label, never an isolate susceptibility result.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            load(query);
          }}
        >
          <label className="sr-only" htmlFor="organism-search">
            Search organisms
          </label>
          <input
            id="organism-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. aureus, Enterobacterales, gonorrhoeae"
            className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
          />
          <Button type="submit" size="sm">
            Search
          </Button>
        </form>
        {error ? (
          <ErrorSurface error={error} retry={() => load(query)} />
        ) : rows === null ? (
          <LoadingCard label="Loading the organism catalog…" />
        ) : (
          <DataTable
            caption={`Organism catalog — ${rows.length} result(s)`}
            headers={["Scientific name", "TaxID", "Gram", "Oxygen", "Group", "BPPL tier"]}
            rows={rows.map((o) => [
              <span key="n">
                <span className="font-medium italic">{o.scientific_name}</span>
                {o.synonyms.length > 0 && (
                  <span className="block text-xs text-[var(--color-muted-foreground)]">
                    {o.synonyms.join(", ")}
                  </span>
                )}
              </span>,
              String(o.tax_id),
              o.gram_stain,
              o.oxygen_requirement,
              o.organism_group || "—",
              o.bppl_tier === "not_listed" ? (
                <span className="text-[var(--color-muted-foreground)]">—</span>
              ) : (
                <span>
                  {o.bppl_tier}
                  <span className="block text-xs text-[var(--color-muted-foreground)]">
                    {o.bppl_context}
                  </span>
                </span>
              ),
            ])}
            empty="No organisms matched — try a shorter query."
          />
        )}
        <p className="text-xs text-[var(--color-muted-foreground)]">
          Seed summary catalog — every row is provenance-tagged; the
          data-driven import lane below re-verifies against NCBI
          Taxonomy / BacDive extracts. Not an exhaustive taxonomy.
        </p>
        {/* the r426 detail drill-down — the single-organism detail lane */}
        <div className="rounded-lg border border-[var(--color-border)] p-4">
          <p className="text-sm font-medium text-[var(--color-foreground)]">
            Read one organism&rsquo;s record (the detail lane)
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            GET /api/v1/amr/organisms/&#123;tax_id&#125; — the authoritative
            single-organism read: the full lineage (family / genus /
            species), the morphology and oxygen metadata, the synonyms,
            the WHO BPPL tier with its context, and the provenance block
            (provider, license, attribution, checksum).
          </p>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              fetchDetail();
            }}
          >
            <label className="sr-only" htmlFor="organism-detail-taxid">
              The NCBI TaxID to read
            </label>
            <input
              id="organism-detail-taxid"
              value={detailTaxId}
              onChange={(e) => setDetailTaxId(e.target.value)}
              placeholder="e.g. 1280 (Staphylococcus aureus)"
              className="min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
            />
            <Button type="submit" size="sm" disabled={detailBusy}>
              {detailBusy ? "Reading…" : "Read the detail lane"}
            </Button>
          </form>
          {detailError && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs text-[var(--color-foreground)]"
            >
              {detailError}
            </p>
          )}
          {detail && (
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="col-span-2 rounded-lg border border-[var(--color-border)] p-2 sm:col-span-3">
                <dt className="text-[var(--color-muted-foreground)]">scientific name</dt>
                <dd className="font-medium italic">{detail.scientific_name}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">tax_id</dt>
                <dd className="font-mono">{detail.tax_id}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">family / genus / species</dt>
                <dd className="font-mono">
                  {detail.family} / {detail.genus} / {detail.species}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">gram · oxygen · morphology</dt>
                <dd className="font-mono">
                  {detail.gram_stain} · {detail.oxygen_requirement} ·{" "}
                  {detail.morphology}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">WHO BPPL tier</dt>
                <dd>
                  {detail.bppl_tier}
                  {detail.bppl_context ? (
                    <span className="block text-[11px] text-[var(--color-muted-foreground)]">
                      {detail.bppl_context}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">synonyms</dt>
                <dd>{detail.synonyms.length > 0 ? detail.synonyms.join(", ") : "—"}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">taxonomy source</dt>
                <dd className="font-mono">{detail.taxonomy_source}</dd>
              </div>
              <div className="col-span-2 rounded-lg border border-[var(--color-border)] p-2 sm:col-span-3">
                <dt className="text-[var(--color-muted-foreground)]">provenance</dt>
                <dd className="text-[11px]">
                  {detail.provenance.provider} {detail.provenance.version}{" "}
                  ({detail.provenance.license}) — {detail.provenance.attribution}{" "}
                  {detail.provenance.synthetic_demo
                    ? "· synthetic demo row"
                    : "· licensed import"}
                </dd>
              </div>
            </dl>
          )}
        </div>
        <TaxonomyImportCard />
        <TaxonomyImportsHistoryCard />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 3 — Isolates
// ---------------------------------------------------------------------------

function IsolatesStage() {
  const [rows, setRows] = useState<IsolateView[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    setError("");
    amrApi
      .isolates()
      .then(setRows)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(load, [load]);

  const loadDemo = () => {
    setNotice("");
    amrApi
      .loadDemoCohort()
      .then((r) => {
        setNotice(
          `Loaded the SYNTHETIC demo cohort: ${r.loaded} isolates + ${r.ast_panel_loaded} AST observations (clearly labelled, deterministic — no real patient data).`,
        );
        load();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <Card>
      <CardHeader>
        <Database aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Isolate registry</CardTitle>
        <CardDescription>
          Stable IDs, specimen metadata, de-identified subject labels.
          Duplicate natural keys (organism + specimen + subject + date)
          are flagged — never silently merged.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" onClick={loadDemo}>
            Load the synthetic demo cohort
          </Button>
          <Button size="sm" variant="ghost" onClick={load}>
            Refresh
          </Button>
          {notice && (
            <p className="text-sm text-[var(--color-muted-foreground)]">{notice}</p>
          )}
        </div>
        {error ? (
          <ErrorSurface error={error} retry={load} />
        ) : rows === null ? (
          <LoadingCard label="Loading the isolate registry…" />
        ) : (
          <DataTable
            caption={`Isolate registry — ${rows.length} isolate(s)`}
            headers={["Isolate ID", "TaxID", "Specimen", "Subject", "Collected"]}
            rows={rows.map((i) => [
              i.isolate_id,
              String(i.tax_id),
              `${i.specimen.kind}${i.specimen.source_site ? ` (${i.specimen.source_site})` : ""}`,
              i.subject_label || "—",
              i.specimen.collected_at ?? "—",
            ])}
            empty="No isolates registered yet — load the demo cohort or register isolates through the API."
          />
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 4 — Antibiotics
// ---------------------------------------------------------------------------

function AntibioticsStage() {
  const [rows, setRows] = useState<AntimicrobialView[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    amrApi
      .antibiotics("")
      .then(setRows)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(load, [load]);

  if (error) return <ErrorSurface error={error} retry={load} />;
  if (rows === null) return <LoadingCard label="Loading the antibiotic catalog…" />;

  return (
    <Card>
      <CardHeader>
        <Beaker aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Antibiotic reference catalog</CardTitle>
        <CardDescription>
          Generic name, class, mechanism and the WHO AWaRe
          classification (Access / Watch / Reserve) with its
          verification note.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <DataTable
          caption={`Antibiotic catalog — ${rows.length} agent(s)`}
          headers={["Agent", "Class", "Mechanism", "AWaRe", "Rule categories"]}
          rows={rows.map((a) => [
            <span key="n">
              <span className="font-medium">{a.generic_name}</span>
              {a.aliases.length > 0 && (
                <span className="block text-xs text-[var(--color-muted-foreground)]">
                  {a.aliases.join(", ")}
                </span>
              )}
            </span>,
            a.drug_class,
            a.mechanism,
            a.aware_group === "NotClassified" ? "—" : a.aware_group,
            a.rule_categories.join(", ") || "—",
          ])}
          empty="The catalog is empty."
        />
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {rows.length > 0 ? (rows[0]?.aware_provenance ?? "") : ""}
        </p>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 5 — AST & breakpoints
// ---------------------------------------------------------------------------

function AstStage() {
  const [rows, setRows] = useState<IsolateView[] | null>(null);
  const [interps, setInterps] = useState<InterpretationView[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError("");
    amrApi
      .isolates()
      .then(setRows)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(load, [load]);

  const runDemoPanel = () => {
    setBusy(true);
    setError("");
    amrApi
      .loadDemoCohort()
      .then(() => amrApi.isolates())
      .then((isos) => {
        setRows(isos);
        return amrApi.interpret({
          observations: isos.slice(0, 4).map((iso, idx) => ({
            isolate_id: iso.isolate_id,
            antimicrobial:
              idx % 2 === 0 ? "ciprofloxacin" : "ceftriaxone",
            method: "broth_microdilution",
            value: idx % 2 === 0 ? 0.06 : 64,
            unit: "mg/L",
            operator: idx % 2 === 0 ? "" : ">",
          })),
          provider: "EUCAST",
        });
      })
      .then(setInterps)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <Atom aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
          <CardTitle className="text-base">AST / MIC interpretation</CardTitle>
          <CardDescription>
            Raw observations (MIC with censoring operators, zones in mm)
            interpreted against ONE versioned provider table — EUCAST,
            CLSI or FDA-recognized. EUCAST I = Susceptible, increased
            exposure. Missing rows stay NO_BREAKPOINT; no cross-standard
            fallback, ever. Every interpretation carries its audit trail.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-3">
            <Button size="sm" onClick={runDemoPanel} disabled={busy}>
              {busy ? "Interpreting…" : "Run the demo panel (EUCAST 16.1)"}
            </Button>
          </div>
          {error && <ErrorSurface error={error} retry={load} />}
          <DataTable
            caption="Interpreted observations"
            headers={["Isolate", "Agent", "Reported", "Category", "Standard", "Row", "Explanation"]}
            rows={interps.map((it) => [
              it.observation.isolate_id,
              it.observation.antimicrobial,
              `${it.observation.operator}${it.observation.value} ${it.observation.unit}`,
              <span
                key="c"
                className={`inline-block rounded border px-2 py-0.5 text-xs ${CATEGORY_STYLES[it.category] ?? ""}`}
              >
                {it.category}
                <span className="sr-only">
                  {" "}
                  — {it.category_label}
                </span>
              </span>,
              `${it.category_system} ${it.table_version}`,
              it.breakpoint_row_id || "—",
              <span key="e" className="text-xs text-[var(--color-muted-foreground)]">
                {it.explanation}
              </span>,
            ])}
            empty={
              rows !== null && rows.length === 0
                ? "No isolates yet — load the demo cohort first (Isolates stage)."
                : "Run the demo panel to interpret a batch of raw observations."
            }
          />
          <p className="text-xs text-[var(--color-muted-foreground)]">
            The shipped tables are synthetic demo structure references —
            licensed verified EUCAST/CLSI/FDA data imports through the
            owner-managed load_table lane. Values shown are demo-row
            arithmetic, not published breakpoints.
          </p>
        </CardContent>
      </Card>
      {/* the r426 connect-up — the versioned provider registry card
          (GET /api/v1/amr/breakpoints/providers' first SPA consumer) */}
      <BreakpointProvidersCard />
      {/* part26 R20 — the interpretation-derived figure families (the
          workflow-owned chart lane; the demo seed is the demo cohort's
          own AST panel — 16 interpreted cells) */}
      <AmrFiguresCard
        cardTitle="AST figures — S/I/R heatmap, MIC distribution, antibiogram, prevalence"
        cardDescription={
          "Four figure families over this session's AST interpretations, each rendered by the REAL engine and registered as a digest-verified artifact with the stats companion riding the metadata. An empty session answers with the honest 422 — no fallback figure ever."
        }
        families={[
          "ast-heatmap",
          "mic-distribution",
          "antibiogram-stacked",
          "resistance-prevalence",
        ]}
        seed={{
          label: "Load the demo AST panel (16 interpreted cells)",
          run: () => amrApi.loadDemoCohort(),
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 6 — Resistance
// ---------------------------------------------------------------------------

function ResistanceStage() {
  const [calls, setCalls] = useState<ResistanceCallView[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    setError("");
    amrApi
      .loadDemoCohort()
      .then(() => amrApi.isolates())
      .then((isos) => amrApi.classify(isos[2]?.isolate_id ?? "ISO-000003"))
      .then(setCalls)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <CardHeader>
        <Biohazard aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Resistance phenotypes &amp; MDR/XDR/PDR</CardTitle>
        <CardDescription>
          Organism-gated rules (MRSA, VRE, ESBL, AmpC, CRE, CRAB, CRPA,
          fluoroquinolone resistance) with evidence provenance —
          genotype evidence stays separate from phenotype AST. MDR/XDR/
          PDR follow the Magiorakos category-coverage framework; PDR is
          forbidden on incomplete coverage (honest
          INSUFFICIENT_COVERAGE instead).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Button size="sm" onClick={run} disabled={busy} className="self-start">
          {busy ? "Classifying…" : "Classify the demo E. coli isolate (ISO-000003)"}
        </Button>
        {error && <ErrorSurface error={error} retry={run} />}
        <DataTable
          caption="Resistance phenotype calls"
          headers={["Phenotype", "Status", "Coverage", "Evidence"]}
          rows={(calls ?? []).map((c) => [
            c.phenotype,
            <span key="s" className={STATUS_STYLES[c.status] ?? ""}>
              {c.status}
            </span>,
            c.categories_total > 0
              ? `${c.categories_tested}/${c.categories_total} categories`
              : "—",
            <ul key="e" className="list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
              {c.evidence.map((e, i) => (
                <li key={i}>{e.statement}</li>
              ))}
              {c.evidence.length === 0 && <li>{c.explanation}</li>}
            </ul>,
          ])}
          empty="Run the classifier to see the honest calls with their evidence."
        />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 7 — Genomics
// ---------------------------------------------------------------------------

const DEMO_AMRFINDER = `## AMRFinderPlus version 4.0.3, database 2024-01-31.1
Protein identifier\tContig id\tStart\tStop\tStrand\tGene symbol\tSequence name\tElement type\tElement symbol\tClass\tSubclass\tMethod\tTarget length\tReference length\tCoverage\tIdentity
WP_1\tc1\t100\t200\t+\tTEM-1\tTEM-1\tAMR\tblaTEM-1\tBETA-LACTAM\tBETA-LACTAM\tEXACTX\t296\t296\t100.0\t100.0`;

function GenomicsStage() {
  const [text, setText] = useState(DEMO_AMRFINDER);
  const [format, setFormat] = useState("amrfinder_tsv");
  const [result, setResult] = useState<{
    gene_calls: { gene_symbol: string; class_of_resistance: string }[];
    not_assessed_reason: string;
    tool: string;
    discordance: { antimicrobial: string; phenotype: string; genotype: string; discordance: string }[];
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    setError("");
    amrApi
      .loadDemoCohort()
      .then(() =>
        amrApi.genomicsImport({ format, text, isolate_id: "ISO-000002" }),
      )
      .then(setResult)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="grid gap-4">
    <Card>
      <CardHeader>
        <Boxes aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">AMR genomics import</CardTitle>
        <CardDescription>
          Paste an AMRFinderPlus result table (TSV) or ResFinder result
          JSON. Tool + database versions are captured as provenance.
          Genotype calls are separate evidence — never shown as
          laboratory AST; discordance is reported with both sides and
          stays OPEN for expert review.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm" htmlFor="genomics-format">
            Format
          </label>
          <select
            id="genomics-format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
          >
            <option value="amrfinder_tsv">AMRFinderPlus TSV</option>
            <option value="resfinder_json">ResFinder JSON</option>
          </select>
        </div>
        <label className="sr-only" htmlFor="genomics-text">
          Tool output
        </label>
        <textarea
          id="genomics-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          spellCheck={false}
          className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 font-mono text-xs text-[var(--color-foreground)]"
        />
        <Button size="sm" onClick={run} disabled={busy} className="self-start">
          {busy ? "Importing…" : "Import against ISO-000002 (demo cohort)"}
        </Button>
        {error && <ErrorSurface error={error} retry={run} />}
        {result && (
          <div className="grid gap-3">
            {result.not_assessed_reason && (
              <p className="rounded-lg border border-dashed border-[var(--color-border)] px-3 py-2 text-sm italic text-[var(--color-muted-foreground)]">
                NOT ASSESSED — {result.not_assessed_reason}
              </p>
            )}
            <DataTable
              caption="Imported gene calls"
              headers={["Gene", "Class"]}
              rows={result.gene_calls.map((g) => [g.gene_symbol, g.class_of_resistance || "—"])}
              empty="No gene calls parsed."
            />
            <DataTable
              caption="Genotype–phenotype discordance (open, never auto-resolved)"
              headers={["Antimicrobial", "Phenotype", "Genotype", "Discordance"]}
              rows={result.discordance.map((d) => [d.antimicrobial, d.phenotype, d.genotype, d.discordance])}
              empty="No discordance in the current evidence set."
            />
          </div>
        )}
      </CardContent>
    </Card>
    <GenomeUploadLane />
    {/* part26 R20 — the genome-qc figure family over the validated
        uploads (every retained record drawn; duplicates flagged,
        never merged) */}
    <AmrFiguresCard
      cardTitle="Genome assembly QC figure"
      cardDescription={
        "The genome-qc family over this session's validated assembly uploads — length, N50, GC and ambiguous bases per retained record. No uploads yet answers with the honest 422; the demo seed below registers the demo cohort and uploads one small synthetic assembly through the REAL validation lane."
      }
      families={["genome-qc"]}
      seed={{
        label: "Upload the demo synthetic assembly (first demo isolate)",
        run: async () => {
          await amrApi.loadDemoCohort();
          const isolates = await amrApi.isolates();
          const first = isolates[0];
          if (!first) {
            throw new Error("the demo cohort registered no isolates");
          }
          const file = new File(
            [">contig1 synthetic demo assembly\n" + "ACGT".repeat(250) + "\n"],
            "assembly.fna",
            { type: "text/plain" },
          );
          await amrApi.uploadGenome(first.isolate_id, file);
        },
      }}
    />
    {/* part26 R22 — the gene-phenotype-concordance figure family (the
        genomics x AST joint lane; the visual companion of the
        discordance report above.  The seed imports the demo AMRFinder
        panel against the FIRST demo isolate — ISO-000001's demo cells
        are ciprofloxacin S + ceftriaxone S, so the beta-lactam
        blaTEM-1 call lands the hand-checkable gene-present/susceptible
        discordance) */}
    <AmrFiguresCard
      cardTitle="Gene–phenotype concordance figure"
      cardDescription={
        "The gene-phenotype-concordance family joins this session's imported gene-call sets (their resistance classes) to the called AST interpretations through the import lane's coarse class matching — concordant and discordant pairs per isolate, the session concordance with its Wilson 95% CI, and every single-sided isolate stated, never dropped. Available only when at least one isolate carries BOTH an imported gene-call set and a called interpretation; anything else answers with the honest 422 — no fabricated panel."
      }
      families={["gene-phenotype-concordance"]}
      seed={{
        label: "Import the demo AMRFinder panel (first demo isolate)",
        run: async () => {
          await amrApi.loadDemoCohort();
          const isolates = await amrApi.isolates();
          const first = isolates[0];
          if (!first) {
            throw new Error("the demo cohort registered no isolates");
          }
          await amrApi.genomicsImport({
            format: "amrfinder_tsv",
            text: DEMO_AMRFINDER,
            isolate_id: first.isolate_id,
          });
        },
      }}
    />
    </div>
  );
}

// ---------------------------------------------------------------------------
// The part26 Phase-12 real file-upload lane (R12)
// ---------------------------------------------------------------------------

/** The validated assembly extensions the file picker accepts (the
 *  backend validates content AND extension — the picker's list is
 *  the same vocabulary). */
const GENOME_UPLOAD_ACCEPT = ".fasta,.fa,.fna,.gbk,.gb,.gbff";

function GenomeUploadLane() {
  const [isolates, setIsolates] = useState<IsolateView[]>([]);
  const [isolateId, setIsolateId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<GenomeUploadView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadIsolates = useCallback(() => {
    amrApi
      .isolates()
      .then(setIsolates)
      .catch(() => setIsolates([]));
  }, []);

  useEffect(() => {
    loadIsolates();
  }, [loadIsolates]);

  const upload = () => {
    if (!isolateId || !file) return;
    setBusy(true);
    setError("");
    amrApi
      .uploadGenome(isolateId, file)
      .then(setResult)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  const loadDemo = () => {
    setBusy(true);
    amrApi
      .loadDemoCohort()
      .then(() => amrApi.isolates())
      .then((all) => {
        setIsolates(all);
        const first = all[0];
        if (first && !isolateId) setIsolateId(first.isolate_id);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <CardHeader>
        <Upload aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Genome assembly upload (FASTA / GenBank)</CardTitle>
        <CardDescription>
          Upload a real genome-assembly file for a selected isolate —
          FASTA/FA/FNA or GenBank/GBK/GBFF, validated magic, alphabet,
          length and record count; the original is hashed (sha256) and
          retained immutably beside its parsed summary with full
          provenance. FASTQ is honestly refused — no validated
          read-processing workflow ships. Research use only — never a
          clinical diagnosis surface.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {isolates.length === 0 ? (
          <div className="grid gap-2">
            <p className="text-sm text-[var(--color-muted-foreground)]">
              No isolates registered in this session yet — the upload lane
              links every file to a selected isolate.
            </p>
            <Button size="sm" onClick={loadDemo} disabled={busy} className="self-start">
              {busy ? "Loading…" : "Load the demo cohort (synthetic)"}
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="grid gap-1.5">
              <label className="text-sm" htmlFor="genome-upload-isolate">
                Isolate
              </label>
              <select
                id="genome-upload-isolate"
                value={isolateId}
                onChange={(e) => setIsolateId(e.target.value)}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
              >
                <option value="">Select an isolate…</option>
                {isolates.map((iso) => (
                  <option key={iso.isolate_id} value={iso.isolate_id}>
                    {iso.isolate_id} (tax {iso.tax_id})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm" htmlFor="genome-upload-file">
                Assembly file
              </label>
              <input
                id="genome-upload-file"
                type="file"
                accept={GENOME_UPLOAD_ACCEPT}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setResult(null);
                }}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-[var(--color-primary)] file:px-3 file:py-1.5 file:text-sm file:text-[var(--color-primary-foreground)]"
              />
            </div>
          </div>
        )}
        {isolates.length > 0 && (
          <Button
            size="sm"
            onClick={upload}
            disabled={busy || !isolateId || !file}
            className="self-start"
          >
            {busy ? "Uploading…" : "Upload genome assembly"}
          </Button>
        )}
        {error && <ErrorSurface error={error} retry={upload} />}
        {result && (
          <div className="grid gap-3">
            {result.duplicate_flagged && (
              <p
                role="status"
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-sm"
              >
                Duplicate flagged — identical to upload {result.duplicate_of}{" "}
                for the same isolate. Both records are retained, nothing
                was merged.
              </p>
            )}
            <DataTable
              caption="Upload provenance"
              headers={["Field", "Value"]}
              rows={[
                ["Upload id", result.upload_id],
                ["Isolate", `${result.isolate_id} — ${result.organism_name} (tax ${result.tax_id})`],
                ["File", `${result.filename} (${result.format})`],
                ["Size", `${result.size_bytes.toLocaleString()} bytes`],
                ["sha256", result.sha256.slice(0, 16) + "…"],
                ["Parser", result.parser_version],
                ["Uploaded at", result.uploaded_at],
                ["Original retained", result.raw_retained ? "yes (immutable)" : "no"],
              ]}
              empty=""
            />
            <DataTable
              caption="Parsed assembly summary (normalized representation)"
              headers={["Metric", "Value"]}
              rows={[
                ["Records", result.summary.records.toLocaleString()],
                ["Total length", `${result.summary.total_bp.toLocaleString()} bp`],
                ["N50", `${result.summary.n50_bp.toLocaleString()} bp`],
                ["GC (unambiguous bases)", `${result.summary.gc_percent.toFixed(2)}%`],
                ["Ambiguous fraction", `${(result.summary.ambiguous_fraction * 100).toFixed(3)}%`],
              ]}
              empty=""
            />
            {result.summary.record_details.length > 0 && (
              <DataTable
                caption={
                  result.summary.record_details_truncated
                    ? "First 50 records"
                    : "Records"
                }
                headers={["Record", "Length (bp)", "GC %", "Ambiguous", "Accession"]}
                rows={result.summary.record_details.map((r) => [
                  r.record_id,
                  r.length_bp.toLocaleString(),
                  r.gc_percent.toFixed(2),
                  r.ambiguous_bases.toLocaleString(),
                  r.accession || "—",
                ])}
                empty=""
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// The part26 R20 figure lane — the seven Bacteriology & AMR figure
// families over POST /api/v1/amr/figures/{family} (the DOCK-4
// workflow-owned chart pattern: the family renders through the REAL
// viz/amr_plots.py engine, registers as a digest-verified artifact,
// and the stats companion rides the metadata so the headline numbers
// survive the download lane)
// ---------------------------------------------------------------------------

const AMR_FIGURE_FORMATS = ["PNG", "SVG", "TIFF", "JPEG"] as const;

const AMR_FIGURE_FAMILY_LABELS: Record<AmrFigureFamily, string> = {
  "ast-heatmap": "AST S/I/R heatmap",
  "mic-distribution": "MIC distribution",
  "antibiogram-stacked": "Antibiogram (stacked)",
  "resistance-prevalence": "Resistance prevalence",
  "surveillance-trend": "Surveillance trend",
  "genome-qc": "Genome QC",
  "amr-ml-roc": "AMR ML ROC / PR",
  "gene-phenotype-concordance": "Gene–phenotype concordance",
};

/** The per-family honesty caption (rendered under the lane — what the
 *  figure draws and what it deliberately never does). */
const AMR_FIGURE_FAMILY_CAPTIONS: Record<AmrFigureFamily, string> = {
  "ast-heatmap":
    "the S/I/R matrix over every interpreted cell — NO_BREAKPOINT drawn, never imputed",
  "mic-distribution":
    "the MIC value distribution by agent (exact and censored reports kept apart; zone diameters excluded)",
  "antibiogram-stacked":
    "the stacked susceptible / increased-exposure / resistant antibiogram over the interpreted cells",
  "resistance-prevalence":
    "resistance prevalence by agent with Wilson 95% CI — proportions among tested cells only",
  "surveillance-trend":
    "the imported aggregate surveillance proportions as reported (no incidence derived)",
  "genome-qc":
    "the uploaded assemblies' QC — length, N50, GC, ambiguous bases (every retained record drawn)",
  "amr-ml-roc":
    "the ROC/PR curves from the latest training run's REAL per-row evaluation scores — never a fabricated curve from the aggregate AUROC",
  "gene-phenotype-concordance":
    "the genotype-phenotype concordance from the imported gene-call sets joined to the called interpretations (the import lane's coarse class matching — expert-review candidates, never auto-resolved; single-sided isolates stated, never dropped)",
};

/** The per-family headline from the artifact's stats companion (the
 *  meta the route attaches — the same known answers the engine tests
 *  pin, surfaced in the card so the numbers are visible without
 *  opening the figure). */
function amrFigureHeadline(
  family: AmrFigureFamily,
  meta: Readonly<Record<string, unknown>>,
): string {
  const n = (v: unknown): string => (typeof v === "number" ? String(v) : "—");
  switch (family) {
    case "ast-heatmap":
      return `${n(meta["n_cells_observed"])} cells · ${n(meta["n_s"])} S / ${n(meta["n_i"])} I / ${n(meta["n_r"])} R / ${n(meta["n_no_breakpoint"])} NO_BREAKPOINT`;
    case "mic-distribution":
      return `${n(meta["n_mic_exact"])} exact · ${n(meta["n_mic_censored"])} censored · ${n(meta["n_zone_excluded"])} zone excluded`;
    case "antibiogram-stacked":
      return `${n(meta["n_tested_total"])} tested cells · ${n(meta["n_cells_excluded"])} excluded`;
    case "resistance-prevalence":
      return `${
        Array.isArray(meta["rows"]) ? meta["rows"].length : 0
      } agent rows`;
    case "surveillance-trend":
      return `${n(meta["n_series"])} series · ${
        Array.isArray(meta["periods"])
          ? (meta["periods"] as string[]).join(" → ")
          : ""
      }`;
    case "genome-qc":
      return `${n(meta["n_uploads"])} uploads`;
    case "amr-ml-roc": {
      const splits = Array.isArray(meta["splits"])
        ? (meta["splits"] as Record<string, unknown>[])
        : [];
      return splits
        .map(
          (s) =>
            `${String(s["split"])}: n=${n(s["n"])}, AUROC=${
              typeof s["auroc"] === "number" ? s["auroc"] : "—"
            }`,
        )
        .join(" · ");
    }
    case "gene-phenotype-concordance":
      return `${n(meta["n_pairs"])} pairs · ${n(meta["n_concordant"])} concordant · ${
        typeof meta["concordance_percent"] === "number"
          ? `${(meta["concordance_percent"] as number).toFixed(1)}%`
          : "—"
      }`;
  }
}

/** One figure lane card — the families offered, an optional demo-seed
 *  button (the honest prep: every click APPENDS its records to the
 *  session — the note says so, nothing is merged or replaced), and
 *  for surveillance-trend the imported records the client passes
 *  back.  Rendering goes through the REAL engine + the shared
 *  four-format export stack; the artifact download is
 *  digest-verified. */
function AmrFiguresCard({
  cardTitle,
  cardDescription,
  families,
  seed,
  surveillanceRows,
}: {
  cardTitle: string;
  cardDescription: ReactNode;
  families: readonly AmrFigureFamily[];
  seed?: { label: string; run: () => Promise<unknown> };
  surveillanceRows?: () => Record<string, unknown>[] | null;
}) {
  const [family, setFamily] = useState<AmrFigureFamily>(() => {
    const first = families[0];
    if (first === undefined) {
      throw new Error("the figure card needs at least one family");
    }
    return first;
  });
  const [format, setFormat] =
    useState<(typeof AMR_FIGURE_FORMATS)[number]>("PNG");
  const [title, setTitle] = useState("");
  const [figure, setFigure] = useState<ArtifactView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [seedBusy, setSeedBusy] = useState(false);
  const [seeded, setSeeded] = useState(false);
  const [digest, setDigest] = useState<string | null>(null);

  const renderFigure = () => {
    const rows =
      family === "surveillance-trend"
        ? (surveillanceRows?.() ?? null)
        : undefined;
    if (family === "surveillance-trend" && (!rows || rows.length === 0)) {
      setError(
        "the surveillance-trend family needs the imported surveillance records — import a CSV in the card above first (the records are not session-stored; they are passed back to the figure lane)",
      );
      setFigure(null);
      setDigest(null);
      return;
    }
    setBusy(true);
    setError("");
    setFigure(null);
    setDigest(null);
    amrApi
      .amrFigure(family, {
        title: title.trim() === "" ? undefined : title.trim(),
        format,
        surveillanceRows: rows ?? undefined,
      })
      .then(setFigure)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setBusy(false));
  };

  const runSeed = () => {
    if (!seed) {
      return;
    }
    setSeedBusy(true);
    setError("");
    seed
      .run()
      .then(() => setSeeded(true))
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      )
      .finally(() => setSeedBusy(false));
  };

  const download = () => {
    if (!figure) {
      return;
    }
    artifactsApi
      .download(figure.artifact_id)
      .then((dl) => {
        const status =
          dl.digest_verified === true
            ? `digest verified: ${dl.actual_sha256?.slice(0, 16)}…`
            : dl.digest_verified === null
              ? "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received"
              : "DIGEST MISMATCH — the downloaded bytes differ from the route's promise";
        const url = URL.createObjectURL(dl.blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = dl.filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        setDigest(status);
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );
  };

  return (
    <Card>
      <CardHeader>
        <BarChart3 aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">{cardTitle}</CardTitle>
        <CardDescription>{cardDescription}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <label className="text-sm" htmlFor="amr-figure-family">
              Figure family
            </label>
            <select
              id="amr-figure-family"
              value={family}
              onChange={(e) => {
                setFamily(e.target.value as AmrFigureFamily);
                setFigure(null);
                setDigest(null);
              }}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
            >
              {families.map((f) => (
                <option key={f} value={f}>
                  {AMR_FIGURE_FAMILY_LABELS[f]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm" htmlFor="amr-figure-format">
              Format
            </label>
            <select
              id="amr-figure-format"
              value={format}
              onChange={(e) =>
                setFormat(e.target.value as (typeof AMR_FIGURE_FORMATS)[number])
              }
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
            >
              {AMR_FIGURE_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm" htmlFor="amr-figure-title">
              Title (optional)
            </label>
            <input
              id="amr-figure-title"
              value={title}
              maxLength={120}
              placeholder="the engine's default title"
              onChange={(e) => setTitle(e.target.value)}
              className="w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
            />
          </div>
          <Button
            size="sm"
            onClick={renderFigure}
            disabled={busy}
            className="self-end"
          >
            {busy ? "Rendering…" : "Render figure"}
          </Button>
        </div>
        {seed && (
          <div className="grid gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={runSeed}
              disabled={seedBusy || busy}
              className="self-start"
            >
              {seedBusy ? "Seeding…" : seed.label}
            </Button>
            {seeded && (
              <p
                role="status"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                Seeded into this session — render the figure. Every click of a
                demo-seed button appends its records again (the session keeps
                both; nothing is merged or replaced).
              </p>
            )}
          </div>
        )}
        {error && <ErrorSurface error={error} retry={renderFigure} />}
        {figure && (
          <div className="grid gap-2">
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {amrFigureHeadline(family, figure.meta)}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {figure.filename} · {figure.size_bytes.toLocaleString()} B ·
                sha256 {figure.sha256.slice(0, 16)}… · artifact{" "}
                {figure.artifact_id}
              </p>
              <Button size="sm" variant="outline" onClick={download}>
                <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                Download
              </Button>
              {digest && (
                <span className="text-[11px] text-[var(--color-muted-foreground)]">
                  {digest}
                </span>
              )}
            </div>
          </div>
        )}
        <p className="text-xs text-[var(--color-muted-foreground)]">
          POST /api/v1/amr/figures/{family} — the REAL viz/amr_plots.py
          engine, the shared four-format export stack; the artifact download
          is digest-verified. {AMR_FIGURE_FAMILY_CAPTIONS[family]}.
        </p>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 8 — Epidemiology
// ---------------------------------------------------------------------------

function EpidemiologyStage() {
  const [data, setData] = useState<{
    rows: AntibiogramRowView[];
    methodology: Record<string, string>;
    n_isolates_total: number;
    n_isolates_first_policy: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    setError("");
    amrApi
      .loadDemoCohort()
      .then(() => amrApi.antibiogram({ min_denominator: 1 }))
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <LineChart aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
          <CardTitle className="text-base">Antibiogram (cohort epidemiology)</CardTitle>
          <CardDescription>
            Cohort aggregate with the first-isolate policy stated, Wilson
            95% confidence intervals on the susceptible proportion and the
            small-cell rule. Proportions are among TESTED isolates only —
            not prevalence, not incidence.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Button size="sm" onClick={run} disabled={busy} className="self-start">
            {busy ? "Building…" : "Build the antibiogram (demo cohort, min denominator 1)"}
          </Button>
          {error && <ErrorSurface error={error} retry={run} />}
          {data && (
            <>
              <p className="text-sm text-[var(--color-muted-foreground)]">
                {data.n_isolates_first_policy} of {data.n_isolates_total} isolates
                included — {data.methodology.first_isolate_policy}
              </p>
              <DataTable
                caption="Antibiogram rows"
                headers={["Organism", "Agent", "n tested", "S (n)", "S %", "Wilson 95% CI"]}
                rows={data.rows.map((r) => [
                  r.organism,
                  r.antimicrobial,
                  String(r.n_tested),
                  String(r.n_susceptible),
                  r.suppressed ? (
                    <em key="s" className="text-[var(--color-muted-foreground)]">
                      suppressed (n &lt; min denominator)
                    </em>
                  ) : (
                    `${(r.proportion_susceptible * 100).toFixed(1)}%`
                  ),
                  r.suppressed ? "—" : `${(r.ci_low * 100).toFixed(1)}–${(r.ci_high * 100).toFixed(1)}%`,
                ])}
                empty="No tested organism × agent cells in the current session."
              />
            </>
          )}
        </CardContent>
      </Card>
      {/* the r426 connect-up — the GLASS/EARS-Net-shaped surveillance
          import card (POST /api/v1/amr/surveillance/import's first SPA
          consumer; the part24 honest queue item) */}
      <SurveillanceImportCard />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 9 — AMR ML (the part24 Batch 5 training lane)
// ---------------------------------------------------------------------------

function MlStage() {
  const [tasks, setTasks] = useState<
    { tax_id: number; organism: string; antimicrobial: string; feature_genes: string[] }[]
  >([]);
  const [taskIndex, setTaskIndex] = useState(0);
  const [cohort, setCohort] = useState<{
    task: string;
    n_rows: number;
    n_subjects: number;
    n_internal_subjects: number;
    n_external_subjects: number;
    n_discordant: number;
    synthetic: boolean;
    note: string;
  } | null>(null);
  const [run, setRun] = useState<{
    run_index: number;
    decision_threshold: number;
    metrics: {
      split: string;
      n_isolates: number;
      accuracy: number;
      balanced_accuracy: number;
      sensitivity: number;
      specificity: number;
      auroc: number | null;
    }[];
    leakage_report: {
      n_train_subjects: number;
      n_holdout_subjects: number;
      n_external_subjects: number;
      subject_overlap_empty: boolean;
      external_in_train: boolean;
      repeat_isolates_grouped: boolean;
      n_discordant_rows: number;
    };
    caveat: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    amrApi
      .mlTasks()
      .then(setTasks)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const task = tasks[taskIndex];

  const generate = () => {
    if (!task) return;
    setBusy("cohort");
    setError("");
    amrApi
      .generateMlCohort({
        tax_id: task.tax_id,
        antimicrobial: task.antimicrobial,
      })
      .then((c) => {
        setCohort(c);
        setRun(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(""));
  };

  const train = () => {
    if (!task) return;
    setBusy("train");
    setError("");
    amrApi
      .trainMl({ organism: task.organism, antimicrobial: task.antimicrobial })
      .then(setRun)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(""));
  };

  return (
    <>
    <Card>
      <CardHeader>
        <LineChart aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">AMR machine learning — leakage-controlled training</CardTitle>
        <CardDescription>
          The organism-gated genotype→phenotype prediction lane: the split
          is grouped by subject (repeat isolates never span sides), the
          external site-B cohort is held out of training, and the decision
          threshold is calibrated on the training split only. Cohorts are
          clearly-labelled SYNTHETIC demo data — no clinical claim.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm" htmlFor="ml-task">
            Task
          </label>
          <select
            id="ml-task"
            value={taskIndex}
            onChange={(e) => setTaskIndex(Number(e.target.value))}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
          >
            {tasks.map((t, i) => (
              <option key={`${t.tax_id}-${t.antimicrobial}`} value={i}>
                {t.organism} + {t.antimicrobial}
              </option>
            ))}
          </select>
          {task && (
            <span className="text-xs text-[var(--color-muted-foreground)]">
              features: {task.feature_genes.join(", ")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={generate} disabled={!task || busy !== ""}>
            {busy === "cohort" ? "Generating…" : "Generate the synthetic cohort"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={train}
            disabled={!task || !cohort || busy !== ""}
          >
            {busy === "train" ? "Training…" : "Train the model"}
          </Button>
        </div>
        {error && <ErrorSurface error={error} retry={generate} />}
        {cohort && (
          <div className="grid gap-2 text-sm">
            <p className="font-medium">{cohort.task} — SYNTHETIC cohort loaded</p>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">Isolates</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_rows}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">Subjects</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_subjects}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">Internal</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_internal_subjects}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">External</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_external_subjects}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">Discordant</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_discordant}</dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--color-muted-foreground)]">{cohort.note}</p>
          </div>
        )}
        {run && (
          <div className="grid gap-3 text-sm">
            <DataTable
              caption="Per-split model metrics (train / holdout / external site-B)"
              headers={["Split", "Isolates", "Accuracy", "Balanced acc.", "Sens.", "Spec.", "AUROC"]}
              rows={run.metrics.map((m) => [
                m.split,
                String(m.n_isolates),
                m.accuracy.toFixed(3),
                m.balanced_accuracy.toFixed(3),
                m.sensitivity.toFixed(3),
                m.specificity.toFixed(3),
                m.auroc === null ? "—" : m.auroc.toFixed(3),
              ])}
              empty="no metrics"
            />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Leakage report — train/holdout subject overlap:{" "}
              {run.leakage_report.subject_overlap_empty ? "none (verified)" : "LEAKED"}; external
              site in training:{" "}
              {run.leakage_report.external_in_train ? "yes (LEAK)" : "no (held out)"}; repeat
              isolates grouped:{" "}
              {run.leakage_report.repeat_isolates_grouped ? "yes (verified)" : "no"}; subjects
              train/holdout/external: {run.leakage_report.n_train_subjects}/
              {run.leakage_report.n_holdout_subjects}/
              {run.leakage_report.n_external_subjects}; decision threshold (train-calibrated):{" "}
              {run.decision_threshold.toFixed(3)}.
            </p>
            <p className="text-xs text-[var(--color-muted-foreground)]">{run.caveat}</p>
          </div>
        )}
      </CardContent>
    </Card>
    {/* part26 R20 — the amr-ml-roc figure family: the ROC/PR curves
        from the latest training run's REAL per-row evaluation scores
        (the trainer now exposes score_rows per split; the figure's
        recomputed AUROC equals the reported one — never a fabricated
        curve) */}
    <AmrFiguresCard
      cardTitle="AMR ML ROC / PR figure"
      cardDescription={
        "The amr-ml-roc family over this session's latest training run: the ROC and precision-recall curves plus the calibration context, drawn from the run's REAL per-row evaluation scores (holdout + external site-B — train rows are deliberately not an evaluation surface). No trained run yet answers with the honest 422; the demo seed below generates the synthetic cohort and trains the model."
      }
      families={["amr-ml-roc"]}
      seed={{
        label:
          "Train the demo model (Escherichia coli + ceftriaxone, synthetic)",
        run: async () => {
          await amrApi.generateMlCohort({
            tax_id: 562,
            antimicrobial: "ceftriaxone",
            n_subjects: 40,
          });
          await amrApi.trainMl({
            organism: "Escherichia coli",
            antimicrobial: "ceftriaxone",
          });
        },
      }}
    />
    </>
  );
}

// ---------------------------------------------------------------------------
// Stage 10 — Reports
// ---------------------------------------------------------------------------

function ReportsStage() {
  const [report, setReport] = useState<{
    payload: {
      report_type: string;
      generated_at: string;
      manifest: { n_isolates: number; n_interpretations: number; n_gene_call_sets: number };
      boundary: string;
    };
    sha256: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    setError("");
    amrApi
      .exportReport()
      .then(setReport)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <CardHeader>
        <FileDown aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Reports &amp; export</CardTitle>
        <CardDescription>
          The session analysis export with its manifest (row counts,
          exclusions, engine versions, config hash) and the sha256
          digest over the canonical JSON.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Button size="sm" onClick={run} disabled={busy} className="self-start">
          {busy ? "Exporting…" : "Generate the session report"}
        </Button>
        {error && <ErrorSurface error={error} retry={run} />}
        {report && (
          <div className="grid gap-2 text-sm">
            <p>
              <span className="font-medium">{report.payload.report_type}</span>{" "}
              — generated {new Date(report.payload.generated_at).toLocaleString()}
            </p>
            <dl className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">Isolates</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {report.payload.manifest.n_isolates}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">Interpretations</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {report.payload.manifest.n_interpretations}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">sha256</dt>
                <dd className="truncate font-mono text-xs" title={report.sha256}>
                  {report.sha256}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {report.payload.boundary}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 11 — Workspace Audit (part25 Phase 16, items 93–102)
// ---------------------------------------------------------------------------

const VERDICT_STYLES: Record<string, string> = {
  pass: "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)]",
  pass_with_notes:
    "border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--color-foreground)] font-semibold",
  gap: "border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)]",
};

function WorkspaceAuditStage() {
  const [report, setReport] = useState<WorkspaceAuditView | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    amrApi
      .workspaceAudit()
      .then(setReport)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Card>
      <CardHeader>
        <ClipboardCheck aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">Workspace audit — part25 Phase 16</CardTitle>
        <CardDescription>
          The executable audit of this workspace against the master
          prompt&apos;s items 93–102: one finding per item, live evidence,
          honest gaps. The audit reads the engine&apos;s own module board —
          it never re-declares it.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error ? (
          <ErrorSurface error={error} retry={load} />
        ) : report === null ? (
          <LoadingCard label="Running the workspace audit…" />
        ) : (
          <>
            <div className="flex flex-wrap gap-2 text-xs" role="status">
              <span className={`rounded-full border px-3 py-1 ${VERDICT_STYLES.pass}`}>
                pass: {report.summary.verdicts.pass}
              </span>
              <span className={`rounded-full border px-3 py-1 ${VERDICT_STYLES.pass_with_notes}`}>
                pass with notes: {report.summary.verdicts.pass_with_notes}
              </span>
              <span className={`rounded-full border px-3 py-1 ${VERDICT_STYLES.gap}`}>
                gaps: {report.summary.verdicts.gap}
              </span>
              <span className="rounded-full border border-[var(--color-border)] px-3 py-1 text-[var(--color-muted-foreground)]">
                items: {report.summary.items_total}
              </span>
            </div>
            {report.summary.honest_gaps.length > 0 && (
              <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  Honest gaps (recorded, never laundered)
                </p>
                <ul className="mt-1 list-disc pl-5 text-xs text-[var(--color-muted-foreground)]">
                  {report.summary.honest_gaps.map((gap, i) => (
                    <li key={i}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
            <DataTable
              caption="The items 93–102 audit board"
              headers={["Item", "Verdict", "Finding"]}
              rows={report.findings.map((f) => [
                <span key="i" className="font-mono text-xs">{f.item}</span>,
                <span
                  key="v"
                  className={`rounded-full border px-2 py-0.5 text-xs ${VERDICT_STYLES[f.verdict] ?? ""}`}
                >
                  {f.verdict}
                </span>,
                <span key="t" className="block">
                  <span className="font-medium">{f.title}</span>
                  {f.evidence.length > 0 && (
                    <span className="mt-1 block text-xs text-[var(--color-muted-foreground)]">
                      {f.evidence[0]}
                    </span>
                  )}
                </span>,
              ])}
              empty="No findings — the audit lane returned nothing."
            />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {report.boundary}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// The data-driven taxonomy import card (part25 Phase 16, item 95)
// ---------------------------------------------------------------------------

function TaxonomyImportCard() {
  const [source, setSource] = useState<"ncbi_taxdump" | "bacdive_json">("bacdive_json");
  const [content, setContent] = useState("");
  const [namesDmp, setNamesDmp] = useState("");
  const [nodesDmp, setNodesDmp] = useState("");
  const [result, setResult] = useState<TaxonomyImportView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    setError("");
    setBusy(true);
    const body =
      source === "ncbi_taxdump"
        ? { source, names_dmp: namesDmp, nodes_dmp: nodesDmp }
        : { source, content };
    amrApi
      .importTaxonomy(body)
      .then((r) => {
        setResult(r);
        setError("");
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex items-center gap-2">
        <Upload aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
        <h4 className="text-sm font-medium text-[var(--color-foreground)]">
          Data-driven taxonomy import (NCBI taxdump / BacDive JSON)
        </h4>
      </div>
      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
        Owner-supplied offline extracts only — the lane enforces byte/record
        caps and never fetches live. NCBI Taxonomy is public domain; BacDive
        is CC BY 4.0 (attribution required). Imported rows arrive
        WHO-BPPL-free: the priority tier never rides a taxonomy import.
        Name conflicts against the seed are reported for you to resolve —
        nothing is overwritten silently.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="taxonomy-source">
          Taxonomy source
        </label>
        <select
          id="taxonomy-source"
          value={source}
          onChange={(e) => {
            setSource(e.target.value as "ncbi_taxdump" | "bacdive_json");
            setResult(null);
          }}
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)]"
        >
          <option value="bacdive_json">BacDive-style JSON</option>
          <option value="ncbi_taxdump">NCBI taxdump (names + nodes)</option>
        </select>
        <Button type="button" size="sm" onClick={run} disabled={busy}>
          {busy ? "Importing…" : "Run import"}
        </Button>
      </div>
      {source === "bacdive_json" ? (
        <div className="mt-3">
          <label className="sr-only" htmlFor="bacdive-content">
            BacDive JSON payload
          </label>
          <textarea
            id="bacdive-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            placeholder='[{"tax_id": 1280, "scientific_name": "Staphylococcus aureus", "gram_stain": "positive", "oxygen_requirement": "facultative_anaerobe"}]'
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
          />
        </div>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div>
            <label htmlFor="names-dmp" className="text-xs text-[var(--color-muted-foreground)]">
              names.dmp
            </label>
            <textarea
              id="names-dmp"
              value={namesDmp}
              onChange={(e) => setNamesDmp(e.target.value)}
              rows={4}
              placeholder={"562\t|\tEscherichia coli\t|\t\t|\tscientific name\t|"}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
            />
          </div>
          <div>
            <label htmlFor="nodes-dmp" className="text-xs text-[var(--color-muted-foreground)]">
              nodes.dmp
            </label>
            <textarea
              id="nodes-dmp"
              value={nodesDmp}
              onChange={(e) => setNodesDmp(e.target.value)}
              rows={4}
              placeholder={"562\t|\t543\t|\tspecies\t|"}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
            />
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs text-[var(--color-foreground)]">
          {error}
        </p>
      )}
      {result && (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--color-border)] p-2">
            <dt className="text-[var(--color-muted-foreground)]">source</dt>
            <dd className="font-mono">{result.source}</dd>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-2">
            <dt className="text-[var(--color-muted-foreground)]">rows imported</dt>
            <dd className="font-semibold tabular-nums">{result.rows_imported}</dd>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-2">
            <dt className="text-[var(--color-muted-foreground)]">rejected</dt>
            <dd className="tabular-nums">{result.rows_rejected}</dd>
          </div>
          <div className="rounded-lg border border-[var(--color-border)] p-2">
            <dt className="text-[var(--color-muted-foreground)]">conflicts</dt>
            <dd className="tabular-nums">{result.conflicts.length}</dd>
          </div>
          {result.license && (
            <div className="col-span-2 rounded-lg border border-[var(--color-border)] p-2 sm:col-span-4">
              <dt className="text-[var(--color-muted-foreground)]">license</dt>
              <dd>
                {result.license.license} — {result.license.attribution}
              </dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The r426 connect-up cards — the three AMR backend-only lanes' first
// SPA consumers (the part24 honest-queue items the R424 audit
// classified: the providers registry, the surveillance import, the
// taxonomy-import history)
// ---------------------------------------------------------------------------

/** The versioned breakpoint-provider registry card —
 * `GET /api/v1/amr/breakpoints/providers`: every loaded table with
 *  its version, row counts (with the synthetic-demo share named),
 *  its effective window and its provenance block, beside the license
 *  note that keeps the demo/licensed split honest. */
function BreakpointProvidersCard() {
  const [data, setData] = useState<BreakpointProvidersView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setBusy(true);
    setError("");
    amrApi
      .breakpointProviders()
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <Card>
      <CardHeader>
        <Atom aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">
          Breakpoint provider registry (versioned)
        </CardTitle>
        <CardDescription>
          The loaded provider tables the interpretation lane matches
          against — every table&rsquo;s version, its row counts with the
          synthetic-demo share named, its effective window and its
          provenance block (provider, license, attribution, checksum).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Button size="sm" onClick={load} disabled={busy} className="self-start">
          {busy ? "Reading…" : "Read the provider registry"}
        </Button>
        {error && <ErrorSurface error={error} retry={load} />}
        {data && (
          <>
            <DataTable
              caption="Provider tables"
              headers={["Provider", "Version", "Rows (demo)", "Effective window", "License"]}
              rows={data.tables.map((t) => [
                <span key="p" className="font-medium">{t.provider}</span>,
                t.version,
                `${t.rows} (${t.synthetic_demo_rows} demo)`,
                `${t.effective_from} → ${t.effective_to ?? "open"}`,
                <span key="l" className="text-xs">
                  {t.provenance.license}
                  <span className="block text-[11px] text-[var(--color-muted-foreground)]">
                    {t.provenance.attribution}
                  </span>
                </span>,
              ])}
              empty="No provider tables loaded."
            />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {data.license_note}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** The GLASS/EARS-Net-shaped surveillance import card —
 * `POST /api/v1/amr/surveillance/import`: the documented aggregate
 *  CSV contract, the ORIGINAL aggregation level preserved, no
 *  incidence derived (the honest summary names the boundaries). */
const SURVEILLANCE_SAMPLE = `source,region,period,organism,antimicrobial,n_isolates_tested,n_nonsusceptible,proportion_nonsusceptible,denominator_note,aggregation_level
GLASS-demo,EMR-North,2023,Escherichia coli,ciprofloxacin,120,66,,laboratory sentinel only (not population-based),country-year
GLASS-demo,EMR-South,2023,Klebsiella pneumoniae,meropenem,80,8,,convenience sample (not population-based),country-year`;

function SurveillanceImportCard() {
  const [csvText, setCsvText] = useState("");
  const [result, setResult] = useState<SurveillanceImportView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = () => {
    if (!csvText.trim()) {
      setError("paste the aggregate surveillance CSV first (the documented column contract below)");
      return;
    }
    setBusy(true);
    setError("");
    amrApi
      .importSurveillance(csvText)
      .then(setResult)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <>
    <Card>
      <CardHeader>
        <LineChart aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">
          Surveillance data import (GLASS / EARS-Net shaped)
        </CardTitle>
        <CardDescription>
          The documented aggregate CSV contract — source, region,
          period, organism, antimicrobial, n_isolates_tested, then the
          optional n_nonsusceptible / proportion_nonsusceptible,
          denominator_note and aggregation_level. The ORIGINAL
          aggregation level is preserved; no incidence is derived
          (these are proportions/counts as reported, never a
          population rate).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div>
          <label htmlFor="surveillance-csv" className="sr-only">
            The aggregate surveillance CSV
          </label>
          <textarea
            id="surveillance-csv"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={6}
            placeholder={SURVEILLANCE_SAMPLE}
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)]"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={run} disabled={busy}>
            {busy ? "Importing…" : "Import the surveillance CSV"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setCsvText(SURVEILLANCE_SAMPLE)}
            disabled={busy}
          >
            Paste the documented sample
          </Button>
        </div>
        {error && <ErrorSurface error={error} retry={run} />}
        {result && (
          <>
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {result.summary.records} record(s) imported — sources{" "}
              {result.summary.sources.join(", ") || "—"} · regions{" "}
              {result.summary.regions.join(", ") || "—"} · periods{" "}
              {result.summary.periods.join(", ") || "—"} · aggregation{" "}
              {result.summary.aggregation_levels.join(", ") || "—"}
            </p>
            <DataTable
              caption="Imported surveillance records"
              headers={["Source", "Region", "Period", "Organism", "Agent", "n tested", "n NS", "Aggregation"]}
              rows={result.records.map((r) => [
                r.source,
                r.region,
                r.period,
                r.organism,
                r.antimicrobial,
                String(r.n_isolates_tested),
                r.n_nonsusceptible === null
                  ? "—"
                  : String(r.n_nonsusceptible),
                r.aggregation_level,
              ])}
              empty="No rows parsed."
            />
            <ul className="list-disc pl-5 text-xs text-[var(--color-muted-foreground)]">
              {result.summary.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
    {/* part26 R20 — the surveillance-trend figure family over the
        records THIS import answered (they are not session-stored; the
        client passes them back to the figure lane verbatim — the
        field-for-field vocabulary below is the route's own row
        contract) */}
    <AmrFiguresCard
      cardTitle="Surveillance trend figure"
      cardDescription={
        "The surveillance-trend family over the records the import above answered — the reported non-susceptible proportions by period, one series per source × region × organism × antimicrobial. The delta is in percentage points of the reported proportion; no incidence is derived. Import a CSV above first (the records are not session-stored; they are passed back to the figure lane)."
      }
      families={["surveillance-trend"]}
      surveillanceRows={() =>
        result
          ? result.records.map((r) => ({
              source: r.source,
              region: r.region,
              period: r.period,
              organism: r.organism,
              antimicrobial: r.antimicrobial,
              n_isolates_tested: r.n_isolates_tested,
              n_nonsusceptible: r.n_nonsusceptible,
              proportion_nonsusceptible: r.proportion_nonsusceptible,
              denominator_note: r.denominator_note,
              aggregation_level: r.aggregation_level,
              reported_metric: r.reported_metric,
            }))
          : null
      }
    />
    </>
  );
}

/** The taxonomy-import session history card —
 * `GET /api/v1/amr/taxonomy/imports`: every import this session
 *  (newest last) with its row counts, conflicts and license, plus the
 *  source licensing map (which sources may be imported under what
 *  terms — the offline owner-supplied-extract rule). */
function TaxonomyImportsHistoryCard() {
  const [data, setData] = useState<TaxonomyImportsHistoryView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setBusy(true);
    setError("");
    amrApi
      .taxonomyImports()
      .then(setData)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  return (
    <div className="rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <History aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
        <h4 className="text-sm font-medium text-[var(--color-foreground)]">
          Taxonomy import history (this session)
        </h4>
        <Button size="sm" variant="outline" onClick={load} disabled={busy} className="ml-auto">
          {busy ? "Reading…" : "Read the history"}
        </Button>
      </div>
      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
        GET /api/v1/amr/taxonomy/imports — every import&rsquo;s source,
        row counts, conflicts and license, plus the source licensing
        map (the offline owner-supplied-extract rule; never a live
        fetch).
      </p>
      {error && (
        <p role="alert" className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs text-[var(--color-foreground)]">
          {error}
        </p>
      )}
      {data && (
        <>
          <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
            {data.n_imports} import{data.n_imports === 1 ? "" : "s"} this
            session (newest last)
          </p>
          {data.imports.length > 0 ? (
            <DataTable
              caption="Import history"
              headers={["#", "Source", "Rows", "Rejected", "Conflicts", "License"]}
              rows={data.imports.map((imp) => [
                String(imp.import_index),
                imp.source,
                `${imp.rows_imported} (catalog ${imp.merged_catalog_size})`,
                String(imp.rows_rejected),
                String(imp.conflicts.length),
                imp.license ? imp.license.license : "—",
              ])}
              empty="No imports yet."
            />
          ) : (
            <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              No taxonomy imports yet this session — run one above and
              it lands here with its full record.
            </p>
          )}
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(data.sources).map(([key, src]) => (
              <div key={key} className="rounded-lg border border-[var(--color-border)] p-2 text-[11px]">
                <p className="font-mono font-medium text-[var(--color-foreground)]">{key}</p>
                <p className="text-[var(--color-muted-foreground)]">
                  {src.license} — {src.attribution}
                </p>
                <p className="break-all font-mono text-[var(--color-muted-foreground)]">
                  {src.source_url}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
