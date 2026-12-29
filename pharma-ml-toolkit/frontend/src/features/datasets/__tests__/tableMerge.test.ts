import { describe, expect, it } from "vitest";
import {
  encodeCsv,
  mergeDelimitedTables,
  parseDelimitedTable,
  splitDelimitedTable,
} from "../tableMerge";

describe("dataset table utilities", () => {
  it("parses quoted delimiters, escaped quotes, and embedded newlines", () => {
    const table = parseDelimitedTable(
      'id,name,note\r\n1,"A, B","line one\nline two"\r\n2,"He said ""yes""",ok\r\n',
    );
    expect(table.columns).toEqual(["id", "name", "note"]);
    expect(table.rows).toEqual([
      ["1", "A, B", "line one\nline two"],
      ["2", 'He said "yes"', "ok"],
    ]);
  });

  it("detects tab-separated input and preserves text identifiers", () => {
    const table = parseDelimitedTable("id\tvalue\n0012\t4.5\n", "\t");
    expect(table.rows[0]).toEqual(["0012", "4.5"]);
  });

  it("merges row-wise with first-seen union columns and blank missing values", () => {
    const merged = mergeDelimitedTables([
      parseDelimitedTable("SMILES,activity\nCCO,5.2\n"),
      parseDelimitedTable("activity,batch\n6.1,A\n"),
      parseDelimitedTable("SMILES,batch\nCCN,B\n"),
    ]);
    expect(merged.columns).toEqual(["SMILES", "activity", "batch"]);
    expect(merged.rows).toEqual([
      ["CCO", "5.2", ""],
      ["", "6.1", "A"],
      ["CCN", "", "B"],
    ]);
    expect(encodeCsv(merged)).toContain("CCO,5.2,");
  });

  it("rejects empty or duplicate headers and inconsistent row widths", () => {
    expect(() => parseDelimitedTable(",value\n1,2\n")).toThrow(/headers must not be empty/i);
    expect(() => parseDelimitedTable("id,id\n1,2\n")).toThrow(/headers must be unique/i);
    expect(() => parseDelimitedTable("id,value\n1\n")).toThrow(/expected 2/i);
  });

  it("rejects unterminated quoted fields", () => {
    expect(() => parseDelimitedTable('id,name\n1,"broken\n')).toThrow(/unterminated/i);
  });

  it("rejects quotes embedded in an unquoted field", () => {
    expect(() => parseDelimitedTable('id,name\\n1,bad"quote\\n')).toThrow(/unexpected quote/i);
  });

  it("splits without losing order or repeating data rows", () => {
    const table = parseDelimitedTable("id,value\n1,a\n2,b\n3,c\n4,d\n5,e\n");
    const parts = splitDelimitedTable(table, 2);
    expect(parts.map((part) => part.rows.length)).toEqual([2, 2, 1]);
    expect(parts.every((part) => part.columns === table.columns)).toBe(true);
    expect(parts.flatMap((part) => part.rows)).toEqual(table.rows);
  });

  it("rejects invalid split sizes and fewer than two merge inputs", () => {
    const table = parseDelimitedTable("id,value\n1,a\n");
    expect(() => splitDelimitedTable(table, 0)).toThrow(/positive integer/i);
    expect(() => mergeDelimitedTables([table])).toThrow(/at least two/i);
  });
});
