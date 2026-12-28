const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { authenticate, filename, manifest } = require("../build/updates.js");

module.exports = function signRelease(setup, version) {
  const key = process.env.MARK3_SIGNING_KEY ||
    path.join(process.env.LOCALAPPDATA, "Mark3Release", "signing.pem");
  if (!fs.existsSync(key)) {
    if (process.env.MARK3_SIGNING_KEY) throw Error("Chiave di firma assente.");
    console.warn("Build locale senza firma. Nessun aggiornamento pubblicabile generato.");
    return;
  }
  if (path.basename(setup) !== filename(version)) throw Error("Nome installer inatteso.");
  const notesFile = path.join("docs", "mark3-" + version + ".md");
  const payload = JSON.stringify({
    app: "it.mark3.desktop/win-x64",
    version,
    size: fs.statSync(setup).size,
    sha512: crypto.createHash("sha512").update(fs.readFileSync(setup)).digest("hex"),
    notes: fs.existsSync(notesFile) ? fs.readFileSync(notesFile, "utf8").slice(0, 3000) : "",
  });
  const signature = crypto.sign(null, Buffer.from(payload), fs.readFileSync(key)).toString("base64");
  const text = JSON.stringify({ payload, signature });
  authenticate(text);
  const target = path.join(path.dirname(setup), manifest);
  fs.writeFileSync(target + ".tmp", text);
  fs.renameSync(target + ".tmp", target);
};
