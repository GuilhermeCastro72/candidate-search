/** Minimal bytes that pass the upload's `%PDF-` check. The API never parses them; the worker does. */
export const pdfBytes = (label: string): Buffer =>
  Buffer.from(`%PDF-1.4\n% ${label}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`);
