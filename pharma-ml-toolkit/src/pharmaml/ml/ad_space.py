"""The AD feature space (part30 Phase 4) — model space vs AD space.

The reported defect: a QSAR model trained on 1000 features hits the
AD surface's own 50-feature cap — a blanket model-level blocker that
refused the whole analysis even though the distance / leverage
geometry itself never needed the cap (it was a raw-paste-lane request
guard that leaked into the model-backed routes).

The fix's shape (the master prompt's contract):

* **separation** — the predictive model keeps its full original
  ordered feature matrix (``X_train`` with every column, untouched);
  the AD methods run in a *reproducible AD feature space*: the full
  space when it fits the method cap, a user-selected feature subset,
  or a PCA projection;
* **leakage safety** — the projection is FITTED ON TRAINING ROWS
  ONLY (the scaler's mean/std and the PCA components come from
  ``X_train`` alone) and the SAME fitted transform is applied to
  training and query rows; a query row's projection never depends
  on the other query rows;
* **persistence** — :meth:`AdSpaceModel.describe` carries the whole
  contract: exact source columns/order, the transformation kind, the
  fitted parameters, the training-dataset identity/digest, the method
  cap and the fitted-on-training-only statement;
* **per-method caps** — :data:`AD_METHOD_CAP` is the *subset* lane's
  selection bound (the paste lane keeps its own request guard); the
  model-backed lanes accept the model's own width whatever it is.

Examples
--------
>>> import numpy as np, pandas as pd
>>> rng = np.random.default_rng(0)
>>> train = pd.DataFrame(rng.normal(size=(30, 6)),
...                      columns=[f"f{i}" for i in range(6)])
>>> ad = fit_ad_space(train, None)              # 6 <= cap: full space
>>> ad.kind, ad.ad_dimension
('full', 6)
>>> ad.transform(train).shape
(30, 6)

A subset keeps the caller's exact ordered selection:

>>> ad = fit_ad_space(train, AdSpaceSpec(kind="subset", features=["f3", "f0"]))
>>> out = ad.transform(train.head(2))
>>> out.shape
(2, 2)
>>> np.testing.assert_allclose(out, train.head(2)[["f3", "f0"]].to_numpy())

A PCA projection is fitted on the training rows only:

>>> wide = pd.DataFrame(rng.normal(size=(40, 100)),
...                     columns=[f"c{i}" for i in range(100)])
>>> ad = fit_ad_space(wide, None)               # 100 > cap: auto PCA
>>> ad.kind, ad.ad_dimension, len(ad.explained_variance)
('pca', 20, 20)
>>> ad.fitted_mean.shape, ad.components.shape
((100,), (20, 100))

Error contracts (the house style):

>>> fit_ad_space(train, AdSpaceSpec(kind="subset", features=["f0", "ghost"]))
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: the subset selects feature(s) ['ghost'] which are not among the training columns f0..f5
>>> fit_ad_space(train, AdSpaceSpec(kind="subset", features=["f0", "f0"]))
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: the subset selection carries duplicate feature names: ['f0', 'f0']
>>> bad = train.copy(); bad.iloc[0, 0] = np.nan
>>> fit_ad_space(train, None).transform(bad)
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: the query frame carries 1 NaN value(s) — the AD space needs finite descriptors
>>> reordered = train[list(reversed(train.columns))]
>>> fit_ad_space(train, None).transform(reordered)
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: the query columns do not match the AD space's source schema exactly — align the column order to the training descriptors (got ['f5', 'f4', 'f3'], expected ['f0', 'f1', 'f2'])
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError

#: The subset lane's selection bound — the explicit *method-level*
#: constraint (the paste lane carries its own request guard; the
#: model-backed lanes accept the model's own width whatever it is).
AD_METHOD_CAP = 50

#: The auto-PCA default component count (bounded by rows, features
#: and the method cap at fit time).
_AUTO_PCA_COMPONENTS = 20


@dataclass(slots=True)
class AdSpaceSpec:
    """The caller's requested AD representation.

    ``kind='full'`` — the identity: the whole training descriptor
    space (allowed only within the method cap — the honest engine
    answer for wide frames is a projection, never a silent
    truncation).

    ``kind='subset'`` — a user-selected feature subset up to
    :data:`AD_METHOD_CAP` columns, in the caller's exact order.

    ``kind='pca'`` — an unsupervised PCA projection of the
    *standardised* training matrix, fitted on training rows only.

    (``kind='auto'`` never reaches here: the routes resolve it to
    full/PCA before the fit; :func:`fit_ad_space` resolves a ``None``
    spec the same way.)
    """

    kind: str = "full"
    features: list[str] | None = None
    n_components: int | None = None


@dataclass(slots=True)
class AdSpaceModel:
    """The FITTED AD space — immutable, self-describing, row-local.

    Attributes
    ----------
    kind:
        ``'full'`` | ``'subset'`` | ``'pca'``.
    n_source_features:
        The MODEL feature space's width (the untouched original).
    ad_dimension:
        The AD feature space's dimension (the projected width).
    feature_names:
        The exact source schema (column names in the exact training
        order — the persistence contract's "exact columns/order").
    selected_features:
        The ordered subset selection (``None`` unless subset).
    n_components:
        The PCA component count (``None`` unless PCA).
    fitted_mean / fitted_scale:
        The standardisation parameters — TRAINING rows only.
    components / explained_variance:
        The PCA components and per-component explained-variance ratio
        (training rows only; standardised basis).
    dataset_id / training_digest:
        The training-dataset identity and a SHA-256 over the training
        matrix bytes — the persistence contract's provenance pair.
    """

    kind: str
    n_source_features: int
    ad_dimension: int
    feature_names: list[str]
    selected_features: list[str] | None = None
    n_components: int | None = None
    fitted_mean: np.ndarray | None = None
    fitted_scale: np.ndarray | None = None
    components: np.ndarray | None = None
    explained_variance: list[float] | None = None
    dataset_id: str | None = None
    training_digest: str | None = None

    # ---------------------------------------------------------- transform
    def transform(self, X: pd.DataFrame | np.ndarray) -> np.ndarray:
        """Project query rows through the SAME fitted transform.

        A ``DataFrame`` must carry the exact source schema (same
        columns, same order); an array must carry the exact source
        width (positional). Non-finite values are refused. The result
        is row-local: each query row's projection depends on that
        row alone (and the frozen fit) — never on the other rows.
        """
        if isinstance(X, pd.DataFrame):
            if not X.columns.is_unique:
                raise DataValidationError(
                    "the query frame carries duplicate feature names; "
                    "columns must be unique"
                )
            if list(X.columns) != self.feature_names:
                got = [str(c) for c in list(X.columns)[:3]]
                want = [str(c) for c in self.feature_names[:3]]
                raise DataValidationError(
                    "the query columns do not match the AD space's source "
                    "schema exactly — align the column order to the "
                    f"training descriptors (got {got}, expected {want})"
                )
            try:
                matrix = X.to_numpy(dtype=float)
            except (TypeError, ValueError) as exc:
                raise DataValidationError(
                    f"the query frame is not numeric: {exc}"
                ) from exc
        else:
            try:
                matrix = np.asarray(X, dtype=float)
            except (TypeError, ValueError) as exc:
                raise DataValidationError(
                    f"the query matrix must be numeric: {exc}"
                ) from exc
            if matrix.ndim != 2:
                raise DataValidationError(
                    "the query matrix must be 2-D rows x features, got "
                    f"shape {matrix.shape}"
                )
            if matrix.shape[1] != self.n_source_features:
                raise DataValidationError(
                    f"the query matrix has {matrix.shape[1]} feature(s) "
                    f"but the AD space's source schema has "
                    f"{self.n_source_features} — they must match"
                )
        if matrix.shape[0] == 0:
            raise DataValidationError(
                "the query carries zero rows — nothing to project"
            )
        n_nan = int(np.isnan(matrix).sum())
        if n_nan:
            raise DataValidationError(
                f"the query frame carries {n_nan} NaN value(s) — the AD "
                "space needs finite descriptors"
            )
        n_inf = int(np.isinf(matrix).sum())
        if n_inf:
            raise DataValidationError(
                f"the query frame carries {n_inf} infinite value(s) — the "
                "AD space needs finite descriptors"
            )
        if self.kind == "subset":
            # positional selection of the caller's ordered subset — the
            # fitted-selection narrow first (an unfitted space refuses
            # with the typed error instead of a None dereference)
            selected = self.selected_features
            names = self.feature_names
            if selected is None or names is None:
                raise DataValidationError(
                    "the subset AD space is not fitted — the ordered "
                    "feature selection is missing"
                )
            index = [names.index(f) for f in selected]
            return matrix[:, index]
        if self.kind == "pca":
            mean = self.fitted_mean
            scale = self.fitted_scale
            components = self.components
            if mean is None or scale is None or components is None:
                raise DataValidationError(
                    "the PCA AD space is not fitted — the projection "
                    "parameters are missing"
                )
            scaled = (matrix - mean) / scale
            return scaled @ components.T
        return matrix

    # ----------------------------------------------------------- describe
    def describe(self) -> dict[str, Any]:
        """The persistence block — the whole AD-space contract."""
        return {
            "kind": self.kind,
            "n_source_features": self.n_source_features,
            "ad_dimension": self.ad_dimension,
            "feature_names": list(self.feature_names),
            "selected_features": (
                list(self.selected_features)
                if self.selected_features is not None else None
            ),
            "n_components": self.n_components,
            "explained_variance": (
                [float(v) for v in self.explained_variance]
                if self.explained_variance is not None else None
            ),
            "dataset_id": self.dataset_id,
            "training_digest": self.training_digest,
            "fitted_on": "training rows only",
            "method_cap": AD_METHOD_CAP,
            "projection": (
                "identity (the full standardized descriptor space)"
                if self.kind == "full"
                else "column selection (the caller's ordered subset)"
                if self.kind == "subset"
                else "PCA projection of the standardized training matrix"
            ),
            "limitations": self.limitations(),
        }

    def limitations(self) -> list[str]:
        """The honest method notes the UI renders verbatim."""
        if self.kind == "full":
            return [
                (
                    "the AD space equals the model's full feature space "
                    f"({self.n_source_features} descriptors)"
                )
            ]
        if self.kind == "subset":
            return [
                (
                    f"the distance geometry sees {self.ad_dimension} of "
                    f"{self.n_source_features} descriptors — the subset is "
                    "the caller's ordered selection, not a model change"
                )
            ]
        return [
            (
                "the AD space is a linear PCA projection of the "
                f"standardized training matrix ({self.ad_dimension} of "
                f"{self.n_source_features} descriptors)"
            ),
            (
                "PCA captures the dominant training variance; structure the "
                "descriptors miss is invisible to the distance geometry"
            ),
            (
                "the model's own predictions never pass through this "
                "projection — they stay in the full feature space"
            ),
        ]


def _training_digest(train: np.ndarray) -> str:
    return hashlib.sha256(
        np.ascontiguousarray(train, dtype=float).tobytes()
    ).hexdigest()


def fit_ad_space(
    X_train: pd.DataFrame | np.ndarray,
    spec: AdSpaceSpec | None = None,
    *,
    dataset_id: str | None = None,
    training_digest: str | None = None,
) -> AdSpaceModel:
    """Fit the AD representation on TRAINING ROWS ONLY.

    A ``None`` spec (the routes' ``auto``) resolves to the full space
    when the width fits :data:`AD_METHOD_CAP`, else a PCA projection
    with :data:`_AUTO_PCA_COMPONENTS` components (bounded by rows and
    the cap). The scaler's mean/std and the PCA components are fitted
    from ``X_train`` alone — the leakage-safety rule — and every
    later :meth:`AdSpaceModel.transform` reuses the frozen fit.
    """
    if isinstance(X_train, pd.DataFrame):
        if not X_train.columns.is_unique:
            raise DataValidationError(
                "X_train carries duplicate feature names; columns must "
                "be unique"
            )
        names = [str(col) for col in X_train.columns]
        try:
            train = X_train.to_numpy(dtype=float)
        except (TypeError, ValueError) as exc:
            raise DataValidationError(
                f"X_train is not numeric: {exc}"
            ) from exc
    else:
        train = np.asarray(X_train, dtype=float)
        names = [f"f{i}" for i in range(train.shape[1])]
    if train.ndim != 2 or train.shape[1] == 0:
        raise DataValidationError(
            "X_train must be a 2-D matrix with at least one feature column"
        )
    if not np.isfinite(train).all():
        raise DataValidationError(
            "X_train carries non-finite values — the AD space needs "
            "finite training descriptors"
        )
    n_rows, n_features = train.shape
    digest = training_digest or _training_digest(train)

    kind = spec.kind if spec is not None else "auto"
    if kind == "auto":
        kind = "full" if n_features <= AD_METHOD_CAP else "pca"
    if kind not in ("full", "subset", "pca"):
        raise DataValidationError(
            f"the AD space kind must be full/subset/pca (auto resolves "
            f"at fit time), got {kind!r}"
        )
    if kind == "full":
        if n_features > AD_METHOD_CAP:
            raise DataValidationError(
                f"the full AD space holds {n_features} features but the "
                f"method cap is {AD_METHOD_CAP} — select a subset or a "
                "PCA projection"
            )
        return AdSpaceModel(
            kind="full",
            n_source_features=n_features,
            ad_dimension=n_features,
            feature_names=names,
            dataset_id=dataset_id,
            training_digest=digest,
        )
    if kind == "subset":
        # the honest guard: kind "subset" only arises from a spec, so a
        # missing spec here is the unfitted-selection contract refusing
        # with the typed error (never a None dereference)
        if spec is None:
            raise DataValidationError(
                "the subset AD space needs a feature-selection spec "
                "(spec.features)"
            )
        if not spec.features:
            raise DataValidationError(
                "the subset AD space needs a non-empty ordered features "
                "selection"
            )
        seen: set[str] = set()
        duplicates = []
        for name in spec.features:
            if name in seen and name not in duplicates:
                duplicates.append(name)
            seen.add(name)
        if duplicates:
            raise DataValidationError(
                "the subset selection carries duplicate feature names: "
                f"{spec.features}"
            )
        unknown = [name for name in spec.features if name not in names]
        if unknown:
            raise DataValidationError(
                f"the subset selects feature(s) {unknown} which are not "
                f"among the training columns {names[0]}..{names[-1]}"
            )
        if len(spec.features) > AD_METHOD_CAP:
            raise DataValidationError(
                f"the subset selects {len(spec.features)} features but "
                f"the method cap is {AD_METHOD_CAP}"
            )
        return AdSpaceModel(
            kind="subset",
            n_source_features=n_features,
            ad_dimension=len(spec.features),
            feature_names=names,
            selected_features=list(spec.features),
            dataset_id=dataset_id,
            training_digest=digest,
        )

    # kind == "pca" — fitted on training rows only; a projection needs
    # at least two rows to have a direction to project onto (the full
    # space is the identity and carries no row minimum of its own —
    # the downstream methods keep their own k+1 / p+2 floors)
    if n_rows < 2:
        raise DataValidationError(
            "the PCA AD space needs at least 2 training rows to define a "
            "projection"
        )
    n_components = spec.n_components if spec is not None else None
    if n_components is None:
        n_components = min(_AUTO_PCA_COMPONENTS, n_rows, n_features)
    if (
        not isinstance(n_components, (int, np.integer))
        or isinstance(n_components, bool)
        or n_components < 1
        or n_components > min(n_rows, n_features)
    ):
        raise DataValidationError(
            f"n_components must be an integer in 1..min(rows={n_rows}, "
            f"features={n_features}), got {n_components!r}"
        )
    mean = train.mean(axis=0)
    scale = train.std(axis=0, ddof=0)
    scale[scale == 0.0] = 1.0
    scaled = (train - mean) / scale
    # centred SVD of the training matrix (the deterministic basis;
    # the U factor is unused — only the right singular vectors ride)
    centred = scaled - scaled.mean(axis=0)
    _u, s, vt = np.linalg.svd(centred, full_matrices=False)
    components = vt[:n_components]
    eigenvalues = (s**2)[:n_components]
    total = float((s**2).sum())
    variance = [
        float(v / total) if total > 0.0 else 0.0 for v in eigenvalues
    ]
    return AdSpaceModel(
        kind="pca",
        n_source_features=n_features,
        ad_dimension=int(n_components),
        feature_names=names,
        n_components=int(n_components),
        fitted_mean=mean,
        fitted_scale=scale,
        components=components,
        explained_variance=variance,
        dataset_id=dataset_id,
        training_digest=digest,
    )
