#!/usr/bin/env python3
"""r765 addendum 2 — the MLPage.tsx + AlgorithmHyperparametersLane.tsx
conflict resolution as an IDEMPOTENT fixed-point transform.

The sandbox storage serves alternating variants of every path (the same
sha256-stable git blob reads as both a corrupted and a valid form), so
the resolver does not detect WHICH variant it got — it drives ANY of
them to the same fixed point:

  MLPage.tsx fixed point:
    - the two useState declarations in their valid [m forms;
    - no odelParams* corruption anywhere;
    - the r762 suggested-values state hooks present exactly once;
    - the ConfigureHyperparametersStage call wired with the three props.

  AlgorithmHyperparametersLane.tsx fixed point:
    - SuggestedValueInput imported;
    - ConfigureHyperparametersStageProps carrying the three props;
    - the r762 suggested-values section inside the stage body.

Each iteration re-reads (accepting any variant), applies the transforms,
writes; the loop stops when a written content survives a hash-verified
read-back AND a bun syntax parse.
"""
import hashlib
import subprocess
from pathlib import Path

ROOT = Path("/home/z/my-project")
TK = ROOT / "pharma-ml-toolkit"
ML = TK / "frontend/src/features/ml/MLPage.tsx"
LANE = TK / "frontend/src/features/ml/AlgorithmHyperparametersLane.tsx"


def read_any(path: Path, tries: int = 25) -> str:
    """Read a path, returning the first parseable read."""
    last_err = None
    for _ in range(tries):
        try:
            return path.read_text(encoding="utf-8")
        except OSError as e:  # the flaky layer raises sometimes too
            last_err = e
    raise SystemExit(f"unreadable: {path}: {last_err}")


def resolve_mlpage(s: str) -> str:
    # corruption fixes (idempotent)
    s = s.replace(
        'const odelParamsText, setModelParamsText] = useState("");',
        'const [modelParamsText, setModelParamsText] = useState("");')
    s = s.replace(
        "const odelParamsError, setModelParamsError] = useState<string | null>(null);",
        "const [modelParamsError, setModelParamsError] = useState<string | null>(null);")
    s = s.replace("}, odelParamsText]);", "}, [modelParamsText]);")
    s = s.replace("}, odelParamsError]);", "}, [modelParamsError]);")

    # hooks restoration (idempotent)
    if "selectedSuggestedParams = useMemo" not in s:
        HOOKS = HOOKS_BLOCK
        anchor = 'const [modelParamsError, setModelParamsError] = useState<string | null>(null);\n'
        assert anchor in s, "MLPage anchor missing"
        s = s.replace(anchor, anchor + HOOKS, 1)

    # props wiring (idempotent)
    if "suggestedParams={selectedSuggestedParams}" not in s:
        old_call = """        <ConfigureHyperparametersStage
          modelParamsText={modelParamsText}
          setModelParamsText={setModelParamsText}
          modelParamsError={modelParamsError}
        />"""
        assert old_call in s, "MLPage stage call missing"
        s = s.replace(old_call, old_call.replace("        />", "          suggestedParams={selectedSuggestedParams}\n          parsedParams={parsedModelParams}\n          writeSuggestedParam={writeSuggestedParam}\n        />"), 1)
    return s


def resolve_lane(s: str) -> str:
    # import (idempotent)
    if 'from "@/components/inputs/SuggestedValueInput"' not in s:
        anchor = 'import { ErrorBanner } from "@/features/ml/MLPageHelperViews";'
        assert anchor in s, "lane import anchor missing"
        s = s.replace(anchor, anchor + '\nimport { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";', 1)

    # props type (idempotent)
    if "suggestedParams" not in s:
        old_type = """type ConfigureHyperparametersStageProps = {
  readonly modelParamsText: string;
  readonly setModelParamsText: (value: string) => void;
  readonly modelParamsError: string | null;
};"""
        assert old_type in s, "lane props type missing"
        s = s.replace(old_type, """type ConfigureHyperparametersStageProps = {
  readonly modelParamsText: string;
  readonly setModelParamsText: (value: string) => void;
  readonly modelParamsError: string | null;
  readonly suggestedParams: Record<string, readonly (number | string)[]>;
  readonly parsedParams: Record<string, unknown>;
  readonly writeSuggestedParam: (name: string, value: number | string | null) => void;
};""")

    # destructure (idempotent)
    if "suggestedParams," not in s:
        old_de = """export function ConfigureHyperparametersStage({
  modelParamsText,
  setModelParamsText,
  modelParamsError,
}: ConfigureHyperparametersStageProps) {"""
        assert old_de in s, "lane destructure missing"
        s = s.replace(old_de, """export function ConfigureHyperparametersStage({
  modelParamsText,
  setModelParamsText,
  modelParamsError,
  suggestedParams,
  parsedParams,
  writeSuggestedParam,
}: ConfigureHyperparametersStageProps) {""")

    # the r762 suggested-values section before the textarea label (idempotent)
    if 'aria-label={hyperparamStrings.suggestedSectionAria}' not in s:
        section = SUGGESTED_SECTION
        anchor = """  return (
    <>
        <Card>
          <CardContent>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                {hyperparamStrings.fieldLabel}
              </span>"""
        assert anchor in s, "lane body anchor missing"
        s = s.replace(anchor, """  return (
    <>
        <Card>
          <CardContent>
""" + section + """            <label className="block text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                {hyperparamStrings.fieldLabel}
              </span>""", 1)
    return s


