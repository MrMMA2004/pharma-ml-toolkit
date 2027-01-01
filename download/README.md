Here are all the generated files.

The screenshots in this directory are round evidence. They stay here:
`pharma-ml-toolkit/tools/build_zip.py` records that `scratch/`, `download/` and
`dist-archive/` are "kept on disk and in git; excluded from RELEASE ZIPS only",
and `pharma-ml-toolkit/tests/test_repository_hygiene.py` pins the canonical copy
of several of them. Do not delete one to save space. The page never reads this
directory; it reads `pharma-ml-toolkit/docs/gui/screenshots/` only.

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
