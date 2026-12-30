const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { authenticate, check, source, newer, download, verifyFile, github, filename } = require("../build/updates");
const signal = new AbortController().signal;
const bytes = Buffer.from("test update");
const info = { app: "it.mark3.desktop/win-x64", version: "1.10.0", notes: "",
  size: bytes.length, sha512: crypto.createHash("sha512").update(bytes).digest("hex") };

test("Solo rilasci stabili più recenti, confronto numerico", () => {
  assert.ok(newer("1.10.0", "1.9.9"));
  assert.ok(!newer("1.9.0", "1.9.0"));
  assert.ok(!newer("1.9.1", "2.0.0"));
  for (const bad of ["../setup", "1.9.0-beta", "01.2.3", "1.2", null])
    assert.throws(() => newer(bad, "1.9.0"));
});

test("Firma obbligatoria e legata a versione, note e contenuto", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const payload = JSON.stringify(info);
  const signature = crypto.sign(null, Buffer.from(payload), privateKey).toString("base64");
  const text = JSON.stringify({ payload, signature });
  assert.deepEqual(authenticate(text, publicKey), info);
  assert.throws(() => authenticate(text));
  assert.throws(() => authenticate(text.replace("1.10", "1.11"), publicKey));
  assert.throws(() => authenticate(JSON.stringify(info)));
});

test("GitHub Releases, assenza del file e limiti del manifest", async () => {
  const read = source("", async (url, opts) => {
    assert.equal(url, github + "mark3-update.json");
    assert.equal(opts.credentials, "omit");
    return new Response("", { status: 404 });
  });
  await assert.rejects(check(read, signal), /404/);
  await assert.rejects(check(async () => [Buffer.alloc(65537)], signal), /troppo grande/);
});

test("Electron può omettere l'URL anche con HTTP 200", async () => {
  const read = source("", async () => new Response(JSON.stringify(info)));
  await assert.rejects(check(read, signal), /Firma del rilascio non valida/);
  await assert.rejects(check(source("", async () => new Response(null)), signal), /senza contenuto/);
  const insecure = source("", async () => ({ ok: true, url: "http://example.org/file", body: [bytes] }));
  await assert.rejects(check(insecure, signal), /HTTPS/);
});

test("Download da GitHub e cartella sincronizzata, file incompleti o sostituiti", async (t) => {
  const dir = await fs.mkdtemp(path.resolve(".test-updates-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, filename(info.version));
  const dest = path.join(dir, "cache");
  const read = source(dir, () => assert.fail());
  await assert.rejects(download(read, info, dest, signal, () => {}), /ENOENT/);
  for (const data of [bytes.subarray(0, 3), Buffer.alloc(bytes.length), Buffer.alloc(20)]) {
    await fs.writeFile(file, data);
    await assert.rejects(download(read, info, dest, signal, () => {}));
    await assert.rejects(fs.access(dest));
  }
  await fs.writeFile(file, bytes);
  let progress;
  await download(read, info, dest, signal, p => progress = p);
  assert.equal(progress, 100);
  await verifyFile(dest, info);
  await fs.writeFile(dest, "alterato");
  await assert.rejects(verifyFile(dest, info));
  const online = source("", async url => {
    assert.equal(url, github + filename(info.version));
    return new Response(bytes);
  });
  await download(online, info, dest + "2", signal, () => {});
  await verifyFile(dest + "2", info);
});
