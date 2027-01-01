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

import { useCallback, useEffect, useMemo, useState } from "react";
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
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import { amrApi } from "@/services/amr/client";
import { samplesApi } from "@/services/samples/client";
import type { ArtifactView } from "@/services/artifacts/client";
// part27 Phase 16 (r684) — the AMR figures' download rides the REAL
// save lane (the digest-verified, dialog-driven, read-back-verified
// broker) — the ad-hoc anchor-click lane is retired
import { saveArtifact } from "@/services/artifacts/download";
import { fmt, fmt2, fmtN, useTranslation } from "@/services/i18n";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import type {
  StageFigureItem,
  StageResultPayload,
} from "@/components/workflow/StageVisualizationDownload";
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
  const [stageResults, setStageResults] = useState<
    Partial<Record<BacteriologyStageId, StageResultPayload | null>>
  >({});
  const reportStageResult = useCallback(
    (id: BacteriologyStageId, payload: StageResultPayload | null) => {
      setStageResults((prev) => {
        if ((prev[id] ?? null) === payload) return prev;
        return { ...prev, [id]: payload };
      });
    },
    [],
  );
  const reporters = useMemo(() => {
    const make =
      (id: BacteriologyStageId) => (payload: StageResultPayload | null) =>
        reportStageResult(id, payload);
    return {
      organisms: make("organisms"),
      isolates: make("isolates"),
      antibiotics: make("antibiotics"),
      ast: make("ast"),
      resistance: make("resistance"),
      genomics: make("genomics"),
      epidemiology: make("epidemiology"),
      ml: make("ml"),
      reports: make("reports"),
      audit: make("audit"),
    };
  }, [reportStageResult]);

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
      stageResult={stageResults[stage] ?? undefined}
    >
      {stage === "organisms" && <OrganismsStage onResult={reporters.organisms} />}
      {stage === "isolates" && <IsolatesStage onResult={reporters.isolates} />}
      {stage === "antibiotics" && <AntibioticsStage onResult={reporters.antibiotics} />}
      {stage === "ast" && <AstStage onResult={reporters.ast} />}
      {stage === "resistance" && <ResistanceStage onResult={reporters.resistance} />}
      {stage === "genomics" && <GenomicsStage onResult={reporters.genomics} />}
      {stage === "epidemiology" && <EpidemiologyStage onResult={reporters.epidemiology} />}
      {stage === "ml" && <MlStage onResult={reporters.ml} />}
      {stage === "reports" && <ReportsStage onResult={reporters.reports} />}
      {stage === "audit" && <WorkspaceAuditStage onResult={reporters.audit} />}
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
    <div
      className="max-h-96 max-w-full overflow-x-auto overflow-y-auto rounded-lg border border-[var(--color-border)]"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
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
  // part27 Phase 6 (r589 — the thirty-rounds firing continuing) the
  // module status board's chrome (the loading label, the board
  // caption, the three column headers, the empty state) rides the
  // live locale through the ``amrIsolates`` branch while every VALUE
  // stays machine — the module ids/states/scopes render verbatim
  // from the status board's own payload
  // part29 Phase F — the three guidance cards now ride the live locale
  // through the ``bactGettingStarted`` branch (the neighboring lane the
  // r589 comment had recorded as untranslated — closed this round)
  const { t } = useTranslation();
  const isolatesStrings = t.amrIsolates;
  const cards = t.bactGettingStarted;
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
  if (!status) return <LoadingCard label={isolatesStrings.moduleBoardLoadingLabel} />;

  return (
    <div className="grid gap-4 [&>*]:min-w-0">
      <DemoDataSection workflow="bacteriology-amr" />
      <Card className="min-w-0">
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
            caption={isolatesStrings.moduleBoardCaption}
            headers={[
              isolatesStrings.moduleHeader,
              isolatesStrings.stateHeader,
              isolatesStrings.scopeHeader,
            ]}
            rows={Object.entries(status.modules).map(([name, m]) => [
              name.replace(/_/g, " "),
              m.state,
              m.scope,
            ])}
            empty={isolatesStrings.moduleBoardEmpty}
          />
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
        <Card className="min-w-0">
          <CardHeader>
            <Microscope aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
            <CardTitle className="text-base">{cards.catalogsTitle}</CardTitle>
            <CardDescription>{cards.catalogsDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => onGo("organisms")}>
              <Search aria-hidden className="mr-1.5 h-4 w-4" />
              {cards.catalogsAction}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Beaker aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
            <CardTitle className="text-base">{cards.demoTitle}</CardTitle>
            <CardDescription>{cards.demoDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => onGo("isolates")}>
              <Database aria-hidden className="mr-1.5 h-4 w-4" />
              {cards.demoAction}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Biohazard aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
            <CardTitle className="text-base">{cards.standardsTitle}</CardTitle>
            <CardDescription>{cards.standardsDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" onClick={() => onGo("ast")}>
              <Atom aria-hidden className="mr-1.5 h-4 w-4" />
              {cards.standardsAction}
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

function OrganismsStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r558 — the thirty-rounds firing continuing) the
  // Organisms stage lane's chrome rides the live locale through the
  // ``amrOrganisms`` branch (the taxonomy import/history cards below
  // keep their part25 chrome — a neighboring lane) while every VALUE
  // stays machine: the organism/species vocabulary, the tax_id tokens,
  // the gram/oxygen/group/BPPL metadata, and the backend's own route
  // paths
  const { t } = useTranslation();
  const organismsStrings = t.amrOrganisms;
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

  useEffect(() => {
    if (onResult === undefined) return;
    if (rows === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "Organism catalog",
      rows: rows.map((o) => ({
        scientific_name: o.scientific_name,
        tax_id: o.tax_id,
        gram_stain: o.gram_stain,
        oxygen_requirement: o.oxygen_requirement,
        organism_group: o.organism_group,
        bppl_tier: o.bppl_tier,
        genus: o.genus,
        family: o.family,
      })),
    });
  }, [rows, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  const fetchDetail = () => {
    const taxId = Number(detailTaxId.trim());
    if (!Number.isInteger(taxId) || taxId <= 0) {
      setDetailError(organismsStrings.numericTaxIdFirst);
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
        <CardTitle className="text-base">{organismsStrings.title}</CardTitle>
        <CardDescription>{organismsStrings.description}</CardDescription>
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
            {organismsStrings.searchLabel}
          </label>
          <input
            id="organism-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={organismsStrings.searchPlaceholder}
            className="w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
          />
          <Button type="submit" size="sm">
            {organismsStrings.searchButton}
          </Button>
        </form>
        {error ? (
          <ErrorSurface error={error} retry={() => load(query)} />
        ) : rows === null ? (
          <LoadingCard label={organismsStrings.loadingLabel} />
        ) : (
          <DataTable
            caption={fmt(organismsStrings.catalogCaptionTemplate, String(rows.length))}
            headers={[
              organismsStrings.scientificNameHeader,
              organismsStrings.taxIdHeader,
              organismsStrings.gramHeader,
              organismsStrings.oxygenHeader,
              organismsStrings.groupHeader,
              organismsStrings.bpplHeader,
            ]}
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
            empty={organismsStrings.catalogEmpty}
          />
        )}
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {organismsStrings.seedNote}
        </p>
        {/* the r426 detail drill-down — the single-organism detail lane */}
        <div className="rounded-lg border border-[var(--color-border)] p-4">
          <p className="text-sm font-medium text-[var(--color-foreground)]">
            {organismsStrings.detailTitle}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
            {organismsStrings.detailRouteNote}
          </p>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              fetchDetail();
            }}
          >
            <label className="sr-only" htmlFor="organism-detail-taxid">
              {organismsStrings.detailTaxIdLabel}
            </label>
            <input
              id="organism-detail-taxid"
              value={detailTaxId}
              onChange={(e) => setDetailTaxId(e.target.value)}
              placeholder={organismsStrings.detailTaxIdPlaceholder}
              className="min-w-0 flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
            />
            <Button type="submit" size="sm" disabled={detailBusy}>
              {detailBusy ? organismsStrings.detailBusyLabel : organismsStrings.detailButton}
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
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailScientificNameLabel}</dt>
                <dd className="font-medium italic">{detail.scientific_name}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailTaxIdField}</dt>
                <dd className="font-mono">{detail.tax_id}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailLineageLabel}</dt>
                <dd className="font-mono">
                  {detail.family} / {detail.genus} / {detail.species}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailMorphologyLabel}</dt>
                <dd className="font-mono">
                  {detail.gram_stain} · {detail.oxygen_requirement} ·{" "}
                  {detail.morphology}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailBpplLabel}</dt>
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
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailSynonymsLabel}</dt>
                <dd>{detail.synonyms.length > 0 ? detail.synonyms.join(", ") : "—"}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-2">
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailSourceLabel}</dt>
                <dd className="font-mono">{detail.taxonomy_source}</dd>
              </div>
              <div className="col-span-2 rounded-lg border border-[var(--color-border)] p-2 sm:col-span-3">
                <dt className="text-[var(--color-muted-foreground)]">{organismsStrings.detailProvenanceLabel}</dt>
                <dd className="text-[11px]">
                  {detail.provenance.provider} {detail.provenance.version}{" "}
                  ({detail.provenance.license}) — {detail.provenance.attribution}{" "}
                  {detail.provenance.synthetic_demo
                    ? organismsStrings.detailDemoTail
                    : organismsStrings.detailLicensedTail}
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

function IsolatesStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r589 — the thirty-rounds firing continuing) the
  // isolate registry table's chrome (the loading label, the
  // count-carrying caption template, the five column headers, the
  // empty state) rides the live locale through the ``amrIsolates``
  // branch while every VALUE stays machine — the isolate ids, the
  // TaxID tokens, the specimen kind/site compositions, the subject
  // labels and the collection dates render verbatim from the
  // registry's own rows (the card's own title/description and the
  // demo loader buttons keep their page-local chrome — a
  // neighboring lane)
  const { t } = useTranslation();
  const isolatesStrings = t.amrIsolates;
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

  useEffect(() => {
    if (onResult === undefined) return;
    if (rows === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "Isolate registry",
      rows: rows.map((iso) => ({
        isolate_id: iso.isolate_id,
        tax_id: iso.tax_id,
        specimen_kind: iso.specimen.kind,
        source_site: iso.specimen.source_site,
        collected_at: iso.specimen.collected_at,
        geography: iso.specimen.geography,
        subject_label: iso.subject_label,
        lab_id: iso.lab_id,
        registered_at: iso.registered_at,
      })),
    });
  }, [rows, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
          <LoadingCard label={isolatesStrings.isolatesLoadingLabel} />
        ) : (
          <DataTable
            caption={fmt(isolatesStrings.isolatesCaptionTemplate, String(rows.length))}
            headers={[
              isolatesStrings.isolateIdHeader,
              isolatesStrings.taxIdHeader,
              isolatesStrings.specimenHeader,
              isolatesStrings.subjectHeader,
              isolatesStrings.collectedHeader,
            ]}
            rows={rows.map((i) => [
              i.isolate_id,
              String(i.tax_id),
              `${i.specimen.kind}${i.specimen.source_site ? ` (${i.specimen.source_site})` : ""}`,
              i.subject_label || "—",
              i.specimen.collected_at ?? "—",
            ])}
            empty={isolatesStrings.isolatesEmpty}
          />
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 4 — Antibiotics
// ---------------------------------------------------------------------------

function AntibioticsStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r589 — the thirty-rounds firing continuing) the
  // antibiotic catalog table's chrome (the loading label, the
  // count-carrying caption template, the five column headers, the
  // empty state) rides the live locale through the ``amrIsolates``
  // branch while every VALUE stays machine — the agent names with
  // their aliases, the classes, the mechanisms, the AWaRe groups and
  // the rule categories render verbatim from the catalog's own rows
  // (the card's own title/description keeps its page-local chrome —
  // a neighboring lane)
  const { t } = useTranslation();
  const isolatesStrings = t.amrIsolates;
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

  useEffect(() => {
    if (onResult === undefined) return;
    if (rows === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "Antibiotic catalog",
      rows: rows.map((a) => ({
        generic_name: a.generic_name,
        drug_class: a.drug_class,
        mechanism: a.mechanism,
        aware_group: a.aware_group,
        rule_categories: a.rule_categories.join(", "),
        aliases: a.aliases.join(", "),
      })),
    });
  }, [rows, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  if (error) return <ErrorSurface error={error} retry={load} />;
  if (rows === null) return <LoadingCard label={isolatesStrings.antibioticsLoadingLabel} />;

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
          caption={fmt(isolatesStrings.antibioticsCaptionTemplate, String(rows.length))}
          headers={[
            isolatesStrings.agentHeader,
            isolatesStrings.classHeader,
            isolatesStrings.mechanismHeader,
            isolatesStrings.awareHeader,
            isolatesStrings.ruleCategoriesHeader,
          ]}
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
          empty={isolatesStrings.antibioticsEmpty}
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

function AstStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r589 — the thirty-rounds firing continuing) the
  // AST interpretation table's chrome (the demo-panel button with
  // its busy label, the caption, the seven column headers, and the
  // two empty states) rides the live locale through the
  // ``amrIsolates`` branch while every VALUE stays machine — the
  // observation rows' own data (the isolate ids, the agent names, the
  // reported value/operator/unit compositions, the S/I/R categories
  // with their labels, the standard + table-version pair, the
  // breakpoint row ids and the explanations) render verbatim from
  // the interpretation lane's own answer (the card's own
  // title/description, the demo footnote and the figure card's
  // call-site props keep their page-local chrome — neighboring
  // lanes)
  const { t } = useTranslation();
  const isolatesStrings = t.amrIsolates;
  const [rows, setRows] = useState<IsolateView[] | null>(null);
  const [interps, setInterps] = useState<InterpretationView[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [astFigure, setAstFigure] = useState<ArtifactView | null>(null);

  const load = useCallback(() => {
    setError("");
    amrApi
      .isolates()
      .then(setRows)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    if (onResult === undefined) return;
    const figures: StageFigureItem[] = [];
    if (astFigure !== null) {
      figures.push({
        id: `amr-ast-figure-${astFigure.artifact_id}`,
        label: "AST figure",
        artifact: astFigure,
      });
    }
    if (interps.length === 0 && figures.length === 0) {
      onResult(null);
      return;
    }
    onResult({
      title: "AST interpretations",
      rows: interps.map((it) => ({
        isolate_id: it.observation.isolate_id,
        antimicrobial: it.observation.antimicrobial,
        method: it.observation.method,
        value: it.observation.value,
        unit: it.observation.unit,
        operator: it.observation.operator,
        category: it.category,
        category_label: it.category_label,
        category_system: it.category_system,
        table_version: it.table_version,
        breakpoint_row_id: it.breakpoint_row_id,
        explanation: it.explanation,
      })),
      figures,
      artifacts: astFigure !== null ? [astFigure] : [],
    });
  }, [interps, astFigure, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
              {busy ? isolatesStrings.interpretingLabel : isolatesStrings.runDemoPanelButton}
            </Button>
          </div>
          {error && <ErrorSurface error={error} retry={load} />}
          <DataTable
            caption={isolatesStrings.interpretedCaption}
            headers={[
              isolatesStrings.astIsolateHeader,
              isolatesStrings.astAgentHeader,
              isolatesStrings.reportedHeader,
              isolatesStrings.categoryHeader,
              isolatesStrings.standardHeader,
              isolatesStrings.rowHeader,
              isolatesStrings.explanationHeader,
            ]}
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
                ? isolatesStrings.interpretedEmptyNoIsolates
                : isolatesStrings.interpretedEmpty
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
        onFigure={setAstFigure}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 6 — Resistance
// ---------------------------------------------------------------------------

function ResistanceStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r589 — the thirty-rounds firing continuing) the
  // phenotype-calls table's chrome (the caption, the four column
  // headers, the empty state) rides the live locale through the
  // ``amrIsolates`` branch while every VALUE stays machine — the
  // phenotype names, the statuses, the coverage fractions with
  // their categories wording and the evidence statements render
  // verbatim from the classifier's own calls (the card's own
  // title/description and the classify button keep their
  // page-local chrome — a neighboring lane)
  const { t } = useTranslation();
  const isolatesStrings = t.amrIsolates;
  const [calls, setCalls] = useState<ResistanceCallView[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (onResult === undefined) return;
    if (calls === null) {
      onResult(null);
      return;
    }
    onResult({
      // the stage-result title rides the live locale like the table's
      // own caption (the amrIsolates branch — never a frozen literal)
      title: isolatesStrings.phenotypeCallsCaption,
      rows: calls.map((c) => ({
        phenotype: c.phenotype,
        status: c.status,
        categories_tested: c.categories_tested,
        categories_total: c.categories_total,
        ruleset_version: c.ruleset_version,
        explanation: c.explanation,
        evidence: c.evidence.map((e) => e.statement).join("; "),
      })),
    });
  }, [calls, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
          caption={isolatesStrings.phenotypeCallsCaption}
          headers={[
            isolatesStrings.phenotypeHeader,
            isolatesStrings.statusHeader,
            isolatesStrings.coverageHeader,
            isolatesStrings.evidenceHeader,
          ]}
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
          empty={isolatesStrings.phenotypeCallsEmpty}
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

function GenomicsStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r556 — the thirty-rounds firing continuing) the
  // stage's own chrome rides the live locale through the
  // ``amrGenomics`` branch while every VALUE stays machine — the
  // AMRFinderPlus/ResFinder format tokens and the demo isolate id,
  // the gene symbols and resistance classes, the tool version, the
  // not-assessed reason and the discordance rows render verbatim
  const { t } = useTranslation();
  const genomicsStrings = t.amrGenomics;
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
  const [demoBusy, setDemoBusy] = useState(false);
  const [uploadResult, setUploadResult] = useState<StageResultPayload | null>(null);
  const [qcFigure, setQcFigure] = useState<ArtifactView | null>(null);
  const [concordanceFigure, setConcordanceFigure] = useState<ArtifactView | null>(null);

  useEffect(() => {
    if (onResult === undefined) return;
    const rows: Record<string, unknown>[] = [];
    if (result !== null) {
      for (const g of result.gene_calls) {
        rows.push({
          kind: "gene_call",
          tool: result.tool,
          gene_symbol: g.gene_symbol,
          class_of_resistance: g.class_of_resistance,
        });
      }
      for (const d of result.discordance) {
        rows.push({
          kind: "discordance",
          antimicrobial: d.antimicrobial,
          phenotype: d.phenotype,
          genotype: d.genotype,
          discordance: d.discordance,
        });
      }
      if (result.not_assessed_reason !== "") {
        rows.push({
          kind: "not_assessed",
          reason: result.not_assessed_reason,
        });
      }
    }
    if (uploadResult?.rows !== undefined) {
      rows.push(...uploadResult.rows);
    }
    const figures: StageFigureItem[] = [];
    if (qcFigure !== null) {
      figures.push({
        id: `amr-genome-qc-${qcFigure.artifact_id}`,
        label: "Genome QC figure",
        artifact: qcFigure,
      });
    }
    if (concordanceFigure !== null) {
      figures.push({
        id: `amr-concordance-${concordanceFigure.artifact_id}`,
        label: "Gene-phenotype concordance figure",
        artifact: concordanceFigure,
      });
    }
    if (rows.length === 0 && figures.length === 0) {
      onResult(null);
      return;
    }
    onResult({
      title: "Genomics result",
      rows,
      figures,
      artifacts: [
        ...(qcFigure !== null ? [qcFigure] : []),
        ...(concordanceFigure !== null ? [concordanceFigure] : []),
      ],
    });
  }, [result, uploadResult, qcFigure, concordanceFigure, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  const loadDemoFixture = () => {
    setDemoBusy(true);
    setError("");
    samplesApi
      .load("amr-demo-amrfinder")
      .then((payload) => {
        if (payload.kind !== "text_file") {
          throw new Error("the AMRFinder demo fixture did not load as a text file");
        }
        setFormat("amrfinder_tsv");
        setText(payload.content);
        setResult(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setDemoBusy(false));
  };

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
        <CardTitle className="text-base">{genomicsStrings.importTitle}</CardTitle>
        <CardDescription>{genomicsStrings.importDescription}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm" htmlFor="genomics-format">
            {genomicsStrings.formatLabel}
          </label>
          <select
            id="genomics-format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
          >
            <option value="amrfinder_tsv">{genomicsStrings.formatAmrfinderOption}</option>
            <option value="resfinder_json">{genomicsStrings.formatResfinderOption}</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={loadDemoFixture}
            disabled={demoBusy}
          >
            {demoBusy
              ? genomicsStrings.loadingLabel
              : genomicsStrings.demoFixtureButton}
          </Button>
        </div>
        <label className="sr-only" htmlFor="genomics-text">
          {genomicsStrings.toolOutputLabel}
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
          {busy
            ? genomicsStrings.importingLabel
            : fmt(genomicsStrings.importButtonTemplate, "ISO-000002")}
        </Button>
        {error && <ErrorSurface error={error} retry={run} />}
        {result && (
          <div className="grid gap-3">
            {result.not_assessed_reason && (
              <p className="rounded-lg border border-dashed border-[var(--color-border)] px-3 py-2 text-sm italic text-[var(--color-muted-foreground)]">
                {fmt(genomicsStrings.notAssessedTemplate, result.not_assessed_reason)}
              </p>
            )}
            <DataTable
              caption={genomicsStrings.geneCallsCaption}
              headers={[genomicsStrings.geneHeader, genomicsStrings.classHeader]}
              rows={result.gene_calls.map((g) => [g.gene_symbol, g.class_of_resistance || "—"])}
              empty={genomicsStrings.geneCallsEmpty}
            />
            <DataTable
              caption={genomicsStrings.discordanceCaption}
              headers={[
                genomicsStrings.antimicrobialHeader,
                genomicsStrings.phenotypeHeader,
                genomicsStrings.genotypeHeader,
                genomicsStrings.discordanceHeader,
              ]}
              rows={result.discordance.map((d) => [d.antimicrobial, d.phenotype, d.genotype, d.discordance])}
              empty={genomicsStrings.discordanceEmpty}
            />
          </div>
        )}
      </CardContent>
    </Card>
    <GenomeUploadLane onResult={setUploadResult} />
    {/* part26 R20 — the genome-qc figure family over the validated
        uploads (every retained record drawn; duplicates flagged,
        never merged) */}
    <AmrFiguresCard
      cardTitle={genomicsStrings.qcTitle}
      cardDescription={genomicsStrings.qcDescription}
      families={["genome-qc"]}
      seed={{
        label: genomicsStrings.qcSeedLabel,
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
      onFigure={setQcFigure}
    />
    {/* part26 R22 — the gene-phenotype-concordance figure family (the
        genomics x AST joint lane; the visual companion of the
        discordance report above.  The seed imports the demo AMRFinder
        panel against the FIRST demo isolate — ISO-000001's demo cells
        are ciprofloxacin S + ceftriaxone S, so the beta-lactam
        blaTEM-1 call lands the hand-checkable gene-present/susceptible
        discordance) */}
    <AmrFiguresCard
      cardTitle={genomicsStrings.concordanceTitle}
      cardDescription={genomicsStrings.concordanceDescription}
      families={["gene-phenotype-concordance"]}
      seed={{
        label: genomicsStrings.concordanceSeedLabel,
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
      onFigure={setConcordanceFigure}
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

function GenomeUploadLane({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r556 — the thirty-rounds firing continuing) the
  // upload lane's chrome rides the same ``amrGenomics`` branch (the
  // title/description, the no-isolates note, the demo loader pair,
  // the isolate/file labels, the duplicate banner, and the three
  // provenance/summary/records tables' captions + row labels) while
  // every VALUE stays machine — the isolate ids + tax ids, the
  // sha256/parser/uploaded-at values, the counts, the record
  // details, and the FASTA/GenBank file vocabulary render verbatim
  const { t } = useTranslation();
  const genomicsStrings = t.amrGenomics;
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
    if (onResult === undefined) return;
    if (result === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [
      {
        kind: "genome_upload",
        upload_id: result.upload_id,
        isolate_id: result.isolate_id,
        organism_name: result.organism_name,
        filename: result.filename,
        format: result.format,
        size_bytes: result.size_bytes,
        sha256: result.sha256,
        parser_version: result.parser_version,
        records: result.summary.records,
        total_bp: result.summary.total_bp,
        n50_bp: result.summary.n50_bp,
        gc_percent: result.summary.gc_percent,
        ambiguous_fraction: result.summary.ambiguous_fraction,
        duplicate_flagged: result.duplicate_flagged,
      },
      ...result.summary.record_details.map((r) => ({
        kind: "genome_record",
        record_id: r.record_id,
        length_bp: r.length_bp,
        gc_percent: r.gc_percent,
        ambiguous_bases: r.ambiguous_bases,
        accession: r.accession,
      })),
    ];
    onResult({ title: "Genome upload result", rows });
  }, [result, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
        <CardTitle className="text-base">{genomicsStrings.uploadTitle}</CardTitle>
        <CardDescription>{genomicsStrings.uploadDescription}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {isolates.length === 0 ? (
          <div className="grid gap-2">
            <p className="text-sm text-[var(--color-muted-foreground)]">
              {genomicsStrings.noIsolatesNote}
            </p>
            <Button size="sm" onClick={loadDemo} disabled={busy} className="self-start">
              {busy ? genomicsStrings.loadingLabel : genomicsStrings.loadDemoButton}
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div className="grid gap-1.5">
              <label className="text-sm" htmlFor="genome-upload-isolate">
                {genomicsStrings.isolateLabel}
              </label>
              <select
                id="genome-upload-isolate"
                value={isolateId}
                onChange={(e) => setIsolateId(e.target.value)}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2 text-sm"
              >
                <option value="">{genomicsStrings.selectIsolateOption}</option>
                {isolates.map((iso) => (
                  <option key={iso.isolate_id} value={iso.isolate_id}>
                    {iso.isolate_id} (tax {iso.tax_id})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm" htmlFor="genome-upload-file">
                {genomicsStrings.assemblyFileLabel}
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
            {busy ? genomicsStrings.uploadingLabel : genomicsStrings.uploadButton}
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
                {fmt(
                  genomicsStrings.duplicateFlaggedTemplate,
                  result.duplicate_of ?? "",
                )}
              </p>
            )}
            <DataTable
              caption={genomicsStrings.provenanceCaption}
              headers={[genomicsStrings.fieldHeader, genomicsStrings.valueHeader]}
              rows={[
                [genomicsStrings.uploadIdLabel, result.upload_id],
                [genomicsStrings.isolateLabel, `${result.isolate_id} — ${result.organism_name} (tax ${result.tax_id})`],
                [genomicsStrings.fileRowLabel, `${result.filename} (${result.format})`],
                [genomicsStrings.sizeRowLabel, fmt(genomicsStrings.bytesTemplate, result.size_bytes.toLocaleString())],
                [genomicsStrings.shaRowLabel, result.sha256.slice(0, 16) + "…"],
                [genomicsStrings.parserRowLabel, result.parser_version],
                [genomicsStrings.uploadedAtLabel, result.uploaded_at],
                [genomicsStrings.originalRetainedLabel, result.raw_retained ? genomicsStrings.retainedYes : genomicsStrings.retainedNo],
              ]}
              empty=""
            />
            <DataTable
              caption={genomicsStrings.summaryCaption}
              headers={[genomicsStrings.metricHeader, genomicsStrings.valueHeader]}
              rows={[
                [genomicsStrings.recordsLabel, result.summary.records.toLocaleString()],
                [genomicsStrings.totalLengthLabel, fmt(genomicsStrings.bpTemplate, result.summary.total_bp.toLocaleString())],
                [genomicsStrings.n50Label, fmt(genomicsStrings.bpTemplate, result.summary.n50_bp.toLocaleString())],
                [genomicsStrings.gcLabel, `${result.summary.gc_percent.toFixed(2)}%`],
                [genomicsStrings.ambiguousFractionLabel, `${(result.summary.ambiguous_fraction * 100).toFixed(3)}%`],
              ]}
              empty=""
            />
            {result.summary.record_details.length > 0 && (
              <DataTable
                caption={
                  result.summary.record_details_truncated
                    ? genomicsStrings.recordsTruncatedCaption
                    : genomicsStrings.recordsLabel
                }
                headers={[
                  genomicsStrings.recordHeader,
                  genomicsStrings.lengthBpHeader,
                  genomicsStrings.gcPercentHeader,
                  genomicsStrings.ambiguousHeader,
                  genomicsStrings.accessionHeader,
                ]}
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

// part27 Phase 6 (r556 — the thirty-rounds firing continuing) the
// figure lane's per-family display labels and honesty captions ride
// the live locale through the ``amrGenomics`` branch too (the shared
// figure card lives inside the Genomics stage's region; the records
// are built per render inside the card from the dictionary branch)
// while the family TOKENS themselves — the route's own segments —
// stay machine, and the stats companion's headline composer below
// stays a machine page-local literal (the MEASURED report rule).

/** The per-family headline from the artifact's stats companion (the
 *  meta the route attaches — the same known answers the engine tests
 *  pin, surfaced in the card so the numbers are visible without
 *  opening the figure).  part27 Phase 14 (r675): the provider-table
 *  provenance rides the headline TOO (below) — never only inside the
 *  figure image. */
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

/**
 * part27 Phase 14 (r675) — the provider-table provenance suffix the
 * headline carries: the stats companion's OWN ``table_versions`` +
 * ``category_systems`` (the versioned EUCAST/CLSI/FDA tables the
 * interpretation engine reports — the figure image carries them, but
 * the headline must not leave them image-only).  Empty lists compose
 * nothing (a family whose stats carry no tables renders no suffix —
 * never a guessed provider).
 */
function amrProvenanceSuffix(
  meta: Readonly<Record<string, unknown>>,
): string {
  const strings = (key: string): readonly string[] =>
    Array.isArray(meta[key])
      ? (meta[key] as unknown[]).map((value) => String(value))
      : [];
  const versions = strings("table_versions");
  const systems = strings("category_systems");
  const parts: string[] = [];
  if (versions.length > 0) {
    parts.push(`breakpoint tables: ${versions.join(", ")}`);
  }
  if (systems.length > 0) {
    parts.push(`category systems: ${systems.join(", ")}`);
  }
  return parts.length > 0 ? ` · ${parts.join(" · ")}` : "";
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
  onFigure,
}: {
  cardTitle: string;
  cardDescription: ReactNode;
  families: readonly AmrFigureFamily[];
  seed?: { label: string; run: () => Promise<unknown> };
  surveillanceRows?: () => Record<string, unknown>[] | null;
  onFigure?: (artifact: ArtifactView | null) => void;
}) {
  // part27 Phase 6 (r556 — the thirty-rounds firing continuing) the
  // shared figure card's own chrome rides the ``amrGenomics`` branch:
  // the family/format/title labels, the render/seed/download pairs
  // with their busy labels, the seeded note, the artifact line, the
  // route note, and the per-family display labels + honesty
  // captions — while every VALUE stays machine: the family tokens
  // (the route's own segments), the PNG/SVG/TIFF/JPEG format tokens,
  // the artifact metadata, the stats headline, and the handler-
  // composed digest statuses render verbatim
  const { t } = useTranslation();
  const genomicsStrings = t.amrGenomics;
  const familyLabels: Record<AmrFigureFamily, string> = {
    "ast-heatmap": genomicsStrings.familyLabelAstHeatmap,
    "mic-distribution": genomicsStrings.familyLabelMicDistribution,
    "antibiogram-stacked": genomicsStrings.familyLabelAntibiogramStacked,
    "resistance-prevalence": genomicsStrings.familyLabelResistancePrevalence,
    "surveillance-trend": genomicsStrings.familyLabelSurveillanceTrend,
    "genome-qc": genomicsStrings.familyLabelGenomeQc,
    "amr-ml-roc": genomicsStrings.familyLabelAmrMlRoc,
    "gene-phenotype-concordance":
      genomicsStrings.familyLabelGenePhenotypeConcordance,
  };
  const familyCaptions: Record<AmrFigureFamily, string> = {
    "ast-heatmap": genomicsStrings.familyCaptionAstHeatmap,
    "mic-distribution": genomicsStrings.familyCaptionMicDistribution,
    "antibiogram-stacked": genomicsStrings.familyCaptionAntibiogramStacked,
    "resistance-prevalence": genomicsStrings.familyCaptionResistancePrevalence,
    "surveillance-trend": genomicsStrings.familyCaptionSurveillanceTrend,
    "genome-qc": genomicsStrings.familyCaptionGenomeQc,
    "amr-ml-roc": genomicsStrings.familyCaptionAmrMlRoc,
    "gene-phenotype-concordance":
      genomicsStrings.familyCaptionGenePhenotypeConcordance,
  };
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

  useEffect(() => {
    onFigure?.(figure);
  }, [figure, onFigure]);
  useEffect(() => () => onFigure?.(null), [onFigure]);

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
    // part27 Phase 16 (r684) — the REAL save lane: the broker opens
    // the native save dialog pre-filled with the sanitized filename,
    // writes the digest-verified bytes, and re-reads its own write
    // (REQ-36).  The ad-hoc blob-URL anchor click is retired (no
    // unverified write, no revoke race, no dialog-less dump).  The
    // composed status rides the branch's own keys.
    saveArtifact({
      artifact_id: figure.artifact_id,
      filename: figure.filename,
      sha256: figure.sha256,
    })
      .then((result) => {
        if (result.cancelled) {
          setDigest(genomicsStrings.saveCancelledNote);
          return;
        }
        const digestPart =
          result.digest_verified === true
            ? fmtN(genomicsStrings.saveDigestVerifiedTemplate, [
                (result.actual_sha256 ?? result.sha256).slice(0, 16),
              ])
            : result.digest_verified === null
              ? genomicsStrings.saveDigestUnverifiedNote
              : genomicsStrings.saveDigestMismatchNote;
        const readBackNote =
          result.read_back_verified === null
            ? ""
            : result.read_back_verified
              ? ` ${genomicsStrings.saveReadBackVerifiedNote}`
              : ` ${genomicsStrings.saveReadBackMismatchNote}`;
        const base =
          result.channel === "tauri-save-dialog"
            ? fmtN(genomicsStrings.saveSavedTauriTemplate, [
                result.filename,
                result.path ?? "",
              ])
            : fmtN(genomicsStrings.saveSavedBrowserTemplate, [
                result.filename,
              ]);
        setDigest(`${base} (${digestPart})${readBackNote}`);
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
              {genomicsStrings.figureFamilyLabel}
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
                  {familyLabels[f]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm" htmlFor="amr-figure-format">
              {genomicsStrings.formatLabel}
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
              {genomicsStrings.titleLabel}
            </label>
            <input
              id="amr-figure-title"
              value={title}
              maxLength={120}
              placeholder={genomicsStrings.titlePlaceholder}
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
            {busy ? genomicsStrings.renderingLabel : genomicsStrings.renderButton}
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
              {seedBusy ? genomicsStrings.seedingLabel : seed.label}
            </Button>
            {seeded && (
              <p
                role="status"
                className="text-xs text-[var(--color-muted-foreground)]"
              >
                {genomicsStrings.seededNote}
              </p>
            )}
          </div>
        )}
        {error && <ErrorSurface error={error} retry={renderFigure} />}
        {figure && (
          <div className="grid gap-2">
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {amrFigureHeadline(family, figure.meta)}
              {amrProvenanceSuffix(figure.meta)}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(genomicsStrings.artifactLineTemplate, [
                  figure.filename,
                  figure.size_bytes.toLocaleString(),
                  figure.sha256.slice(0, 16),
                  figure.artifact_id,
                ])}
              </p>
              <Button size="sm" variant="outline" onClick={download}>
                <ArrowDownToLine aria-hidden className="mr-1 h-3 w-3" />
                {genomicsStrings.downloadButton}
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
          {fmt2(genomicsStrings.routeNoteTemplate, family, familyCaptions[family])}
        </p>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Stage 8 — Epidemiology
// ---------------------------------------------------------------------------

function EpidemiologyStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r590 — the thirty-rounds firing continuing) the
  // antibiogram rows table's chrome (the caption, the six column
  // headers, the empty state) rides the live locale through the
  // ``amrEpidemiology`` branch while every VALUE stays machine — the
  // organism/agent names, the tested/susceptible counts, the
  // Wilson-CI percent pair and the suppressed-cell wording render
  // verbatim from the antibiogram lane's own rows (the card's own
  // title/description, the build button and the
  // first-isolate-policy line keep their page-local chrome — a
  // neighboring lane)
  const { t } = useTranslation();
  const epidemiologyStrings = t.amrEpidemiology;
  const [data, setData] = useState<{
    rows: AntibiogramRowView[];
    methodology: Record<string, string>;
    n_isolates_total: number;
    n_isolates_first_policy: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [surveillanceResult, setSurveillanceResult] = useState<StageResultPayload | null>(null);
  const [surveillanceFigure, setSurveillanceFigure] = useState<ArtifactView | null>(null);

  useEffect(() => {
    if (onResult === undefined) return;
    const rows: Record<string, unknown>[] = [];
    if (data !== null) {
      for (const r of data.rows) {
        rows.push({
          kind: "antibiogram",
          organism: r.organism,
          antimicrobial: r.antimicrobial,
          n_tested: r.n_tested,
          n_susceptible: r.n_susceptible,
          proportion_susceptible: r.proportion_susceptible,
          ci_low: r.ci_low,
          ci_high: r.ci_high,
          suppressed: r.suppressed,
          first_isolate_policy: r.first_isolate_policy,
          time_window: r.time_window,
        });
      }
    }
    if (surveillanceResult?.rows !== undefined) {
      rows.push(...surveillanceResult.rows);
    }
    const figures: StageFigureItem[] = [];
    if (surveillanceFigure !== null) {
      figures.push({
        id: `amr-surveillance-trend-${surveillanceFigure.artifact_id}`,
        label: "Surveillance trend figure",
        artifact: surveillanceFigure,
      });
    }
    if (rows.length === 0 && figures.length === 0) {
      onResult(null);
      return;
    }
    onResult({
      title: "Epidemiology result",
      rows,
      figures,
      artifacts: surveillanceFigure !== null ? [surveillanceFigure] : [],
    });
  }, [data, surveillanceResult, surveillanceFigure, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
                caption={epidemiologyStrings.antibiogramCaption}
                headers={[
                  epidemiologyStrings.antibiogramOrganismHeader,
                  epidemiologyStrings.antibiogramAgentHeader,
                  epidemiologyStrings.antibiogramTestedHeader,
                  epidemiologyStrings.antibiogramSusceptibleCountHeader,
                  epidemiologyStrings.antibiogramSusceptiblePercentHeader,
                  epidemiologyStrings.antibiogramCiHeader,
                ]}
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
                empty={epidemiologyStrings.antibiogramEmpty}
              />
            </>
          )}
        </CardContent>
      </Card>
      {/* the r426 connect-up — the GLASS/EARS-Net-shaped surveillance
          import card (POST /api/v1/amr/surveillance/import's first SPA
          consumer; the part24 honest queue item) */}
      <SurveillanceImportCard
        onResult={setSurveillanceResult}
        onFigure={setSurveillanceFigure}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 9 — AMR ML (the part24 Batch 5 training lane)
// ---------------------------------------------------------------------------

function MlStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r557 — the thirty-rounds firing continuing) the
  // AMR ML stage lane's chrome rides the live locale through the
  // ``amrMl`` branch (the shared figure card below keeps its own
  // ``amrGenomics`` ride from r556 — only this card's call-site props
  // ride this lane) while every VALUE stays machine: the task's
  // organism/antimicrobial names and feature gene symbols, the split
  // names and measured metrics, the backend's own note/caveat
  // strings, and the ml/cohort/train request payloads
  const { t } = useTranslation();
  const mlStrings = t.amrMl;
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
  const [rocFigure, setRocFigure] = useState<ArtifactView | null>(null);

  useEffect(() => {
    amrApi
      .mlTasks()
      .then(setTasks)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (onResult === undefined) return;
    const rows: Record<string, unknown>[] = [];
    if (cohort !== null) {
      rows.push({
        kind: "cohort",
        task: cohort.task,
        n_rows: cohort.n_rows,
        n_subjects: cohort.n_subjects,
        n_internal_subjects: cohort.n_internal_subjects,
        n_external_subjects: cohort.n_external_subjects,
        n_discordant: cohort.n_discordant,
        synthetic: cohort.synthetic,
        note: cohort.note,
      });
    }
    if (run !== null) {
      rows.push({
        kind: "leakage_report",
        run_index: run.run_index,
        decision_threshold: run.decision_threshold,
        n_train_subjects: run.leakage_report.n_train_subjects,
        n_holdout_subjects: run.leakage_report.n_holdout_subjects,
        n_external_subjects: run.leakage_report.n_external_subjects,
        subject_overlap_empty: run.leakage_report.subject_overlap_empty,
        external_in_train: run.leakage_report.external_in_train,
        repeat_isolates_grouped: run.leakage_report.repeat_isolates_grouped,
        n_discordant_rows: run.leakage_report.n_discordant_rows,
      });
      for (const m of run.metrics) {
        rows.push({
          kind: "metric",
          run_index: run.run_index,
          split: m.split,
          n_isolates: m.n_isolates,
          accuracy: m.accuracy,
          balanced_accuracy: m.balanced_accuracy,
          sensitivity: m.sensitivity,
          specificity: m.specificity,
          auroc: m.auroc,
        });
      }
    }
    const figures: StageFigureItem[] = [];
    if (rocFigure !== null) {
      figures.push({
        id: `amr-ml-roc-${rocFigure.artifact_id}`,
        label: "AMR ML ROC figure",
        artifact: rocFigure,
      });
    }
    if (rows.length === 0 && figures.length === 0) {
      onResult(null);
      return;
    }
    onResult({
      title: "AMR ML result",
      rows,
      figures,
      artifacts: rocFigure !== null ? [rocFigure] : [],
    });
  }, [cohort, run, rocFigure, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
        <CardTitle className="text-base">{mlStrings.title}</CardTitle>
        <CardDescription>{mlStrings.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm" htmlFor="ml-task">
            {mlStrings.taskLabel}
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
              {fmt(mlStrings.featuresTemplate, task.feature_genes.join(", "))}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={generate} disabled={!task || busy !== ""}>
            {busy === "cohort" ? mlStrings.generatingLabel : mlStrings.generateCohortButton}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={train}
            disabled={!task || !cohort || busy !== ""}
          >
            {busy === "train" ? mlStrings.trainingLabel : mlStrings.trainButton}
          </Button>
        </div>
        {error && <ErrorSurface error={error} retry={generate} />}
        {cohort && (
          <div className="grid gap-2 text-sm">
            <p className="font-medium">{fmt(mlStrings.cohortLoadedTemplate, cohort.task)}</p>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{mlStrings.isolatesLabel}</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_rows}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{mlStrings.subjectsLabel}</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_subjects}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{mlStrings.internalLabel}</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_internal_subjects}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{mlStrings.externalLabel}</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_external_subjects}</dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{mlStrings.discordantLabel}</dt>
                <dd className="text-lg font-semibold tabular-nums">{cohort.n_discordant}</dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--color-muted-foreground)]">{cohort.note}</p>
          </div>
        )}
        {run && (
          <div className="grid gap-3 text-sm">
            <DataTable
              caption={mlStrings.metricsCaption}
              headers={[
                mlStrings.splitHeader,
                mlStrings.isolatesHeader,
                mlStrings.accuracyHeader,
                mlStrings.balancedAccHeader,
                mlStrings.sensHeader,
                mlStrings.specHeader,
                mlStrings.aurocHeader,
              ]}
              rows={run.metrics.map((m) => [
                m.split,
                String(m.n_isolates),
                m.accuracy.toFixed(3),
                m.balanced_accuracy.toFixed(3),
                m.sensitivity.toFixed(3),
                m.specificity.toFixed(3),
                m.auroc === null ? "—" : m.auroc.toFixed(3),
              ])}
              empty={mlStrings.metricsEmpty}
            />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {fmtN(mlStrings.leakageReportTemplate, [
                run.leakage_report.subject_overlap_empty
                  ? mlStrings.overlapNone
                  : mlStrings.overlapLeaked,
                run.leakage_report.external_in_train
                  ? mlStrings.externalYesLeak
                  : mlStrings.externalNoHeldOut,
                run.leakage_report.repeat_isolates_grouped
                  ? mlStrings.repeatYesVerified
                  : mlStrings.repeatNo,
                String(run.leakage_report.n_train_subjects),
                String(run.leakage_report.n_holdout_subjects),
                String(run.leakage_report.n_external_subjects),
                run.decision_threshold.toFixed(3),
              ])}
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
      cardTitle={mlStrings.rocTitle}
      cardDescription={mlStrings.rocDescription}
      families={["amr-ml-roc"]}
      seed={{
        label: mlStrings.rocSeedLabel,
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
      onFigure={setRocFigure}
    />
    </>
  );
}

// ---------------------------------------------------------------------------
// Stage 10 — Reports
// ---------------------------------------------------------------------------

function ReportsStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part30 Phase 8 — the report rides the active locale: "fa" maps to
  // the backend's "fa-IR" token (the Persian PDF + localized notes);
  // "en" stays the default lane. The digest/manifest stays
  // locale-independent either way. The card chrome reads the same
  // dictionary (amrReports — was hardcoded English until this round).
  const { locale, t } = useTranslation();
  const strings = t.amrReports;
  const reportLocale: "en" | "fa-IR" = locale === "fa" ? "fa-IR" : "en";
  const [report, setReport] = useState<{
    payload: {
      report_type: string;
      generated_at: string;
      manifest: { n_isolates: number; n_interpretations: number; n_gene_call_sets: number };
      boundary: string;
    };
    sha256: string;
    artifact?: ArtifactView;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saveNote, setSaveNote] = useState("");

  useEffect(() => {
    if (onResult === undefined) return;
    if (report === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "Session report",
      rows: [
        {
          report_type: report.payload.report_type,
          generated_at: report.payload.generated_at,
          n_isolates: report.payload.manifest.n_isolates,
          n_interpretations: report.payload.manifest.n_interpretations,
          n_gene_call_sets: report.payload.manifest.n_gene_call_sets,
          sha256: report.sha256,
          boundary: report.payload.boundary,
        },
      ],
      artifacts: report.artifact !== undefined ? [report.artifact] : [],
    });
  }, [report, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  const run = () => {
    setBusy(true);
    setError("");
    setSaveNote("");
    amrApi
      .exportReport(reportLocale)
      .then(setReport)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };

  const downloadPdf = () => {
    const artifact = report?.artifact;
    if (!artifact) {
      return;
    }
    setError("");
    setSaveNote("");
    saveArtifact({
      artifact_id: artifact.artifact_id,
      filename: artifact.filename,
      sha256: artifact.sha256,
    })
      .then((result) => {
        setSaveNote(
          result.cancelled
            ? strings.cancelledNote
            : fmt(strings.savedNoteTemplate, result.filename),
        );
      })
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : String(e)),
      );
  };

  return (
    <Card>
      <CardHeader>
        <FileDown aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">{strings.title}</CardTitle>
        <CardDescription>{strings.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Button size="sm" onClick={run} disabled={busy} className="self-start">
          {busy ? strings.exporting : strings.generateButton}
        </Button>
        {error && <ErrorSurface error={error} retry={run} />}
        {report && (
          <div className="grid gap-2 text-sm">
            <p>
              <span className="font-medium">{report.payload.report_type}</span>{" "}
              {fmt(strings.generatedTemplate, new Date(report.payload.generated_at).toLocaleString())}
            </p>
            <dl className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{strings.isolatesHeader}</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {report.payload.manifest.n_isolates}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{strings.interpretationsHeader}</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {report.payload.manifest.n_interpretations}
                </dd>
              </div>
              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <dt className="text-xs text-[var(--color-muted-foreground)]">{strings.sha256Header}</dt>
                <dd className="truncate font-mono text-xs" title={report.sha256}>
                  {report.sha256}
                </dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {report.payload.boundary}
            </p>
            {report.artifact && (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={downloadPdf}>
                  {strings.downloadButton}
                </Button>
                {saveNote && (
                  <span className="text-xs text-[var(--color-muted-foreground)]">
                    {saveNote}
                  </span>
                )}
              </div>
            )}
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

function WorkspaceAuditStage({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  // part27 Phase 6 (r590 — the thirty-rounds firing continuing) the
  // workspace audit board's chrome (the loading label, the board
  // caption, the three column headers, the empty state) rides the
  // live locale through the ``amrEpidemiology`` branch while every
  // VALUE stays machine — the audit items, the verdicts and the
  // findings with their titles/evidence render verbatim from the
  // audit lane's own report (the card's own title/description, the
  // verdict pills and the honest-gaps panel keep their page-local
  // chrome — a neighboring lane)
  const { t } = useTranslation();
  const epidemiologyStrings = t.amrEpidemiology;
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

  useEffect(() => {
    if (onResult === undefined) return;
    if (report === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "Workspace audit",
      rows: report.findings.map((f) => ({
        item: f.item,
        title: f.title,
        verdict: f.verdict,
        evidence: f.evidence.join("; "),
        notes: f.notes.join("; "),
        skipped: f.skipped.join("; "),
      })),
    });
  }, [report, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
          <LoadingCard label={epidemiologyStrings.auditLoadingLabel} />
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
              caption={epidemiologyStrings.auditBoardCaption}
              headers={[
                epidemiologyStrings.auditItemHeader,
                epidemiologyStrings.auditVerdictHeader,
                epidemiologyStrings.auditFindingHeader,
              ]}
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
              empty={epidemiologyStrings.auditBoardEmpty}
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
  // part27 Phase 6 (r590 — the thirty-rounds firing continuing) the
  // versioned provider-table card's table chrome (the caption, the
  // five column headers, the empty state) rides the live locale
  // through the ``amrEpidemiology`` branch while every VALUE stays
  // machine — the provider names, the versions, the row counts with
  // their demo shares, the effective windows and the
  // license/attribution blocks render verbatim from the registry's
  // own tables (the card's own title/description and the read
  // button keep their page-local chrome — a neighboring lane)
  const { t } = useTranslation();
  const epidemiologyStrings = t.amrEpidemiology;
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
              caption={epidemiologyStrings.providerTablesCaption}
              headers={[
                epidemiologyStrings.providerHeader,
                epidemiologyStrings.providerVersionHeader,
                epidemiologyStrings.providerRowsHeader,
                epidemiologyStrings.providerWindowHeader,
                epidemiologyStrings.providerLicenseHeader,
              ]}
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
              empty={epidemiologyStrings.providerTablesEmpty}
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

function SurveillanceImportCard({
  onResult,
  onFigure,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
  onFigure?: (artifact: ArtifactView | null) => void;
}) {
  // part27 Phase 6 (r590 — the thirty-rounds firing continuing) the
  // surveillance-import lane's table chrome (the sr-only CSV label,
  // the imported-records caption, the eight column headers, the
  // empty state) and the import-history card's table chrome (the
  // caption, the six column headers, the empty state) ride the
  // live locale through the ``amrEpidemiology`` branch while every
  // VALUE stays machine — the source/region/period/organism/agent
  // data cells, the tested/non-susceptible counts and the
  // aggregation levels render verbatim from the import's own
  // records, and the import index/source/rows/rejected/conflicts/
  // license cells render verbatim from the history's own imports
  // (the two cards' own titles/descriptions and buttons keep their
  // page-local chrome — neighboring lanes)
  const { t } = useTranslation();
  const epidemiologyStrings = t.amrEpidemiology;
  const [csvText, setCsvText] = useState("");
  const [result, setResult] = useState<SurveillanceImportView | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (onResult === undefined) return;
    if (result === null) {
      onResult(null);
      return;
    }
    onResult({
      title: "Surveillance import",
      rows: result.records.map((r) => ({
        kind: "surveillance_record",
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
      })),
    });
  }, [result, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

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
            {epidemiologyStrings.surveillanceCsvLabel}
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
              caption={epidemiologyStrings.surveillanceRecordsCaption}
              headers={[
                epidemiologyStrings.surveillanceSourceHeader,
                epidemiologyStrings.surveillanceRegionHeader,
                epidemiologyStrings.surveillancePeriodHeader,
                epidemiologyStrings.surveillanceOrganismHeader,
                epidemiologyStrings.surveillanceAgentHeader,
                epidemiologyStrings.surveillanceTestedHeader,
                epidemiologyStrings.surveillanceNsHeader,
                epidemiologyStrings.surveillanceAggregationHeader,
              ]}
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
              empty={epidemiologyStrings.surveillanceRecordsEmpty}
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
      onFigure={onFigure}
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
  // part27 Phase 6 (r590 — the thirty-rounds firing continuing) the
  // taxonomy-import history card's table chrome (the caption, the
  // six column headers, the empty state) rides the live locale
  // through the ``amrEpidemiology`` branch while every VALUE stays
  // machine — the import indices, the sources, the row counts with
  // their merged catalog sizes, the rejected/conflict counts and
  // the licenses render verbatim from the history's own imports
  // (the card's own title/description, the read button and the
  // session-count line keep their page-local chrome — a
  // neighboring lane)
  const { t } = useTranslation();
  const epidemiologyStrings = t.amrEpidemiology;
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
              caption={epidemiologyStrings.importHistoryCaption}
              headers={[
                epidemiologyStrings.importIndexHeader,
                epidemiologyStrings.importSourceHeader,
                epidemiologyStrings.importRowsHeader,
                epidemiologyStrings.importRejectedHeader,
                epidemiologyStrings.importConflictsHeader,
                epidemiologyStrings.importLicenseHeader,
              ]}
              rows={data.imports.map((imp) => [
                String(imp.import_index),
                imp.source,
                `${imp.rows_imported} (catalog ${imp.merged_catalog_size})`,
                String(imp.rows_rejected),
                String(imp.conflicts.length),
                imp.license ? imp.license.license : "—",
              ])}
              empty={epidemiologyStrings.importHistoryEmpty}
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
