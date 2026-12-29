import { describe, expect, it } from "vitest";

import { DOCX_MIME, buildDocxTable, crc32 } from "@/lib/docx";
import { parseCsv } from "@/lib/tableTools";

describe("docx — browser-side Word table writer", () => {
  it("computes the standard CRC-32 check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("builds a ZIP/OpenXML document with an escaped bordered table", () => {
    const table = parseCsv(
      "name,value\naspirin,120\nx<&>,\"a,b\"\n",
    );
    const bytes = buildDocxTable(table, { title: "Audit <report>" });
    expect(DOCX_MIME).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const text = new TextDecoder("latin1").decode(bytes);
    expect(text).toContain("[Content_Types].xml");
    expect(text).toContain("_rels/.rels");
    expect(text).toContain("word/document.xml");
    expect(text).toContain("PK\u0005\u0006");
    expect(text).toContain("Audit &lt;report&gt;");
    expect(text).toContain("aspirin");
    expect(text).toContain("x&lt;&amp;&gt;");
    expect(text).toContain("a,b");
    expect(text).toContain("<w:b/>");
    expect(text).toContain("<w:tblBorders>");
  });

  it("rejects an empty table", () => {
    expect(() => buildDocxTable({ columns: [], rows: [] })).toThrow(
      /empty table/i,
    );
  });
});
