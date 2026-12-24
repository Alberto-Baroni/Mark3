const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { unzipSync, strFromU8 } = require("fflate");
async function verify(dir) {
  const read = (name) => fs.readFile(path.join(dir, name));
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await read("pdf.pdf")),
    useSystemFonts: true,
  }).promise;
  let text = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    text += (await page.getTextContent()).items.map((x) => x.str).join(" ");
  }
  console.log("PDF", text.slice(0, 320));
  assert(
    text.includes("Servizi") &&
      text.includes("Flusso") &&
      text.includes("Attivo"),
  );
  const word = unzipSync(await read("docx.docx"));
  const xml = strFromU8(word["word/document.xml"]);
  console.log(
    "DOCX",
    Object.keys(word).filter((k) => k.includes("media/")),
  );
  assert(
    xml.includes("<w:tbl>") &&
      xml.includes("<m:oMath") &&
      xml.includes("Servizi") &&
      xml.includes("Esempio di formula"),
  );
  assert(
    Object.keys(word).filter((k) => k.startsWith("word/media/")).length >= 3,
  );
  const epub = unzipSync(await read("epub.epub"));
  const files = Object.keys(epub),
    content = files
      .filter((k) => k.endsWith(".xhtml"))
      .map((k) => strFromU8(epub[k]))
      .join("");
  const opf = strFromU8(epub[files.find((k) => k.endsWith(".opf"))]);
  console.log("EPUB", files, opf.match(/<spine[^]*?<\/spine>/)?.[0]);
  assert(
    opf.includes("<spine") &&
      content.includes("Flusso") &&
      content.includes("Servizi") &&
      content.includes("<table") &&
      content.includes("<math"),
  );
  assert(files.filter((k) => k.endsWith(".png")).length >= 3);
  const tex = String(await read("tex.tex"));
  assert(
    tex.includes("\\sum") &&
      tex.includes("longtable") &&
      tex.includes("includegraphics"),
  );
  for (const m of tex.matchAll(/\{(media-[^}]+\.png)\}/g))
    await fs.access(path.join(dir, m[1]));
  const home = String(await read("site.html"));
  for (const m of home.matchAll(/href="([^"]+\.html)"/g))
    await fs.access(path.join(dir, m[1]));
  console.log("Controlli esportazioni OK");
}
module.exports = verify;
if (require.main === module)
  verify(process.argv[2]).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
