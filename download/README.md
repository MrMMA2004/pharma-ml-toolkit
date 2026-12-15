Here are all the generated files.

`pharma-ml-toolkit-v<version>.zip` is the versioned source archive for the
version in `pharma-ml-toolkit/VERSION`. The root page check requires that exact
file name, and `.github/workflows/release.yml` builds the same archive with
`pharma-ml-toolkit/tools/build_source_archive.py` and attaches it to the
release. The archive holds the tracked files under the toolkit root and skips
`download/`, `dist-archive/` and `dist/`, so it never contains a copy of
itself.

The rest of this directory holds screenshots from earlier rounds. They are
record-level evidence for those rounds, not files the page shows.
