/**
 * Unified UTF-8 BOM CSV export utility (prevents Thai character garbling in Excel)
 */
export function downloadCsv(
  filename: string,
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>
): void {
  const escapeCell = (val: string | number | null | undefined) =>
    `"${String(val ?? "").replace(/"/g, '""')}"`;

  const csv =
    "\uFEFF" +
    [headers, ...rows].map((row) => row.map(escapeCell).join(",")).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
