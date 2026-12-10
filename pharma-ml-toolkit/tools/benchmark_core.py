"""Print timings for a few core operations (informational, not a gate)."""

from __future__ import annotations

import time

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier


def main() -> None:
    rng = np.random.default_rng(0)
    X = rng.normal(size=(2000, 20))
    y = (X[:, 0] > 0).astype(int)
    df = pd.DataFrame(X, columns=[f"f{i}" for i in range(20)])

    t = time.perf_counter()
    df.describe()
    print(f"pandas describe 2000x20: {time.perf_counter() - t:.4f}s")

    t = time.perf_counter()
    RandomForestClassifier(n_estimators=50, random_state=0).fit(X, y)
    print(f"rf fit 2000x20: {time.perf_counter() - t:.4f}s")


if __name__ == "__main__":
    main()
