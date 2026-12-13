const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsv(metaLines: string[], headers: string[], rows: unknown[][]): string {
  const lines: string[] = [];
  for (const meta of metaLines) {
    lines.push(`# ${meta.replace(/[\r\n]+/g, " ")}`);
  }
  lines.push(headers.map(sanitizeCsvCell).join(","));
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}
