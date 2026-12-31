const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { unzipSync } = require("fflate");
const sources = require("./third-party.json");

const versions = {
  "@farscrl/hunspell-wasm": "1.0.1",
  "dictionary-de": "3.0.0",
  "dictionary-es": "4.0.0",
  "dictionary-fr": "3.0.0",
  "dictionary-it": "2.0.0",
  "dictionary-en": "4.0.0",
  "dictionary-en-gb": "3.0.0",
};

function verifyVersions() {
  for (const [name, version] of Object.entries(versions)) {
    const installed = require("../node_modules/" + name + "/package.json");
    const pinned = require("../package-lock.json").packages["node_modules/" + name];
    if (installed.version !== version || pinned.version !== version)
      throw Error("Aggiornare licenze e sorgenti prima di distribuire " + name);
  }
  if (require("@farscrl/hunspell-wasm").HUNSPELL_VERSION !== "1.7.3")
    throw Error("Verificare la versione dei sorgenti Hunspell.");
}

function verify(data, name) {
  if (createHash("sha256").update(data).digest("hex") !== sources[name].sha256)
    throw Error("SHA-256 non valido per " + name);
}

async function prepare(directory) {
  verifyVersions();
  const cache = "build/third-party-cache";
  fs.mkdirSync(cache, { recursive: true });
  fs.mkdirSync(directory, { recursive: true });
  for (const [name, source] of Object.entries(sources)) {
    const file = path.join(cache, name);
    if (!fs.existsSync(file)) {
      console.log("Download", name);
      const response = await fetch(source.url, { signal: AbortSignal.timeout(90000) });
      if (!response.ok) throw Error(name + " HTTP " + response.status);
      const data = Buffer.from(await response.arrayBuffer());
      verify(data, name);
      fs.writeFileSync(file, data);
    }
    const data = fs.readFileSync(file);
    verify(data, name);
    fs.writeFileSync(path.join(directory, name), data);
  }
  const engine = fs.readFileSync(path.join(directory, "hunspell-1.7.3.zip"));
  const archive = unzipSync(engine, { filter: item =>
    /^hunspell-[a-f0-9]+\/(COPYING\.MPL|license\.hunspell|license\.myspell)$/.test(item.name) });
  if (Object.keys(archive).length !== 3) throw Error("Licenze Hunspell mancanti");
  for (const [name, data] of Object.entries(archive))
    fs.writeFileSync(path.join(directory, path.basename(name) + ".txt"), data);
  fs.copyFileSync("tools/third-party.json", path.join(directory, "sources.json"));
  fs.copyFileSync("tools/THIRD-PARTY.txt", path.join(directory, "README.txt"));
  for (const name of Object.keys(versions)) {
    if (!name.startsWith("dictionary-")) continue;
    const lang = name.slice("dictionary-".length);
    fs.copyFileSync("node_modules/" + name + "/license", path.join(directory, name + ".txt"));
    for (const ext of ["aff", "dic"]) {
      const original = fs.readFileSync("node_modules/" + name + "/index." + ext);
      if (!original.equals(fs.readFileSync("build/renderer/dict/" + lang + "." + ext)))
        throw Error("Dizionario modificato: " + name);
    }
  }
}

function checkPackage(root) {
  const resources = path.join(root, "resources");
  const read = file => fs.readFileSync(path.join(resources, file));
  const license = fs.readFileSync("LICENSE");
  if (!read("LICENSE.txt").equals(license) || !read("NOTICES.txt").includes(license))
    throw Error("Licenza MIT di Mark3 mancante nel pacchetto");
  for (const name of Object.keys(sources)) verify(read("third-party/" + name), name);
  for (const name of Object.keys(versions)) {
    if (!name.startsWith("dictionary-")) continue;
    for (const ext of ["aff", "dic"]) {
      const original = fs.readFileSync("node_modules/" + name + "/index." + ext);
      if (!original.equals(read("dict/" + name.slice("dictionary-".length) + "." + ext)))
        throw Error("Dizionario incompleto nel pacchetto: " + name);
    }
    if (!read("third-party/" + name + ".txt").equals(fs.readFileSync("node_modules/" + name + "/license")))
      throw Error("Avviso mancante: " + name);
  }
  for (const file of ["COPYING.MPL.txt", "license.hunspell.txt", "license.myspell.txt", "README.txt", "sources.json"])
    if (!read("third-party/" + file).length) throw Error("File vuoto: " + file);
  for (const file of ["LICENSE.electron.txt", "LICENSES.chromium.html"])
    if (!fs.statSync(path.join(root, file)).size) throw Error("File vuoto: " + file);
  if (fs.readdirSync(root, { recursive: true }).some(file => /(^|[\\/])pandoc(?:\.exe)?$/i.test(file) && fs.statSync(path.join(root, file)).isFile()))
    throw Error("Pandoc deve essere distribuito separatamente");
}

module.exports = { prepare, checkPackage };
