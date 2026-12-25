"""ringspy — name the test that kills the observability ring."""
import logging
import sys

sys.path.insert(0, "/home/z/my-project/pharma-ml-toolkit/src")


def pytest_runtest_teardown(item, nextitem):
    try:
        from pharmaml.api.observability import recent_log_ring
        ring = recent_log_ring()
        alive = any(h is ring for h in logging.getLogger("pharmaml").handlers)
        logging.getLogger("pharmaml.api.ringspy_probe").warning("probe")
        recs = [
            r for r in ring.recent()
            if r["logger"] == "pharmaml.api.ringspy_probe"
        ]
        if not recs or not alive:
            print(
                f"\nRINGSPY: ring DEAD after {item.nodeid} "
                f"(handler-attached={alive}, probe-records={len(recs)})\n",
                flush=True,
            )
    except Exception as exc:
        print(f"\nRINGSPY: probe error {exc!r}\n", flush=True)
