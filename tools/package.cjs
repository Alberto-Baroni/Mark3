const fs = require("node:fs");
const path = require("node:path");
const { build, Platform, Arch } = require("electron-builder");
const { prepare, checkPackage } = require("./third-party.cjs");
const meta = require("../package.json");
async function pack() {
  const preview = process.argv.includes("--preview");
  const linux = process.platform === "linux" || process.argv.includes("--linux");
  const unpacked = process.argv.includes("--dir");
  const deb = linux && process.platform === "linux" && !unpacked;
  const output = preview ? "release/preview-" + meta.version : "release";
  const electronVersion = require("electron/package.json").version;
  fs.mkdirSync(".stage", { recursive: true });
  const dir = fs.mkdtempSync(".stage/app-");
  await prepare(dir + "/third-party");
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
      license: meta.license,
      description: "Editor Markdown offline",
      homepage: "https://github.com/Alberto-Baroni/Mark3",
      main: "main.js",
      private: true,
    }),
  );
  let notices = fs.readFileSync("LICENSE", "utf8") + "\n" +
    fs.readFileSync("tools/THIRD-PARTY.txt", "utf8") +
    "\n\nDipendenze di Mark3 e strumenti di compilazione\n";
  for (const [name, info] of Object.entries(
    require("../package-lock.json").packages,
  )) {
    if (!name || !fs.existsSync(name)) continue;
    notices += "\n" + name + " " + info.version + " · " + info.license + "\n";
    for (const file of fs.readdirSync(name))
      if (
        /^(licen[cs]e|copying|third[_.-]?party[_.-]?notices?(text)?|notice)(\.(txt|md))?$/i.test(
          file,
        ) &&
        fs.statSync(path.join(name, file)).isFile()
      )
        notices += fs.readFileSync(path.join(name, file), "utf8") + "\n";
  }
  fs.writeFileSync(dir + "/NOTICES.txt", notices);
  const artifacts = await build({
    targets: linux
      ? Platform.LINUX.createTarget(deb ? ["deb"] : ["dir"], Arch.x64)
      : Platform.WINDOWS.createTarget(unpacked ? ["dir"] : ["nsis", "zip"]),
    publish: "never",
    config: {
      appId: "it.mark3.desktop",
      productName: "Mark3",
      directories: { app: dir, output },
      electronVersion,
      electronDist: linux ? await require("@electron/get").downloadArtifact({
        version: electronVersion, artifactName: "electron", platform: "linux", arch: "x64",
        checksums: require("electron/checksums.json"), cacheRoot: path.resolve("build/cache"),
      }) : path.dirname(require("electron")),
      files: ["main.js", "preload.js", "renderer/**/*", "!renderer/dict/**/*", "!**/node_modules/**/*", "NOTICES.txt"],
      asar: true,
      afterPack: async ({ appOutDir }) => checkPackage(appOutDir),
      npmRebuild: false,
      compression: "normal",
      linux: {
        executableName: "mark3",
        executableArgs: ["%f"],
        mimeTypes: ["text/markdown"],
        category: "Office",
        maintainer: "Alberto Baroni",
        artifactName: "Mark3-${version}-linux-${arch}.${ext}",
      },
      win: { signAndEditExecutable: false },
      nsis: {
        include: path.resolve("tools/markdown-associations.nsh"),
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
        { from: "LICENSE", to: "LICENSE.txt" },
        { from: dir + "/NOTICES.txt", to: "NOTICES.txt" },
        { from: dir + "/third-party", to: "third-party" },
        { from: "examples", to: "examples" },
      ],
    },
  });
  if (linux && !unpacked) {
    // Windows filesystems do not retain the Unix modes from Electron's zip.
    const cwd = path.join(output, "linux-unpacked");
    const prefix = `Mark3-${meta.version}-linux-x64`;
    const executables = new Set(["mark3", "chrome-sandbox", "chrome_crashpad_handler"]);
    await require("tar").create({
      cwd, prefix, file: path.join(output, prefix + ".tar.gz"), gzip: true, portable: true,
      onWriteEntry(entry) {
        entry.mode = entry.type === "Directory" || executables.has(entry.path) ? 0o755 : 0o644;
      },
    }, fs.readdirSync(cwd));
  }
  const setup = artifacts.find(file => file.endsWith(".exe"));
  if (setup && !preview) {
    require("./sign-release.cjs")(setup, meta.version, artifacts.find(file => file.endsWith(".zip")));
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
