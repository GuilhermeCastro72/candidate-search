import PDFDocument from "pdfkit";

const render = (options: PDFKit.PDFDocumentOptions, draw: (doc: PDFKit.PDFDocument) => void): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument(options);
    const parts: Buffer[] = [];
    doc.on("data", (part: Buffer) => parts.push(part));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(parts))));
    doc.on("error", reject);
    draw(doc);
    doc.end();
  });

export const twoPagePdf = (): Promise<Uint8Array> =>
  render({}, (doc) => {
    doc.fontSize(20).text("Ada Lovelace");
    doc.fontSize(12).text("Senior engineer with ten years of experience building data platforms.");
    doc.addPage();
    doc.fontSize(12).text("Skills: Kubernetes, Postgres, TypeScript and distributed systems design.");
  });

export const imageOnlyPdf = (): Promise<Uint8Array> =>
  render({}, (doc) => {
    doc.rect(100, 100, 200, 200).fill("#336699");
  });

export const encryptedPdf = (): Promise<Uint8Array> =>
  render({ userPassword: "secret", ownerPassword: "owner" }, (doc) => {
    doc.fontSize(12).text("Confidential resume text that nobody can read without the password.");
  });

export const manyPagesPdf = (pages: number): Promise<Uint8Array> =>
  render({ autoFirstPage: false }, (doc) => {
    for (let i = 1; i <= pages; i++) {
      doc.addPage();
      doc.fontSize(12).text(`Page ${i} of a very long resume that goes on and on.`);
    }
  });
