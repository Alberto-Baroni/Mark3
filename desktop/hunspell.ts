import { parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { loadModule } from "@farscrl/hunspell-wasm";

async function run() {
  const factory = await loadModule();
  const mount = (ext: string) =>
    factory.mountBuffer(readFileSync(workerData + "." + ext), "index." + ext);
  const dict = factory.create(mount("aff"), mount("dic"));
  parentPort!.on("message", ({ id, words, suggest }) => {
    try {
      const result = suggest
        ? dict.suggest(suggest).slice(0, 6)
        : words.filter((word: string) => !dict.spell(word));
      parentPort!.postMessage({ id, result });
    } catch (e) {
      parentPort!.postMessage({ id, error: String(e) });
    }
  });
}
void run();
