/**
 * The part25 Phase-15 lane — the algorithm taxonomy over the REAL
 * backend (`/api/v1/algorithms`): the nine categories with their
 * member counts, the search over name/task/engine/limitations, and
 * the full model cards (task, schema, hyperparameters, validation,
 * resources, limitations, persistence, engine, status, tags).
 *
 * The phase's semantic corrections are the lane's own visual
 * language: a REFERENCE card paints its no-engine honesty (a GAN
 * entry that implied a fitted GAN would be a lie), the MDP entry
 * paints as the FRAMEWORK it is, t-SNE's card says visualization not
 * classifier.  A backend 422 surfaces verbatim in the banner.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Library, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  algorithmsApi,
  type AlgorithmCardView,
  type AlgorithmCategoryView,
} from "@/services/ml/algorithmCatalog";
import { fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const INPUT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

const STATUS_STYLES: Record<string, string> = {
  native: "bg-[var(--color-status-success-bg)] text-[var(--color-status-success)]",
  external: "bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning)]",
  reference: "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
};

function describeError(error: unknown): string {
  if (error instanceof Error) {
    const apiDetail = (error as { detail?: unknown }).detail;
    if (apiDetail && typeof apiDetail === "string") {
      return apiDetail;
    }
    return error.message;
  }
  return String(error);
}

function CardFields({ card }: { readonly card: AlgorithmCardView }) {
  // (r534 — the thirty-rounds firing continuing) the model-card field
  // labels ride the live ``mlAlgorithmCatalog`` branch; the card's own
  // VALUES (task, schema, hyperparameters, validation, resources,
  // limitations, persistence, engine) stay machine verbatim.
  const { t } = useTranslation();
  const algorithmCatalogStrings = t.mlAlgorithmCatalog;
  return (
    <div className="space-y-2 text-xs">
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldTask}</span>{" "}
        {card.task}
      </p>
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldSchema}</span>{" "}
        <span className="font-mono">{card.schema}</span>
      </p>
      <div>
        <p className="font-semibold">{algorithmCatalogStrings.fieldHyperparameters}</p>
        <ul className="mt-1 list-disc pl-4">
          {Object.entries(card.hyperparameters).map(([name, describe]) => (
            <li key={name}>
              <span className="font-mono">{name}</span>: {describe}
            </li>
          ))}
        </ul>
      </div>
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldValidation}</span>{" "}
        {card.validation}
      </p>
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldResources}</span>{" "}
        {card.resources}
      </p>
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldLimitations}</span>{" "}
        {card.limitations}
      </p>
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldPersistence}</span>{" "}
        {card.persistence}
      </p>
      <p>
        <span className="font-semibold">{algorithmCatalogStrings.fieldEngine}</span>{" "}
        <span
          className={
            card.status === "reference" ? "italic" : "font-mono"
          }
        >
          {card.engine}
        </span>
      </p>
    </div>
  );
}

export function AlgorithmCatalogLane({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
} = {}) {
  // (r534 — part27 Phase 6, the thirty-rounds firing continuing) the ML
  // page's Algorithm Catalog annex lane rides the live locale through the
  // ``mlAlgorithmCatalog`` branch: the title template with its policy
  // note, the nine category chips' display labels, the search chrome with
  // its busy labels, the failure banner lead, the empty-query pointer, and
  // the model-card field labels localize; the estimator family names (the
  // catalog's own entry names), the estimator short names (the status
  // vocabulary, the tags), the request vocabulary (the machine category
  // keys, the typed query), and every backend card VALUE stay machine.
  const { t } = useTranslation();
  const algorithmCatalogStrings = t.mlAlgorithmCatalog;

  // the chips' chrome rides the branch; the KEYS stay the backend's own
  // request vocabulary (the click sends the machine key, never the label)
  const categoryLabels: Record<string, string> = {
    supervised_classification:
      algorithmCatalogStrings.categorySupervisedClassification,
    supervised_regression: algorithmCatalogStrings.categorySupervisedRegression,
    clustering: algorithmCatalogStrings.categoryClustering,
    dimensionality_reduction:
      algorithmCatalogStrings.categoryDimensionalityReduction,
    anomaly_detection: algorithmCatalogStrings.categoryAnomalyDetection,
    reinforcement_learning:
      algorithmCatalogStrings.categoryReinforcementLearning,
    evolutionary_optimization:
      algorithmCatalogStrings.categoryEvolutionaryOptimization,
    neural_architecture: algorithmCatalogStrings.categoryNeuralArchitecture,
    framework: algorithmCatalogStrings.categoryFramework,
  };

  const [categories, setCategories] = useState<AlgorithmCategoryView[]>([]);
  const [nEntries, setNEntries] = useState(0);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("clustering");
  const [cards, setCards] = useState<AlgorithmCardView[]>([]);
  const [query, setQuery] = useState("");
  const [searchCards, setSearchCards] = useState<AlgorithmCardView[] | null>(
    null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    algorithmsApi
      .catalog()
      .then((result) => {
        if (!cancelled && result.kind === "all") {
          setCategories([...result.view.categories]);
          setNEntries(result.view.nEntries);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setCatalogError(describeError(cause));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadCategory = useCallback((name: string) => {
    setBusy("category");
    setError(null);
    setSearchCards(null);
    algorithmsApi
      .catalog(name)
      .then((result) => {
        if (result.kind === "one") {
          setCategory(name);
          setCards([...result.cards]);
        }
      })
      .catch((cause: unknown) => setError(describeError(cause)))
      .finally(() => setBusy(null));
  }, []);

  useEffect(() => {
    loadCategory("clustering");
  }, [loadCategory]);

  const runSearch = useCallback(() => {
    const trimmed = query.trim();
    const needQuery = algorithmCatalogStrings.needQuery;
    if (!trimmed) {
      setError(needQuery);
      return;
    }
    setBusy("search");
    setError(null);
    algorithmsApi
      .search(trimmed)
      .then((view) => setSearchCards([...view.algorithms]))
      .catch((cause: unknown) => setError(describeError(cause)))
      .finally(() => setBusy(null));
  }, [query, algorithmCatalogStrings.needQuery]);

  const shown = useMemo(
    () => searchCards ?? cards,
    [searchCards, cards],
  );

  useEffect(() => {
    if (onResult === undefined) return;
    if (shown.length === 0 && categories.length === 0) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] =
      shown.length > 0
        ? shown.map((card) => ({
            kind: "algorithm",
            name: card.name,
            categories: card.categories.join(", "),
            task: card.task,
            engine: card.engine,
            status: card.status,
            schema: card.schema,
            validation: card.validation,
            resources: card.resources,
            limitations: card.limitations,
            persistence: card.persistence,
            tags: card.tags.join(", "),
          }))
        : categories.map((cat) => ({
            kind: "category",
            category: cat.category,
            n_algorithms: cat.nAlgorithms,
            algorithms: cat.algorithms.join(", "),
            n_entries: nEntries,
          }));
    onResult({ title: "Algorithm catalog", rows });
  }, [shown, categories, nEntries, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  return (
    <section aria-label={algorithmCatalogStrings.laneSectionAria}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Library aria-hidden className="size-4" />
            {fmtN(algorithmCatalogStrings.titleTemplate, [String(nEntries)])}
          </CardTitle>
          <CardDescription>
            {algorithmCatalogStrings.headerNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {catalogError ? (
            <p
              role="alert"
              className="rounded-md bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]"
            >
              {fmtN(algorithmCatalogStrings.catalogFailedTemplate, [
                catalogError,
              ])}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-1">
            {categories.map((entry) => (
              <button
                key={entry.category}
                type="button"
                onClick={() => loadCategory(entry.category)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  entry.category === category && searchCards === null
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-foreground)]"
                    : "border-[var(--color-border)] text-[var(--color-foreground)]"
                }`}
              >
                {categoryLabels[entry.category] ?? entry.category} (
                {entry.nAlgorithms})
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              aria-label={algorithmCatalogStrings.searchInputAria}
              className={INPUT_CLASS}
              placeholder={algorithmCatalogStrings.searchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  runSearch();
                }
              }}
            />
            <Button size="sm" disabled={busy !== null} onClick={runSearch}>
              <Search aria-hidden className="mr-1 size-3" />
              {busy === "search"
                ? algorithmCatalogStrings.searchingLabel
                : algorithmCatalogStrings.searchButton}
            </Button>
            {searchCards !== null ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearchCards(null);
                  setQuery("");
                }}
              >
                {algorithmCatalogStrings.clearButton}
              </Button>
            ) : null}
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-md bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]"
            >
              {error}
            </p>
          ) : null}

          <div className="max-h-96 space-y-3 overflow-y-auto">
            {busy === "category" ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {algorithmCatalogStrings.loadingCategoryLabel}
              </p>
            ) : null}
            {shown.map((card) => (
              <div
                key={card.name}
                className="rounded-md border border-[var(--color-border)] p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-sm font-semibold">
                    {card.name}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      STATUS_STYLES[card.status] ?? ""
                    }`}
                  >
                    {card.status}
                  </span>
                  {card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[var(--color-border)] px-2 py-0.5 text-[10px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <div className="mt-2">
                  <CardFields card={card} />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
