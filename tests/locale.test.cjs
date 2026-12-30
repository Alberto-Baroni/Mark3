const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveLanguage, setLanguage, ui } = require("../build/locale");

test("System UI language, fallback and explicit preferences", () => {
  for (const tag of ["it", "it-IT", "IT-ch", "it_IT"]) {
    assert.equal(resolveLanguage(tag, "system"), "it");
  }
  for (const tag of ["en-US", "en", "de-DE", "", "fr-CA"]) {
    assert.equal(resolveLanguage(tag, "system"), "en");
  }
  assert.equal(resolveLanguage("en-GB", "it"), "it");
  assert.equal(resolveLanguage("it-IT", "en"), "en");
  setLanguage("en");
  assert.equal(ui("Salva"), "Save");
  assert.equal(ui("Mark3"), "Mark3");
  setLanguage("it");
  assert.equal(ui("Salva"), "Salva");
});
