/**
 * part26 R07 — the design-directions card: the canvas's three
 * documented direction variants, rendered as documentation (not as
 * theme switches).
 *
 * The standing rule is "extract all distinct documented variants; no
 * invented themes": the design canvas (`upload/Design System.svg`)
 * documents exactly three directions — 01/MINERAL (selected, the only
 * one with a full semantic token set), 02/SPECTRAL and 03/CATALYST
 * (alternatives, documented as direction cards with a handful of
 * swatches each). Shipping Spectral or Catalyst as selectable app
 * themes would require inventing the ~20 semantic tokens the canvas
 * never gave them, so this card shows them as evidence instead: the
 * exact card text, the swatch hexes the cards actually paint, and the
 * canvas's own "Why Mineral wins" rationale plus its three numbered
 * principles.
 */

import { Palette, CheckCircle2, Circle } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTranslation } from "@/services/i18n";
import {
  CANVAS_DATA_PALETTES,
  CANVAS_STATUS_ROLES,
  DESIGN_DIRECTIONS,
  DESIGN_PRINCIPLES,
  SCIENTIFIC_PLOT_CONTRACT,
  WHY_MINERAL_WINS,
  type DesignDirection,
} from "@/services/design/canvasTokens";

/** One direction card (the canvas's own card, re-rendered). */
function DirectionCard({
  direction,
  strings,
}: {
  direction: DesignDirection;
  strings: ReturnType<typeof useTranslation>["t"]["designDirections"];
}) {
  return (
    <div
      className="rounded-md border border-[var(--color-border)] bg-[var(--color-card)] p-4"
      data-testid={`design-direction-${direction.id}`}
      data-selected={direction.selected ? "true" : "false"}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="font-mono text-sm font-semibold text-[var(--color-foreground)]">
          {direction.card}
        </h4>
        {direction.selected ? (
          <CheckCircle2
            aria-label={strings.selectedAria}
            className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
          />
        ) : (
          <Circle
            aria-hidden
            className="h-4 w-4 shrink-0 text-[var(--color-muted-foreground)]"
          />
        )}
      </div>
      <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
        {direction.state}
      </p>
      <p className="mt-3 text-xs font-medium text-[var(--color-foreground)]">
        {direction.fonts}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[var(--color-foreground)]">
        {direction.description}
      </p>
      <p className="mt-2 text-[11px] leading-relaxed text-[var(--color-muted-foreground)]">
        {direction.assessment}
      </p>
      {/* the swatches the card itself paints — extracted, labeled */}
      <div className="mt-3 flex flex-wrap gap-2" aria-label={strings.swatchesAria}>
        {direction.swatches.map((swatch) => (
          <span
            key={swatch.label}
            className="inline-flex items-center gap-1.5 rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted-foreground)]"
          >
            <span
              aria-hidden
              className="inline-block h-3 w-3 rounded-sm border border-[var(--color-border)]"
              style={{ backgroundColor: swatch.hex }}
            />
            <span className="font-mono">{swatch.hex}</span> · {swatch.label}
          </span>
        ))}
      </div>
      {!direction.fullTokenSet && (
        <p className="mt-3 rounded border border-[var(--color-border)] bg-[var(--color-muted)] p-2 text-[10px] leading-snug text-[var(--color-muted-foreground)]">
          {strings.documentationOnly}
        </p>
      )}
    </div>
  );
}

/** One palette row (hex chips under a label). */
function PaletteRow({
  label,
  hexes,
}: {
  label: string;
  hexes: readonly string[];
}) {
  return (
    <div>
      <p className="text-[11px] font-medium text-[var(--color-muted-foreground)]">
        {label}
      </p>
      <div className="mt-1 flex flex-wrap gap-1" aria-label={label}>
        {hexes.map((hex, index) => (
          <span
            key={`${label}-${index}`}
            className="inline-flex items-center gap-1 rounded border border-[var(--color-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted-foreground)]"
          >
            <span
              aria-hidden
              className="inline-block h-3 w-3 rounded-sm border border-[var(--color-border)]"
              style={{ backgroundColor: hex }}
            />
            {hex}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The full section: the three direction cards, the rationale, the
 * principles, and (R08) the canvas's data palettes + status roles +
 * plot contract — the extracted evidence, all in one place.
 *
 * (part27 Phase 6, flight 10 — the design-directions lane): the
 * card's own chrome rides the live locale through the
 * `designDirections` dictionary branch; the canvas's own extracted
 * evidence (the direction rows, the rationale lines, the principles,
 * the plot contract, the swatch hexes and labels, the status-role
 * names) stays machine — the registry's own values render verbatim
 * in every locale.
 */
export function DesignDirectionsCard() {
  const { t } = useTranslation();
  const strings = t.designDirections;
  return (
    <section className="mt-12" aria-label={strings.sectionAria}>
      <Card>
        <CardHeader>
          <Palette aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
          <CardTitle className="text-base">
            {strings.title}
          </CardTitle>
          <CardDescription>
            {strings.description}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            {DESIGN_DIRECTIONS.map((direction) => (
              <DirectionCard key={direction.id} direction={direction} strings={strings} />
            ))}
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div>
              <h4 className="text-sm font-semibold text-[var(--color-foreground)]">
                {strings.whyTitle}
              </h4>
              <ul className="mt-2 space-y-1.5">
                {WHY_MINERAL_WINS.map((line) => (
                  <li
                    key={line}
                    className="text-xs leading-relaxed text-[var(--color-muted-foreground)]"
                  >
                    {line}
                  </li>
                ))}
              </ul>
              <div className="mt-4 space-y-2">
                {DESIGN_PRINCIPLES.map((principle) => (
                  <div key={principle.number}>
                    <p className="text-xs font-medium text-[var(--color-foreground)]">
                      <span className="font-mono text-[var(--color-primary)]">
                        {principle.number}
                      </span>{" "}
                      {principle.title}
                    </p>
                    <p className="text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                      {principle.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[var(--color-foreground)]">
                  {strings.palettesTitle}
                </h4>
                <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                  {strings.palettesNote}
                </p>
                <div className="mt-2 space-y-2">
                  <PaletteRow label={strings.lightLabel} hexes={CANVAS_DATA_PALETTES.light} />
                  <PaletteRow label={strings.darkLabel} hexes={CANVAS_DATA_PALETTES.dark} />
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[var(--color-foreground)]">
                  {strings.statusTitle}
                </h4>
                <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                  {strings.statusNote}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {CANVAS_STATUS_ROLES.map((role) => (
                    <div
                      key={role.role}
                      className="rounded border border-[var(--color-border)] p-2"
                      data-testid={`status-role-${role.role}`}
                    >
                      <p className="text-[11px] font-medium capitalize text-[var(--color-foreground)]">
                        {role.role}
                      </p>
                      <div className="mt-1 space-y-1">
                        <PaletteRow
                          label={strings.lightFgBg}
                          hexes={[role.light.fg, role.light.bg]}
                        />
                        <PaletteRow
                          label={strings.darkFgBg}
                          hexes={[role.dark.fg, role.dark.bg]}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[var(--color-foreground)]">
                  {strings.plotTitle}
                </h4>
                <ul className="mt-1.5 space-y-1">
                  {SCIENTIFIC_PLOT_CONTRACT.map((line) => (
                    <li
                      key={line}
                      className="text-[11px] leading-snug text-[var(--color-muted-foreground)]"
                    >
                      — {line}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
