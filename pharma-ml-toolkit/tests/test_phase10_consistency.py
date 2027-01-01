"""part27 Phase 10 — the evaluation-surface consistency guards.

The Phase-10 completion rests on ONE shared layer serving BOTH
workspaces (ML and DL ride the same ``EvaluationCharts``); these
guards pin the invariants so the phase's rules hold by construction:

* both workspaces' evaluation surfaces import the shared
  ``EvaluationCharts`` (a forked copy in either workspace is a
  regression — the hover rule, the inspector, the picker would
  silently stop applying to one workspace);
* the shared ``ParityChart`` carries exactly the Actual/Predicted
  hover pair (source-level: the template prints only the two values,
  and the customdata builder emits the pair);
* the point-click inspector consumes the real depiction route through
  the chemistry client (the structure lane) and carries the explicit
  unavailable states;
* the keyboard sample picker rides the shared chart-chrome branch
  (both locales carry the keys).
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "frontend" / "src"


def _read(relative: str) -> str:
    return (FRONTEND / relative).read_text(encoding="utf-8")


class TestSharedLayerInheritance:
    def test_the_ml_workspace_rides_the_shared_evaluation_layer(self):
        ml_page = _read("features/ml/MLPage.tsx")
        assert "EvaluationCharts" in ml_page, (
            "the ML workspace left the shared evaluation layer"
        )

    def test_the_dl_workspace_rides_the_shared_evaluation_layer(self):
        dl_page = _read("features/dl/DLPage.tsx")
        assert "EvaluationCharts" in dl_page, (
            "the DL workspace left the shared evaluation layer — the "
            "Phase-10 rules would silently stop applying there"
        )


class TestTheHoverRule:
    def test_the_parity_hover_is_exactly_the_two_values(self):
        parity = _read("components/evaluation/ParityChart.tsx")
        # the template prints exactly the actual/predicted pair
        assert "actual %{customdata[0]" in parity
        assert "predicted %{customdata[1]" in parity
        # and nothing else: no row identity, no residual, no SMILES
        # ever rides the hover (the spec's own restriction)
        assert "row %{" not in parity
        assert "residual %{" not in parity
        assert "smiles" not in parity.replace(
            "readonly smiles: string | null;", ""
        )

    def test_the_customdata_builder_emits_the_pair_only(self):
        parity = _read("components/evaluation/ParityChart.tsx")
        assert "rows.map((row) => [row.actual, row.predicted])" in parity


class TestTheInspectorStructureLane:
    def test_the_inspector_consumes_the_real_depiction_route(self):
        inspector = _read("components/evaluation/EvalRowInspector.tsx")
        assert "structureSvg" in inspector, (
            "the inspector left the real RDKit depiction route"
        )
        # the explicit unavailable states
        assert "no SMILES carried by this dataset" in inspector
        assert "structure unavailable" in inspector
        assert "depicting the 2D structure" in inspector
        # the textual alternative to the molecular drawing
        assert "textual alternative" in inspector

    def test_the_inspector_is_the_compact_modal(self):
        inspector = _read("components/evaluation/EvalRowInspector.tsx")
        # the native dialog (compact, never fullscreen): the browser's
        # own modal semantics where available, the open-attribute lane
        # where not
        assert "<dialog" in inspector
        assert "showModal" in inspector
        assert "Escape" in inspector
        assert 'aria-labelledby="eval-row-inspector-title"' in inspector


class TestTheKeyboardPicker:
    def test_the_picker_rides_the_shared_chrome_branch(self):
        charts = _read("components/evaluation/EvaluationCharts.tsx")
        assert "chartChrome.samplePickerTitle" in charts
        assert "chartChrome.samplePickerRowTemplate" in charts
        en = _read("services/i18n/en.ts")
        fa = _read("services/i18n/fa.ts")
        assert "samplePickerTitle" in en
        assert "samplePickerTitle" in fa
        assert "samplePickerRowTemplate" in en
        assert "samplePickerRowTemplate" in fa

class TestTheShapHonestOmission:
    """The Phase-10 rule: SHAP figures are omitted with an honest
    explanation when unsupported — the shapScope mirror + the refusal
    message, never a silent fallback."""

    def test_the_scope_mirror_and_refusal_states_exist(self):
        scope = _read("components/explainability/shapScope.ts")
        assert "SHAP_SUPPORTED_SCOPE" in scope
        assert "shapSupportedForModel" in scope
        # the honest omission's own vocabulary
        assert "refused" in scope
        assert "never a silent" in scope or "never fire" in scope.lower() or (
            "never firing the doomed" in scope
        )

    def test_the_explainability_lane_pins_the_support_gate(self):
        lane = _read("features/ml/ResultExplainabilityLane.tsx")
        assert "shapSupportedForModel" in lane
        assert "shapRefusalMessage" in lane
