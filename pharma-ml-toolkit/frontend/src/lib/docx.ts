/**
 * Browser-side Word (.docx) table writer for the desktop Table tools
 * panel — the installable Windows GUI's client-only twin of the legacy
 * Studio utilities' `export_docx` (python-docx on the backend).
 *
 * The output is a real OpenXML package: a stored (uncompressed) ZIP
 * container holding [Content_Types].xml, _rels/.rels and
 * word/document.xml with an explicitly bordered table and a bold
 * header row. Nothing leaves the webview and no dependency is added.
 */

import type { CsvTable } from "@/lib/tableTools";

export const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

export function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
  if (crcTable !== null) return crcTable;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  crcTable = table;
  return table;
}

/** Standard IEEE 802.3 CRC-32 over the byte array. */
export function crc32(bytes: Uint8Array): number {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    const index = (crc ^ (bytes[i] ?? 0)) & 0xff;
    crc = (table[index] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

function u16(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}

function u32(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

/** Build a stored (method 0) ZIP archive from named byte entries. */
function buildStoredZip(entries: readonly ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  // Fixed DOS timestamp (2026-12-29 00:00) keeps output deterministic.
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 29;
  const dosTime = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const local = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(local.buffer);
    u32(localView, 0, 0x04034b50);
    u16(localView, 4, 20);
    u16(localView, 6, 0);
    u16(localView, 8, 0);
    u16(localView, 10, dosTime);
    u16(localView, 12, dosDate);
    u32(localView, 14, crc);
    u32(localView, 18, size);
    u32(localView, 22, size);
    u16(localView, 26, nameBytes.length);
    u16(localView, 28, 0);
    local.set(nameBytes, 30);
    chunks.push(local, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    u32(centralView, 0, 0x02014b50);
    u16(centralView, 4, 20);
    u16(centralView, 6, 20);
    u16(centralView, 8, 0);
    u16(centralView, 10, 0);
    u16(centralView, 12, dosTime);
    u16(centralView, 14, dosDate);
    u32(centralView, 16, crc);
    u32(centralView, 20, size);
    u32(centralView, 24, size);
    u16(centralView, 28, nameBytes.length);
    u16(centralView, 30, 0);
    u16(centralView, 32, 0);
    u16(centralView, 34, 0);
    u16(centralView, 36, 0);
    u32(centralView, 38, 0);
    u32(centralView, 42, offset);
    centralHeader.set(nameBytes, 46);
    central.push(centralHeader);

    offset += local.length + entry.data.length;
  }

  let centralSize = 0;
  for (const header of central) centralSize += header.length;

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  u32(endView, 0, 0x06054b50);
  u16(endView, 4, 0);
  u16(endView, 6, 0);
  u16(endView, 8, entries.length);
  u16(endView, 10, entries.length);
  u32(endView, 12, centralSize);
  u32(endView, 16, offset);
  u16(endView, 20, 0);

  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of [...chunks, ...central, end]) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

function cellXml(text: string, bold: boolean, header: boolean): string {
  const shading = header
    ? '<w:shd w:val="clear" w:color="auto" w:fill="D9E2E8"/>'
    : "";
  const runProps = bold ? "<w:rPr><w:b/></w:rPr>" : "";
  return (
    `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${shading}</w:tcPr>` +
    `<w:p><w:r>${runProps}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p></w:tc>`
  );
}

function documentXml(table: CsvTable, title: string | undefined): string {
  const borders =
    "<w:tblBorders>" +
    ["top", "left", "bottom", "right", "insideH", "insideV"]
      .map(
        (side) =>
          `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`,
      )
      .join("") +
    "</w:tblBorders>";
  const titleXml =
    title !== undefined && title.trim() !== ""
      ? `<w:p><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t xml:space="preserve">${escapeXml(
          title,
        )}</w:t></w:r></w:p>`
      : "";
  const headerRow =
    "<w:tr><w:trPr><w:tblHeader/></w:trPr>" +
    table.columns.map((name) => cellXml(name, true, true)).join("") +
    "</w:tr>";
  const bodyRows = table.rows
    .map(
      (row) =>
        "<w:tr>" +
        table.columns
          .map((_, col) => cellXml(row[col] ?? "", false, false))
          .join("") +
        "</w:tr>",
    )
    .join("");
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="${W_NS}"><w:body>` +
    titleXml +
    `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/>${borders}</w:tblPr>` +
    headerRow +
    bodyRows +
    `</w:tbl></w:body></w:document>`
  );
}

/**
 * Build a Word .docx document from a table: an optional bold title
 * paragraph followed by a bordered grid table with a bold header row.
 */
export function buildDocxTable(
  table: CsvTable,
  options: { readonly title?: string } = {},
): Uint8Array {
  if (table.columns.length === 0) {
    throw new Error("Cannot build a Word table from an empty table.");
  }
  const encoder = new TextEncoder();
  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;
  const rels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;
  return buildStoredZip([
    {
      name: "[Content_Types].xml",
      data: encoder.encode(contentTypes),
    },
    { name: "_rels/.rels", data: encoder.encode(rels) },
    {
      name: "word/document.xml",
      data: encoder.encode(documentXml(table, options.title)),
    },
  ]);
}
