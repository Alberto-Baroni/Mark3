import { parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { loadModule } from "@farscrl/hunspell-wasm";

async function run() {
  const factory = await loadModule();
  const dictionaries = (workerData as string[]).map((path, index) => {
    const mount = (ext: string) =>
      factory.mountBuffer(readFileSync(path + "." + ext), index + "." + ext);
    return factory.create(mount("aff"), mount("dic"));
  });
  function suggestions(word: string) {
    const lists = dictionaries.map((dict) => dict.suggest(word));
    const result = new Set<string>();
    for (let rank = 0; lists.some((list) => rank < list.length); rank++) {
      for (const list of lists) {
        if (list[rank]) result.add(list[rank]);
        if (result.size === 6) return [...result];
      }
    }
    return [...result];
  }
  parentPort!.on("message", ({ id, words, suggest }) => {
    try {
      const result = suggest
        ? suggestions(suggest)
        : words.filter((word: string) =>
            !dictionaries.some((dict) => dict.spell(word)),
          );
      parentPort!.postMessage({ id, result });
    } catch (e) {
      parentPort!.postMessage({ id, error: String(e) });
    }
  });
}
void run();
