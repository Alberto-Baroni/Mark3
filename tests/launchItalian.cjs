const { _electron } = require("playwright");
const fs = require("node:fs/promises");
const path = require("node:path");

// Existing UI tests locate controls by their Italian accessible names.
module.exports = async function launchItalian(options) {
  const flag = "--user-data-dir=";
  const profile = options.args.find(arg => arg.startsWith(flag))?.slice(flag.length);
  if (!profile) throw Error("Missing test profile");
  await fs.mkdir(profile, { recursive: true });
  await fs.writeFile(path.join(profile, "ui-language"), "it");
  return _electron.launch(options);
};