HOOKS_BLOCK = """
  // r762 — the suggested-values lane state (restored by the r765
  // addendum-2 union: the branch lineage dropped the hooks when it
  // extracted the stage bodies from its pre-r762 base). The rows and
  // the JSON share one source of truth.
  const selectedSuggestedParams = useMemo(() => {
    const entry = catalog.find((item) => item.name === selectedModel);
    return entry?.params ?? {};
  }, [catalog, selectedModel]);
  // the current override object parsed back out of the textarea's own
  // text — the rows and the JSON share this one source of truth. A
  // parse failure here is NOT surfaced (the memo is a view): the
  // submit-time validation owns that error, and a row edit over
  // unmergeable text writes the fresh valid object instead.
  const parsedModelParams = useMemo(() => {
    const trimmed = modelParamsText.trim();
    if (trimmed === "") {
      return {};
    }
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        !Array.isArray(parsed)
      ) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // unparseable mid-typing text: the rows show nothing pinned and
      // the next row edit replaces it (never silently dropped — the
      // submit-time validation would have refused it anyway)
    }
    return {};
  }, [modelParamsText]);
  const writeSuggestedParam = useCallback(
    (name: string, value: number | string | null) => {
      const next: Record<string, number | string> = {};
      for (const [key, existing] of Object.entries(parsedModelParams)) {
        if (typeof existing === "number" || typeof existing === "string") {
          next[key] = existing;
        }
      }
      if (value === null) {
        delete next[name];
      } else {
        next[name] = value;
      }
      // empty object = the registry defaults = the empty textarea (the
      // placeholder's own contract), never a "{}" that reads as pinned
      setModelParamsText(
        Object.keys(next).length === 0 ? "" : JSON.stringify(next),
      );
    },
    [parsedModelParams],
);
"""

