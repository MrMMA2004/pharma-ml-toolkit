import React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/services/i18n";
import { artifactsApi, type ArtifactView } from "@/services/artifacts/client";
import {
  createPreviewObjectUrl,
  saveDownloadedBlob,
} from "@/services/artifacts/download";

export interface FigureFamilyOption {
  readonly id: string;
  readonly label: string;
}

/**
 * Shared backend-chart lane: picks one chart family, renders it as a
 * real figure artifact through the workspace client, and downloads the
 * exported bytes with the same digest verification every artifact row
 * rides. The caller owns the request payload; the lane never invents
 * data for a family.
 */
export function FigureFamilyLane({
  title,
  description,
  families,
      onRender,
    extraControls,
  }: {
  readonly title: string;
  readonly description?: string;
  readonly families: readonly FigureFamilyOption[];
  readonly onRender: (family: string) => Promise<ArtifactView>;
  readonly extraControls?: (family: string) => React.ReactNode;
}) {
  const [family, setFamily] = useState(families[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [artifact, setArtifact] = useState<ArtifactView | null>(null);
  const [digest, setDigest] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const { t } = useTranslation();
  const strings = t.figureFamilyLane;

  // r754 — the preview URL is adopted through the shared download service
  // (the phase-15/16 invariant: only services/artifacts/download.ts touches
  // the URL factory); the disposer is owned by this lane and paired with
  // every replacement and the unmount.
  const previewDisposeRef = useRef<(() => void) | null>(null);

  const adoptPreview = useCallback((blob: Blob) => {
    previewDisposeRef.current?.();
    const preview = createPreviewObjectUrl(blob);
    previewDisposeRef.current = preview.dispose;
    setPreviewUrl(preview.url);
  }, []);

  const clearPreview = useCallback(() => {
    previewDisposeRef.current?.();
    previewDisposeRef.current = null;
    setPreviewUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      previewDisposeRef.current?.();
    };
  }, []);

  const handleRender = useCallback(async () => {
    if (!family) return;
    setBusy(true);
    setError(null);
    setArtifact(null);
    setDigest(null);
    setDownloadError(null);
    clearPreview();
    try {
      const rendered = await onRender(family);
      setArtifact(rendered);
      try {
        const download = await artifactsApi.download(rendered.artifact_id);
        if (download.blob !== undefined && download.blob !== null) {
          adoptPreview(download.blob);
        }
      } catch {
        // preview is optional; a failed byte fetch must not hide the artifact
      }
    } catch (renderError) {
      setError(renderError instanceof Error ? renderError.message : String(renderError));
    } finally {
      setBusy(false);
    }
  }, [family, onRender, adoptPreview, clearPreview]);

  const handleRenderAll = useCallback(async () => {
    if (families.length === 0) return;
    setBusy(true);
    setError(null);
    setArtifact(null);
    setDigest(null);
    setDownloadError(null);
    clearPreview();
    const rendered: ArtifactView[] = [];
    try {
      for (const option of families) {
        const art = await onRender(option.id);
        rendered.push(art);
      }
      const last = rendered[rendered.length - 1];
      if (last !== undefined) {
        setArtifact(last);
        try {
          const download = await artifactsApi.download(last.artifact_id);
          if (download.blob !== undefined && download.blob !== null) {
            adoptPreview(download.blob);
          }
        } catch {
          // preview is optional
        }
      }
    } catch (renderError) {
      setError(renderError instanceof Error ? renderError.message : String(renderError));
    } finally {
      setBusy(false);
    }
  }, [families, onRender, adoptPreview, clearPreview]);

  const handleDownload = useCallback(async () => {
    if (artifact === null) return;
    setDownloadError(null);
    try {
      const download = await artifactsApi.download(artifact.artifact_id);
      if (download.digest_verified === true) {
        setDigest(`${strings.digestVerified}: ${download.actual_sha256?.slice(0, 16) ?? ""}…`);
      } else if (download.digest_verified === null) {
        setDigest(
          "downloaded; local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
        );
      } else {
        setDigest(
          "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
        );
      }
      await saveDownloadedBlob(download, download.filename, artifact);
    } catch (downloadFailure) {
      setDownloadError(
        downloadFailure instanceof Error
          ? downloadFailure.message
          : String(downloadFailure),
      );
    }
  }, [artifact]);

  return (
    <div
      className="mt-4 rounded-lg border border-[var(--color-border)] p-4"
      data-testid="figure-family-lane"
    >
      <p className="text-sm font-medium text-[var(--color-foreground)]">{title}</p>
      {description !== undefined ? (
        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">{description}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="mb-1 block text-xs text-[var(--color-muted-foreground)]">
            Chart family
          </span>
          <select
            aria-label={`${title} chart family`}
            value={family}
            onChange={(event) => setFamily(event.target.value)}
            className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 text-sm"
          >
            {families.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button size="sm" onClick={() => void handleRender()} disabled={busy || !family}>
          {busy ? strings.rendering : strings.renderButton}
        </Button>
        {families.length > 1 ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleRenderAll()}
            disabled={busy}
          >
            {busy ? strings.rendering : strings.renderAllButton}
          </Button>
        ) : null}
      </div>
      {error !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]" role="alert">
          {error}
        </p>
      ) : null}
      {extraControls !== undefined ? extraControls(family) : null}
      {previewUrl !== null ? (
        <img
          src={previewUrl}
          alt={artifact?.filename ?? "rendered figure"}
          className="mt-3 max-h-64 rounded-md border border-[var(--color-border)]"
        />
      ) : null}
      {artifact !== null ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--color-foreground)]">
              {artifact.filename}
            </p>
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              {artifact.kind} · {artifact.content_type} ·{" "}
              {(artifact.size_bytes / 1024).toFixed(1)} KiB · sha256{" "}
              {artifact.sha256.slice(0, 16)}…
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void handleDownload()}>
              {strings.downloadButton}
            </Button>
            {digest !== null ? (
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                {digest}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      {downloadError !== null ? (
        <p className="mt-2 text-xs text-[var(--color-destructive)]" role="alert">
          {downloadError}
        </p>
      ) : null}
    </div>
  );
}
