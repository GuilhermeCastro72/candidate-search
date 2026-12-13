/** RFC 5987 attr-char: encodeURIComponent also leaves ' ( ) * alone, which must be escaped here. */
const encodeRfc5987 = (value: string): string =>
  encodeURIComponent(value).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

/** Printable ASCII only, with the characters that matter inside a quoted string replaced. */
const asciiFallback = (value: string): string => value.replace(/[^\x20-\x7e]|["\\%]/g, "_");

/** An inline Content-Disposition carrying the name in both the ASCII and the UTF-8 form. */
export const contentDisposition = (fileName: string): string =>
  `inline; filename="${asciiFallback(fileName)}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
