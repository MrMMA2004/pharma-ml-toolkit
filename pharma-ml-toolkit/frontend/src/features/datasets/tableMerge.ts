export interface DelimitedTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

function countOutsideQuotes(text: string, delimiter: string): number {
  let quoted = false;
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      count += 1;
    }
  }
  return count;
}

export function parseDelimitedTable(
  source: string,
  delimiter?: "," | "\t" | ";",
): DelimitedTable {
  const text = source.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const candidates: ("," | "\t" | ";")[] = [",", "\t", ";"];
  candidates.sort(
    (left, right) =>
      countOutsideQuotes(firstLine, right) -
      countOutsideQuotes(firstLine, left),
  );
  const selectedDelimiter = delimiter ?? candidates[0] ?? ",";
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
        quoteClosed = true;
      } else {
        cell += char;
      }
      continue;
    }
    if (quoteClosed && char !== selectedDelimiter && char !== "\r" && char !== "\n" && char !== " " && char !== "\t") {
      throw new Error(`Unexpected character after a quoted field at character ${index + 1}.`);
    }
    if (quoteClosed && (char === " " || char === "\t")) continue;
    if (char === '"' && cell.length === 0 && !quoteClosed) {
      quoted = true;
    } else if (char === '"' && !quoteClosed) {
      throw new Error(`Unexpected quote inside an unquoted field at character ${index + 1}.`);
    } else if (char === selectedDelimiter) {
      row.push(cell);
      cell = "";
      quoteClosed = false;
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) records.push(row);
      row = [];
      cell = "";
      quoteClosed = false;
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error("The file contains an unterminated quoted field.");
  if (cell.length > 0 || row.length > 0 || quoteClosed) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) records.push(row);
  }
  if (records.length < 2) throw new Error("The file must contain a header and at least one data row.");

  const columns = records[0]!.map((value) => value.trim());
  if (columns.some((column) => column === "")) {
    throw new Error("Column headers must not be empty.");
  }
  if (new Set(columns).size !== columns.length) {
    throw new Error("Column headers must be unique within each file.");
  }
  const rows = records.slice(1).map((values, index) => {
    if (values.length !== columns.length) {
      throw new Error(
        `Row ${index + 2} has ${values.length} fields; expected ${columns.length}.`,
      );
    }
    return values;
  });
  return { columns, rows };
}

export function mergeDelimitedTables(tables: readonly DelimitedTable[]): DelimitedTable {
  if (tables.length < 2) throw new Error("Select at least two valid tables to merge.");
  const columns: string[] = [];
  for (const table of tables) {
    for (const column of table.columns) {
      if (!columns.includes(column)) columns.push(column);
    }
  }
  if (columns.length === 0) throw new Error("The selected tables have no columns.");
  const rows = tables.flatMap((table) => {
    const positions = new Map(table.columns.map((column, index) => [column, index]));
    return table.rows.map((row) =>
      columns.map((column) => {
        const position = positions.get(column);
        return position === undefined ? "" : row[position] ?? "";
      }),
    );
  });
  return { columns, rows };
}

export function encodeCsv(table: DelimitedTable): string {
  const encode = (value: string) =>
    /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  return [
    table.columns.map(encode).join(","),
    ...table.rows.map((row) => row.map(encode).join(",")),
  ].join("\r\n") + "\r\n";
}

export function splitDelimitedTable(
  table: DelimitedTable,
  rowsPerPart: number,
): DelimitedTable[] {
  if (!Number.isInteger(rowsPerPart) || rowsPerPart < 1) {
    throw new Error("Rows per part must be a positive integer.");
  }
  const parts: DelimitedTable[] = [];
  for (let start = 0; start < table.rows.length; start += rowsPerPart) {
    parts.push({
      columns: table.columns,
      rows: table.rows.slice(start, start + rowsPerPart),
    });
  }
  return parts;
}
