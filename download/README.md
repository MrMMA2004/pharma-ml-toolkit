Here are all the generated files.

`pharma-ml-toolkit-v<version>.zip` is the versioned source archive for the
version in `pharma-ml-toolkit/VERSION`. The root page check requires that exact
file name. Two producers write a file with this name, and they do not build the
same bytes:

- `.github/workflows/release.yml` attaches the archive built by
  `pharma-ml-toolkit/tools/build_source_archive.py`. It holds the tracked files
  only.
- The copy committed here comes from `pharma-ml-toolkit/tools/build_zip.py`, a
  working-tree snapshot with its own leak and CRC checks.

Both are source archives, and both name the version they hold. Compare the
SHA-256 in the release record before you treat one as the other.

This directory holds no screenshots any more. Round captures live in
`pharma-ml-toolkit/docs/gui/screenshots/`, where the page check reads them; the
older web-console screenshots were removed in round 461.