SUGGESTED_SECTION = """            {/* r762 — the suggested-values lane over the selected
                model's own catalog `params` block (the registry's
                default search grid): one row per parameter. All-number
                grids ride the shared SuggestedValueInput (the split/CV
                precedent) with min/max mirrored from the grid's own
                data — never invented bounds; grids carrying strings
                (penalty/solver vocabularies) ride a select over the
                registry's own values, because SuggestedValueInput is
                numeric-only by its §6.3 contract. Row edits write the
                complete override object into the textarea below (the
                one submit contract); the raw JSON stays the escape
                hatch. (r765 addendum-2 union: the section moved into
                the extracted lane module with the stage.) */}
            {Object.keys(suggestedParams).length > 0 ? (
              <section
                aria-label={hyperparamStrings.suggestedSectionAria}
                className="mb-4"
              >
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {hyperparamStrings.suggestedTitle}
                </p>
                <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                  {hyperparamStrings.suggestedNote}
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-3">
                  {Object.entries(suggestedParams).map(
                    ([name, values]) => {
                      const numbers = values.filter(
                        (value): value is number => typeof value === "number",
                      );
                      const pinned = parsedParams[name];
                      if (numbers.length === values.length) {
                        const allIntegers = numbers.every(
                          (value) => Number.isInteger(value),
                        );
                        return (
                          <SuggestedValueInput
                            key={name}
                            label={name}
                            explanation={hyperparamStrings.suggestedRowExplanation}
                            value={typeof pinned === "number" ? pinned : null}
                            onChange={(value) =>
                              writeSuggestedParam(name, value)
                            }
                            suggestions={numbers}
                            // the bounds mirror the grid's own data
                            // (min/max of the suggested values) — the
                            // §6.3 rule: no suggestion without its
                            // justification
                            min={Math.min(...numbers)}
                            max={Math.max(...numbers)}
                            integer={allIntegers}
                            defaultValue={numbers[0]}
                          />
                        );
                      }
                      return (
                        <div key={name} className="suggested-value-input">
                          {/* the string-grid rows mirror the
                              SuggestedValueInput's own structure (label
                              + one-line explanation + control) so the
                              two row kinds read as one lane; the
                              SuggestedValueInput itself is numeric-only
                              by its §6.3 contract, so the string
                              vocabulary rides the select over the
                              registry's own values */}
                          <label
                            htmlFor={`hyperparam-${name}`}
                            className="block text-xs font-medium text-[var(--color-foreground)]"
                          >
                            {name}
                          </label>
                          <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                            {hyperparamStrings.suggestedRowExplanation}
                          </p>
                          <select
                            id={`hyperparam-${name}`}
                            className="mt-1 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm text-[var(--color-foreground)]"
                            value={
                              typeof pinned === "number" ||
                              typeof pinned === "string"
                                ? String(pinned)
                                : ""
                            }
                            onChange={(event) => {
                              const picked = event.target.value;
                              if (picked === "") {
                                writeSuggestedParam(name, null);
                                return;
                              }
                              // preserve the grid's own type: the option
                              // value is its string form, the write rides
                              // the original entry
                              const found = values.find(
                                (value) => String(value) === picked,
                              );
                              writeSuggestedParam(name, found ?? null);
                            }}
                          >
                            <option value="">
                              {hyperparamStrings.suggestedUnsetOption}
                            </option>
                            {values.map((value) => (
                              <option key={String(value)} value={String(value)}>
                                {String(value)}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    },
                  )}
                </div>
              </section>
            ) : null}
"""


def fixed_point(ml: str, lane: str) -> bool:
    return (
        'const [modelParamsText, setModelParamsText] = useState("");' in ml
        and "const odelParamsText" not in ml
        and "}, odelParamsText" not in ml
        and "const odelParamsError" not in ml
        and "selectedSuggestedParams = useMemo" in ml
        and ml.count("selectedSuggestedParams = useMemo") == 1
        and "suggestedParams={selectedSuggestedParams}" in ml
        and 'import { SuggestedValueInput } from "@/components/inputs/SuggestedValueInput";' in lane
        and "suggestedParams," in lane
        and 'aria-label={hyperparamStrings.suggestedSectionAria}' in lane
    )


if __name__ == "__main__":
    for i in range(12):
        ml = read_any(ML)
        lane = read_any(LANE)
        ml2 = resolve_mlpage(ml)
        lane2 = resolve_lane(lane)
        if fixed_point(ml2, lane2):
            # hash-verify the write-back
            for target, content in ((ML, ml2), (LANE, lane2)):
                data = content.encode("utf-8")
                target.write_bytes(data)
                want = hashlib.sha256(data).hexdigest()
                ok = False
                for _ in range(40):
                    try:
                        if hashlib.sha256(target.read_bytes()).hexdigest() == want:
                            ok = True
                            break
                    except OSError:
                        continue
                if not ok:
                    raise SystemExit(f"write-back never verified: {target}")
            # the bun parse as the final arbiter
            for target in (ML, LANE):
                r = subprocess.run(
                    ["bun", "-e",
                     f'const t = new Bun.Transpiler({{loader: "tsx"}});'
                     f't.transformSync(await Bun.file({str(target)!r}).text());'
                     f'console.log("PARSE OK");'],
                    capture_output=True, text=True, check=False)
                if "PARSE OK" not in r.stdout:
                    raise SystemExit(f"bun parse failed for {target}:\n{r.stderr[:800]}")
            print(f"FIXED POINT reached at iteration {i+1}: both files written, hash-verified and bun-parsed")
            break
        # not yet at the fixed point — the writes happen next iteration after
        # the transform; write now and loop
        ML.write_bytes(ml2.encode("utf-8"))
        LANE.write_bytes(lane2.encode("utf-8"))
    else:
        raise SystemExit("fixed point not reached in 12 iterations")
