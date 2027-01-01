import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { WorkspaceEntry } from "@/app/workspaces";
import { useTranslation } from "@/services/i18n";

/**
 * The honest shell for a workspace whose workflow row is queued: the
 * route, identity and §11 workflow summary exist; no fake controls,
 * no fabricated data, no disabled buttons pretending at parity. The
 * campaign ledger (docs/MIGRATION_TAURI2.md §3) owns the row queue.
 */
export function WorkspaceShell({ entry }: { entry: WorkspaceEntry }) {
  // part27 Phase 6 — the shell renders the translated label/summary
  // (the registry entry stays the English contract; the parity suite
  // pins the English dictionary to it).
  const { t } = useTranslation();
  const strings = t.workspaces[entry.id];
  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">
        {strings.label}
      </h1>
      <Card className="mt-6 max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">{t.shell.workflowTitle}</CardTitle>
          <CardDescription>
            {t.shell.workflowDescription}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed text-[var(--color-muted-foreground)]">
            {strings.summary}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
