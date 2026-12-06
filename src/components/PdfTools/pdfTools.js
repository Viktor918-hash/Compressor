// round 48: Merge PDF і Split PDF — уся робота в браузері (pdf-lib), файли
// нікуди не вантажаться. Чиста логіка без DOM — тестується в node:test.
//
// Сторінки копіюються як є (copyPages): текст лишається текстом, якість
// картинок не змінюється, посилання/закладки всередині сторінок зберігаються.

export const loadPdfLib = () => import("pdf-lib");

const abortError = () => Object.assign(new Error("aborted"), { name: "AbortError" });
const codeError = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });

async function readPdf(PDFDocument, file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    // pdf-lib кидає EncryptedPDFError для захищених паролем файлів
    if (/encrypt/i.test(err?.name || "") || /encrypt/i.test(err?.message || "")) {
      throw codeError("ENCRYPTED", { fileName: file.name });
    }
    throw codeError("BAD_PDF", { fileName: file.name });
  }
}

/**
 * Об'єднує PDF у порядку масиву files.
 * @returns {Promise<{blob: Blob, pageCount: number}>}
 */
export async function mergePdfs(files, { signal, onProgress } = {}) {
  const { PDFDocument } = await loadPdfLib();
  const out = await PDFDocument.create();
  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) throw abortError();
    onProgress?.({ value: i / files.length, current: i + 1, total: files.length });
    const src = await readPdf(PDFDocument, files[i]);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  if (signal?.aborted) throw abortError();
  onProgress?.({ value: 1, current: files.length, total: files.length });
  const bytes = await out.save();
  return { blob: new Blob([bytes], { type: "application/pdf" }), pageCount: out.getPageCount() };
}

/**
 * "1-3, 5, 8-" → [[1,2,3],[5],[8..pageCount]] (номери сторінок з 1).
 * Кидає BAD_RANGES (порожньо/сміття/зворотний діапазон) або
 * RANGE_OUT_OF_BOUNDS (сторінки, якої немає у файлі).
 */
export function parseRanges(input, pageCount) {
  // Роздільники — кома, крапка з комою або пробіл ("1 3 5"); пробіли
  // навколо тире ігноруються ("2 - 4"), довгі тире — як звичайне.
  const parts = String(input || "")
    .replace(/[–—]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(/[,;\s]+/)
    .filter(Boolean);
  if (!parts.length) throw codeError("BAD_RANGES");
  return parts.map((part) => {
    const m = /^(\d+)?(-)?(\d+)?$/.exec(part);
    if (!m || (!m[1] && !m[3]) || (!m[2] && m[3])) throw codeError("BAD_RANGES");
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : pageCount) : from;
    if (from < 1 || to < from) throw codeError("BAD_RANGES");
    if (to > pageCount) throw codeError("RANGE_OUT_OF_BOUNDS", { page: to, pageCount });
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
  });
}

export const SPLIT_MODES = ["each", "ranges", "extract"];

/** Групи сторінок (номери з 1) для режиму розділення */
export function splitGroups(mode, rangesInput, pageCount) {
  if (mode === "each") return Array.from({ length: pageCount }, (_, i) => [i + 1]);
  const groups = parseRanges(rangesInput, pageCount);
  if (mode === "extract") return [[...new Set(groups.flat())]];
  return groups;
}

const groupLabel = (g) => (g.length === 1 ? `${g[0]}` : `${g[0]}-${g[g.length - 1]}`);
const isContiguous = (g) => g.every((p, i) => i === 0 || p === g[i - 1] + 1);

/**
 * Розділяє PDF. Одна група → один PDF; кілька → ZIP із PDF-файлами.
 * @returns {Promise<{blob: Blob, files: number, kind: "pdf"|"zip"}>}
 */
export async function splitPdf(file, { mode, ranges, signal, onProgress } = {}) {
  if (!SPLIT_MODES.includes(mode)) throw codeError("BAD_RANGES");
  const { PDFDocument } = await loadPdfLib();
  const src = await readPdf(PDFDocument, file);
  const groups = splitGroups(mode, ranges, src.getPageCount());
  const base = file.name.replace(/\.pdf$/i, "");

  const outputs = [];
  for (let i = 0; i < groups.length; i++) {
    if (signal?.aborted) throw abortError();
    onProgress?.({ value: i / groups.length, current: i + 1, total: groups.length });
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(src, groups[i].map((n) => n - 1));
    pages.forEach((p) => doc.addPage(p));
    const label = isContiguous(groups[i]) ? groupLabel(groups[i]) : `${groups[i].length}p`;
    outputs.push({ name: `${base}-${label}.pdf`, bytes: await doc.save() });
  }
  onProgress?.({ value: 1, current: groups.length, total: groups.length });

  if (outputs.length === 1) {
    return { blob: new Blob([outputs[0].bytes], { type: "application/pdf" }), files: 1, kind: "pdf" };
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const used = new Set();
  for (const o of outputs) {
    let name = o.name;
    for (let n = 2; used.has(name); n++) name = o.name.replace(/\.pdf$/, `-${n}.pdf`);
    used.add(name);
    zip.file(name, o.bytes);
  }
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/zip" });
  return { blob, files: outputs.length, kind: "zip" };
}
