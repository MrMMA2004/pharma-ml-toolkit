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

const INPUT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

const CATEGORY_LABELS: Record<string, string> = {
  supervised_classification: "Supervised classification",
  supervised_regression: "Supervised regression",
  clustering: "Clustering (unsupervised)",
  dimensionality_reduction: "Dimensionality reduction",
  anomaly_detection: "Anomaly detection",
  reinforcement_learning: "Reinforcement learning",
  evolutionary_optimization: "Evolutionary optimization",
  neural_architecture: "Neural architectures",
  framework: "Frameworks",
};

const STATUS_STYLES: Record<string, string> = {
  native: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  external: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  reference: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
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
  return (
    <div className="space-y-2 text-xs">
      <p>
        <span className="font-semibold">Task:</span> {card.task}
      </p>
      <p>
        <span className="font-semibold">Schema:</span>{" "}
        <span className="font-mono">{card.schema}</span>
      </p>
      <div>
        <p className="font-semibold">Hyperparameters</p>
        <ul className="mt-1 list-disc pl-4">
          {Object.entries(card.hyperparameters).map(([name, describe]) => (
            <li key={name}>
              <span className="font-mono">{name}</span>: {describe}
            </li>
          ))}
        </ul>
      </div>
      <p>
        <span className="font-semibold">Validation:</span> {card.validation}
      </p>
      <p>
        <span className="font-semibold">Resources:</span> {card.resources}
      </p>
      <p>
        <span className="font-semibold">Limitations:</span> {card.limitations}
      </p>
      <p>
        <span className="font-semibold">Persistence:</span> {card.persistence}
      </p>
      <p>
        <span className="font-semibold">Engine:</span>{" "}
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

export function AlgorithmCatalogLane() {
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
    if (!trimmed) {
      setError("the search query must not be empty");
      return;
    }
    setBusy("search");
    setError(null);
    algorithmsApi
      .search(trimmed)
      .then((view) => setSearchCards([...view.algorithms]))
      .catch((cause: unknown) => setError(describeError(cause)))
      .finally(() => setBusy(null));
  }, [query]);

  const shown = useMemo(
    () => searchCards ?? cards,
    [searchCards, cards],
  );

  return (
    <section aria-label="Algorithm catalog (part25 Phase 15)">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Library aria-hidden className="size-4" />
            Algorithm catalog ({nEntries} cards)
          </CardTitle>
          <CardDescription>
            Every requested algorithm categorised and carded — the seven
            model-card fields plus the engine audit (native / external /
            reference: a reference card ships no engine and says so).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {catalogError ? (
            <p
              role="alert"
              className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
            >
              catalog failed: {catalogError}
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
                {CATEGORY_LABELS[entry.category] ?? entry.category} (
                {entry.nAlgorithms})
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              aria-label="Search algorithms"
              className={INPUT_CLASS}
              placeholder="search name, task, engine, limitations — e.g. visualization, mode collapse"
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
              {busy === "search" ? "searching…" : "Search"}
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
                Clear
              </Button>
            ) : null}
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
            >
              {error}
            </p>
          ) : null}

          <div className="max-h-96 space-y-3 overflow-y-auto">
            {busy === "category" ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                loading the category…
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
