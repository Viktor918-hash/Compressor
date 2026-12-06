// round 48: Merge PDF / Split PDF (src/components/PdfTools/pdfTools.js)
import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";
import { mergePdfs, parseRanges, splitGroups, splitPdf } from "../src/components/PdfTools/pdfTools.js";

async function makePdf(pages, name = "doc.pdf", width = 200) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([width + i, 300]);
  const bytes = await doc.save();
  return new File([bytes], name, { type: "application/pdf" });
}
const pageCount = async (blob) => (await PDFDocument.load(await blob.arrayBuffer())).getPageCount();

test("mergePdfs: сторінки всіх файлів у заданому порядку", async () => {
  const a = await makePdf(2, "a.pdf", 100);
  const b = await makePdf(3, "b.pdf", 500);
  const { blob, pageCount: n } = await mergePdfs([b, a]);
  assert.equal(n, 5);
  const doc = await PDFDocument.load(await blob.arrayBuffer());
  assert.deepEqual(doc.getPages().map((p) => p.getWidth()), [500, 501, 502, 100, 101]);
});

test("mergePdfs: пошкоджений файл → BAD_PDF з іменем", async () => {
  const bad = new File([new Uint8Array([1, 2, 3])], "bad.pdf", { type: "application/pdf" });
  await assert.rejects(mergePdfs([bad]), (e) => e.code === "BAD_PDF" && e.fileName === "bad.pdf");
});

test("mergePdfs: скасування → AbortError", async () => {
  const c = new AbortController();
  c.abort();
  await assert.rejects(mergePdfs([await makePdf(1)], { signal: c.signal }), { name: "AbortError" });
});

test("parseRanges: діапазони, окремі сторінки, відкритий кінець, тире й пробіли", () => {
  assert.deepEqual(parseRanges("1-3, 5", 10), [[1, 2, 3], [5]]);
  assert.deepEqual(parseRanges("8-", 10), [[8, 9, 10]]);
  assert.deepEqual(parseRanges("-2", 10), [[1, 2]]);
  assert.deepEqual(parseRanges(" 2 – 4 ; 7", 10), [[2, 3, 4], [7]]);
  assert.deepEqual(parseRanges("1 3 5", 10), [[1], [3], [5]]);
});

test("parseRanges: помилки", () => {
  for (const bad of ["", "abc", "3-1", "0", "1-2-3", "-", "1.5"]) {
    assert.throws(() => parseRanges(bad, 10), (e) => e.code === "BAD_RANGES", bad);
  }
  assert.throws(() => parseRanges("9-12", 10), (e) => e.code === "RANGE_OUT_OF_BOUNDS" && e.page === 12);
});

test("splitGroups: кожна сторінка / діапазони / вибрані в один файл без дублів", () => {
  assert.deepEqual(splitGroups("each", "", 3), [[1], [2], [3]]);
  assert.deepEqual(splitGroups("ranges", "1-2,3", 3), [[1, 2], [3]]);
  assert.deepEqual(splitGroups("extract", "3, 1-2, 2", 3), [[3, 1, 2]]);
});

test("splitPdf: одна група → PDF", async () => {
  const r = await splitPdf(await makePdf(5, "report.pdf"), { mode: "extract", ranges: "2,4" });
  assert.equal(r.kind, "pdf");
  assert.equal(await pageCount(r.blob), 2);
});

test("splitPdf: кілька груп → ZIP з іменами за сторінками", async () => {
  const r = await splitPdf(await makePdf(4, "report.pdf"), { mode: "ranges", ranges: "1-2, 3, 4" });
  assert.equal(r.kind, "zip");
  assert.equal(r.files, 3);
  const zip = await JSZip.loadAsync(await r.blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files).sort(), ["report-1-2.pdf", "report-3.pdf", "report-4.pdf"]);
  const first = await zip.file("report-1-2.pdf").async("uint8array");
  assert.equal((await PDFDocument.load(first)).getPageCount(), 2);
});

test("splitPdf: однакові групи не перезаписують одна одну в ZIP", async () => {
  const r = await splitPdf(await makePdf(3, "x.pdf"), { mode: "ranges", ranges: "1, 1" });
  const zip = await JSZip.loadAsync(await r.blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files).sort(), ["x-1-2.pdf", "x-1.pdf"]);
});

test("splitPdf: сторінка за межами → RANGE_OUT_OF_BOUNDS", async () => {
  await assert.rejects(
    splitPdf(await makePdf(2), { mode: "ranges", ranges: "1-5" }),
    (e) => e.code === "RANGE_OUT_OF_BOUNDS" && e.pageCount === 2
  );
});
