const test = require("node:test");
const assert = require("node:assert/strict");
const https = require("node:https");
const { EventEmitter } = require("node:events");
const { Readable } = require("node:stream");
const { query, embed, endpoint } = require("../build/llm");
const { cloudProviders } = require("../build/providers");

const signal = new AbortController().signal;
const task = { kind: "markdown", prompt: "Sintesi", context: "Testo" };

for (const [profile, { base, model }] of Object.entries(cloudProviders)) {
  const settings = { profile, base, model, key: "fake-key" };
  test(profile + " restricts destinations and requires a key", async () => {
    await assert.rejects(endpoint({ ...settings, key: "" }), /chiave API/);
    await assert.rejects(endpoint({ ...settings, base: base + "/other" }), /non consentito/);
    await assert.rejects(embed(settings, ["test"], signal), /embedding locale/);
  });

  test(profile + " lists models and generates text over HTTPS", async t => {
    const claude = profile === "anthropic";
    const requests = [];
    t.mock.method(https, "request", (options, receive) => {
      const req = new EventEmitter();
      req.end = body => {
        requests.push({ ...options, body: body && JSON.parse(body) });
        const reply = !body
          ? { data: [{ id: model }] }
          : claude
            ? { content: [{ type: "thinking" }, { type: "text", text: "OK" }], stop_reason: "max_tokens" }
            : { choices: [{ message: { content: "OK" }, finish_reason: "length" }] };
        const res = Readable.from([Buffer.from(JSON.stringify(reply))]);
        res.statusCode = 200;
        receive(res);
      };
      return req;
    });
    assert.deepEqual(await query(settings, undefined, signal), { models: [model] });
    assert.deepEqual(await query(settings, task, signal), { text: "OK", truncated: true });
    const [list, generation] = requests;
    assert.equal(list.path, "/v1/models");
    for (const { hostname, headers } of requests) {
      assert.equal(hostname, claude ? "api.anthropic.com" : "api.openai.com");
      assert.equal(headers.Authorization, claude ? undefined : "Bearer fake-key");
      assert.equal(headers["x-api-key"], claude ? "fake-key" : undefined);
      if (claude) assert.equal(headers["anthropic-version"], "2023-06-01");
    }
    assert.equal(generation.path, claude ? "/v1/messages" : "/v1/chat/completions");
    const { body } = generation;
    assert.equal(body.model, model);
    assert.match(body.messages.at(-1).content, /Sintesi.*Testo/s);
    if (claude) {
      assert.ok(body.system && body.max_tokens);
      assert.equal(body.messages.length, 1);
    } else assert.equal(body.messages[0].role, "system");
  });
}
