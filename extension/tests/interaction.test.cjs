// Regression coverage for the shared extension interaction guards.
const test = require("node:test");
const assert = require("node:assert/strict");
require("../interaction.js");

test("keyboard actions are limited to lesson navigation/editing keys", () => {
  for (const key of ["Enter", " ", "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Backspace", "Delete", "Escape"]) {
    assert.equal(globalThis.GKInteraction.isAllowedKey(key), true, key);
  }
  for (const key of ["F12", "Control", "Alt", "Meta", "a", "Tab"]) {
    assert.equal(globalThis.GKInteraction.isAllowedKey(key), false, key);
  }
});

test("dropdown option matching requires one exact enabled option", () => {
  const options = [
    { label: "Choose one", value: "", disabled: true },
    { label: "Hola", value: "hola" },
    { label: "Adiós", value: "adios" }
  ];
  assert.deepEqual(globalThis.GKInteraction.resolveOption(options, "HOLA"), options[1]);
  assert.deepEqual(globalThis.GKInteraction.resolveOption(options, "adios"), options[2]);
  assert.equal(globalThis.GKInteraction.resolveOption(options, "hello"), null);
  assert.equal(globalThis.GKInteraction.resolveOption([{ label: "Yes", value: "y" }, { label: "y", value: "yes" }], "yes"), null);
});

test("drag indexes must be distinct, integral, and within the current snapshot", () => {
  assert.equal(globalThis.GKInteraction.validDragIndexes(0, 1, 2), true);
  assert.equal(globalThis.GKInteraction.validDragIndexes(1, 1, 2), false);
  assert.equal(globalThis.GKInteraction.validDragIndexes(-1, 1, 2), false);
  assert.equal(globalThis.GKInteraction.validDragIndexes(0, 2, 2), false);
  assert.equal(globalThis.GKInteraction.validDragIndexes(0.5, 1, 2), false);
});
