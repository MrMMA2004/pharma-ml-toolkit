# Profiling Guide

1. Record CPU cores, RAM, GPU memory, workload, input size, seed.
2. Baseline time and peak memory with bounded input.
3. Use cProfile / tracemalloc or frontend profiler; find top hot spot.
4. Change one factor; re-run identical workload.
5. Verify scientific outputs and focused tests unchanged.
6. Report numbers, command, hardware, and caveats; no unmeasured speedup claims.
