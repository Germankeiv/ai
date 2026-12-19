// Regression coverage for the shared extension interaction and screenshot privacy guards.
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

test("screenshot coordinates stay within the displayed 448 by 448 image", () => {
  assert.equal(globalThis.GKInteraction.validScreenPoint(0, 0), true);
  assert.equal(globalThis.GKInteraction.validScreenPoint(447, 447), true);
  assert.equal(globalThis.GKInteraction.validScreenPoint(448, 200), false);
  assert.equal(globalThis.GKInteraction.validScreenPoint(-1, 20), false);
  assert.equal(globalThis.GKInteraction.validScreenPoint(NaN, 20), false);
});

test("coordinate drags require two distinct valid points", () => {
  assert.equal(globalThis.GKInteraction.validScreenDrag(20, 30, 200, 300), true);
  assert.equal(globalThis.GKInteraction.validScreenDrag(20, 30, 20, 30), false);
  assert.equal(globalThis.GKInteraction.validScreenDrag(20, 30, 448, 300), false);
});

test("visible score extraction accepts explicit 0–100 percentages only", () => {
  assert.deepEqual(globalThis.GKInteraction.extractVisibleScores("Your score: 95%"), [95]);
  assert.deepEqual(globalThis.GKInteraction.extractVisibleScores("0% then 90 % and 100%"), [0, 90, 100]);
  assert.deepEqual(globalThis.GKInteraction.extractVisibleScores("Progress 75%, score 75%, score 101%, 999%, 1200%"), [75]);
  assert.deepEqual(globalThis.GKInteraction.extractVisibleScores("No score available"), []);
  assert.deepEqual(globalThis.GKInteraction.extractVisibleScores(null), []);
});

test("active native caption cues are extracted and disabled tracks are ignored", () => {
  const tracks = [
    { kind: "captions", language: "es", mode: "showing", activeCues: [{ text: "Buenos días" }, { text: "¿Cómo estás?" }] },
    { kind: "subtitles", language: "en", mode: "disabled", activeCues: [{ text: "Good morning" }] },
    { kind: "captions", language: "es", mode: "hidden", activeCues: [{ text: "  Gracias   " }] },
    { kind: "captions", language: "es", mode: "showing", activeCues: [] }
  ];
  assert.deepEqual(globalThis.GKInteraction.extractActiveCaptions(tracks), [
    { kind: "captions", language: "es", cues: ["Buenos días", "¿Cómo estás?"] },
    { kind: "captions", language: "es", cues: ["Gracias"] }
  ]);
});

test("caption extraction tolerates absent or malformed track lists", () => {
  assert.deepEqual(globalThis.GKInteraction.extractActiveCaptions(null), []);
  assert.deepEqual(globalThis.GKInteraction.extractActiveCaptions([]), []);
});

test("canvas drag may start and end on the same canvas, ordinary same-element drags are rejected", () => {
  const canvas = { tagName: "CANVAS" };
  const button = { tagName: "BUTTON" };
  assert.equal(globalThis.GKInteraction.canDragBetweenElements(canvas, canvas), true);
  assert.equal(globalThis.GKInteraction.canDragBetweenElements(button, button), false);
  assert.equal(globalThis.GKInteraction.canDragBetweenElements(button, { tagName: "DIV" }), true);
  assert.equal(globalThis.GKInteraction.canDragBetweenElements(null, button), false);
});

test("Rosetta screenshot permission is limited to HTTPS Rosetta Stone lesson hosts", () => {
  assert.equal(globalThis.GKInteraction.isRosettaUrl("https://rosettastone.com/learn"), true);
  assert.equal(globalThis.GKInteraction.isRosettaUrl("https://www.rosettastone.com/learn"), true);
  assert.equal(globalThis.GKInteraction.isRosettaUrl("https://app.rosettastone.com/lesson"), true);
  assert.equal(globalThis.GKInteraction.isRosettaUrl("http://rosettastone.com/lesson"), false);
  assert.equal(globalThis.GKInteraction.isRosettaUrl("https://rosettastone.com.evil.example/"), false);
  assert.equal(globalThis.GKInteraction.isRosettaUrl("https://example.com/rosettastone.com"), false);
});

test("listen-and-repeat prompts require transcript evidence instead of guessing", () => {
  const repeatPrompt = "Listen and repeat after me";
  assert.equal(globalThis.GKInteraction.requiresAudioTranscript(repeatPrompt, [{ type: "audio", paused: false }]), true);
  assert.equal(globalThis.GKInteraction.requiresAudioTranscript(repeatPrompt, [{ type: "audio", paused: false, captions: [{ cues: ["Buenos días."] }] }]), false);
  assert.equal(globalThis.GKInteraction.requiresAudioTranscript("Repeat: Buenos días.", []), false);
  assert.equal(globalThis.GKInteraction.requiresAudioTranscript("Translate this sentence into Spanish", []), false);
});

test("visible transcript evidence is taken only from lesson caption content or explicit displayed phrases", () => {
  assert.equal(globalThis.GKInteraction.hasUsableSpeechTranscript("", [{ type: "visible-caption", description: "¿Cómo estás?" }]), true);
  assert.equal(globalThis.GKInteraction.hasUsableSpeechTranscript("Say the following: Buenos días.", []), true);
  assert.equal(globalThis.GKInteraction.hasUsableSpeechTranscript("Listen and repeat", []), false);
});

test("lesson DOM evidence includes exact lesson phrase metadata when exposed", () => {
  const phrase = "Buenos días, ¿cómo estás?";
  const evidence = [
    { kind: "visible-accessible-label", text: "Listen and repeat" },
    { kind: "accessible-label", text: phrase, frame: 1 }
  ];
  assert.equal(globalThis.GKInteraction.hasUsableSpeechTranscript(
    "Listen and repeat", evidence.map(item => ({ type: "visible-caption", description: item.text }))
  ), true);
});

test("speaking exercise preferences accept only supported types and recover from empty settings", () => {
  assert.deepEqual(globalThis.GKInteraction.normalizeSpeakingTypes(["read_speak", "unknown", "picture_speak"]), ["read_speak", "picture_speak"]);
  assert.deepEqual(globalThis.GKInteraction.normalizeSpeakingTypes(["not_a_type"]), []);
  assert.deepEqual(globalThis.GKInteraction.normalizeSpeakingTypes(null), ["listen_repeat", "read_speak", "picture_speak", "question_answer"]);
  assert.deepEqual(globalThis.GKInteraction.normalizeSpeakingTypes([]), []);
});
