const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { authenticate, filename, manifest, publicKey } = require("../build/updates.js");

module.exports = function signRelease(setup, version, zip) {
  const key = process.env.MARK3_SIGNING_KEY ||
    path.join(process.env.LOCALAPPDATA, "Mark3Release", "signing.pem");
  if (!fs.existsSync(key)) {
    if (process.env.MARK3_SIGNING_KEY) throw Error("Chiave di firma assente.");
    console.warn("Build locale senza firma. Nessun aggiornamento pubblicabile generato.");
    return;
  }
  if (path.basename(setup) !== filename(version)) throw Error("Nome installer inatteso.");
  if (!zip || path.basename(zip) !== `Mark3-${version}-win.zip`)
    throw Error("Archivio portatile mancante o inatteso.");
  const privateKey = crypto.createPrivateKey(fs.readFileSync(key));
  function signFile(file) {
    const data = fs.readFileSync(file);
    const signature = crypto.sign(null, data, privateKey);
    if (!crypto.verify(null, data, publicKey, signature))
      throw Error("Firma del pacchetto non valida.");
    fs.writeFileSync(file + ".sig", signature);
    return data;
  }
  signFile(zip);
  const installer = signFile(setup);
  const notesFile = path.join("docs", "mark3-" + version + ".md");
  const payload = JSON.stringify({
    app: "it.mark3.desktop/win-x64",
    version,
    size: installer.length,
    sha512: crypto.createHash("sha512").update(installer).digest("hex"),
    notes: fs.existsSync(notesFile) ? fs.readFileSync(notesFile, "utf8").slice(0, 3000) : "",
  });
  const signature = crypto.sign(null, Buffer.from(payload), privateKey).toString("base64");
  const text = JSON.stringify({ payload, signature });
  authenticate(text);
  const target = path.join(path.dirname(setup), manifest);
  fs.writeFileSync(target + ".tmp", text);
  fs.renameSync(target + ".tmp", target);
};
