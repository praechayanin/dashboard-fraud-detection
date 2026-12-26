/**
 * Unified UTF-8 BOM CSV export utility:
 * - Prepends UTF-8 BOM so Thai characters open cleanly in Excel
 * - Neutralizes CSV Formula Injection (leading =, +, -, @, Tab, CR) with a leading single quote
 * - Preserves RFC-4180 double-quote escaping
 */
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(val: string | number | null | undefined): string {
  const raw = String(val ?? "");
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadCsv(
  filename: string,
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>
): void {
  const csv =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(",")).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
