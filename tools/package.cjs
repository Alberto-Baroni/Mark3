const fs = require("node:fs");
const path = require("node:path");
const { build, Platform } = require("electron-builder");
const meta = require("../package.json");
async function pack() {
  if (!fs.existsSync("tools/pandoc-3.15/pandoc.exe"))
    throw Error("Eseguire prima tools/pandoc.ps1");
  const dir = ".stage";
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync("build/renderer", dir + "/renderer", { recursive: true });
  fs.copyFileSync("build/preload.js", dir + "/preload.js");
  require("esbuild").buildSync({
    entryPoints: ["build/main.js"],
    bundle: true,
    external: ["electron"],
    platform: "node",
    outfile: dir + "/main.js",
  });
  require("esbuild").buildSync({
    entryPoints: ["build/hunspell.js"],
    bundle: true,
    platform: "node",
    define: { "import.meta.url": "moduleURL" },
    banner: {
      js: 'const moduleURL=require("node:url").pathToFileURL(__filename).href;',
    },
    outfile: "build/spell.cjs",
  });
  require("esbuild").buildSync({
    entryPoints: ["build/maintenance.js"],
    bundle: true,
    platform: "node",
    outfile: "build/maintenance.cjs",
  });
  fs.writeFileSync(
    dir + "/package.json",
    JSON.stringify({
      name: "mark3",
      productName: "Mark3",
      version: meta.version,
      description: "Editor Markdown offline",
      main: "main.js",
      private: true,
    }),
  );
  let notices =
    "Mark3 · Componenti di terze parti\nPandoc 3.15 · https://github.com/jgm/pandoc/releases/tag/3.15 · vedere tools/pandoc-3.15 per licenze e copyright.\n";
  for (const [name, info] of Object.entries(
    require("../package-lock.json").packages,
  )) {
    if (!name || !fs.existsSync(name)) continue;
    notices += "\n" + name + " " + info.version + " · " + info.license + "\n";
    for (const file of fs.readdirSync(name))
      if (
        /^(license|licence|third.party.notices|notice)(\.(txt|md))?$/i.test(
          file,
        ) &&
        fs.statSync(path.join(name, file)).isFile()
      )
        notices += fs.readFileSync(path.join(name, file), "utf8") + "\n";
  }
  fs.writeFileSync(dir + "/NOTICES.txt", notices);
  const artifacts = await build({
    targets: Platform.WINDOWS.createTarget(
      process.argv.includes("--dir") ? ["dir"] : ["nsis", "zip"],
    ),
    config: {
      appId: "it.mark3.desktop",
      productName: "Mark3",
      directories: { app: dir, output: "release" },
      electronVersion: require("electron/package.json").version,
      electronDist: path.dirname(require("electron")),
      files: ["main.js", "preload.js", "renderer/**/*", "!renderer/dict/**/*", "NOTICES.txt"],
      asar: true,
      npmRebuild: false,
      compression: "normal",
      win: { signAndEditExecutable: false },
      nsis: {
        artifactName: "Mark3-Setup-${version}.exe",
        oneClick: false,
        perMachine: false,
        allowToChangeInstallationDirectory: true,
        deleteAppDataOnUninstall: false,
      },
      extraResources: [
        { from: "build/maintenance.cjs", to: "maintenance.cjs" },
        { from: "build/spell.cjs", to: "spell.cjs" },
        { from: "build/renderer/dict", to: "dict" },
        { from: ".stage/NOTICES.txt", to: "NOTICES.txt" },
        { from: "tools/pandoc-3.15", to: "tools/pandoc-3.15" },
        { from: "examples", to: "examples" },
      ],
    },
  });
  const setup = artifacts.find(file => file.endsWith(".exe"));
  if (setup) {
    require("./sign-release.cjs")(setup, meta.version);
    // NSIS only preserves existing shortcuts with --updated when the
    // installation directory is selectable during a fresh install.
    fs.writeFileSync(
      path.join(path.dirname(setup), `Aggiorna Mark3 ${meta.version}.cmd`),
      [
        "@echo off",
        'tasklist /FI "IMAGENAME eq Mark3.exe" /NH | find /I "Mark3.exe" >nul',
        "if not errorlevel 1 (",
        "  echo Salva i documenti, chiudi Mark3 e riprova.",
        "  pause",
        "  exit /b 1",
        ")",
        `start "" /wait "%~dp0${path.basename(setup)}" --updated`,
        "exit /b %errorlevel%",
        "",
      ].join("\r\n"),
    );
  }
}
pack().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
