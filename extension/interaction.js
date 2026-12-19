(() => {
  "use strict";
  const ALLOWED_KEYS = new Set([
    "Enter", " ", "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
    "Backspace", "Delete", "Escape"
  ]);

  function isAllowedKey(key) {
    return ALLOWED_KEYS.has(String(key));
  }

  const SPEAKING_TYPES = Object.freeze(["listen_repeat", "read_speak", "picture_speak", "question_answer"]);
  function normalizeSpeakingTypes(value) {
    if (!Array.isArray(value)) return [...SPEAKING_TYPES];
    const selected = SPEAKING_TYPES.filter(type => value.includes(type));
    return selected.length ? selected : [...SPEAKING_TYPES];
  }

  function isRosettaUrl(url) {
    return /^https:\/\/(?:[^/]+\.)?rosettastone\.com\//i.test(String(url || ""));
  }

  function resolveOption(options, answer) {
    const wanted = String(answer ?? "").trim().toLocaleLowerCase();
    if (!wanted || !Array.isArray(options)) return null;
    const matches = options.filter(option => !option.disabled && (
      String(option.label ?? "").trim().toLocaleLowerCase() === wanted ||
      String(option.value ?? "").trim().toLocaleLowerCase() === wanted
    ));
    return matches.length === 1 ? matches[0] : null;
  }

  function validDragIndexes(sourceIndex, targetIndex, length) {
    return Number.isInteger(sourceIndex) && Number.isInteger(targetIndex) &&
      sourceIndex >= 0 && targetIndex >= 0 &&
      sourceIndex < length && targetIndex < length &&
      sourceIndex !== targetIndex;
  }

  function validScreenPoint(x, y, size = 448) {
    return Number.isFinite(x) && Number.isFinite(y) &&
      x >= 0 && y >= 0 && x < size && y < size;
  }

  function validScreenDrag(x1, y1, x2, y2, size = 448) {
    return validScreenPoint(x1, y1, size) && validScreenPoint(x2, y2, size) &&
      (x1 !== x2 || y1 !== y2);
  }

  function canDragBetweenElements(source, destination) {
    if (!source || !destination) return false;
    if (source !== destination) return true;
    return String(source.tagName || "").toUpperCase() === "CANVAS";
  }

  function extractVisibleScores(text) {
    const source = String(text || "");
    const scores = new Set();
    const pattern = /(^|[^\d])(\d{1,3})\s?%(?!\d)/g;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const value = Number(match[2]);
      if (value >= 0 && value <= 100) scores.add(value);
    }
    return Array.from(scores);
  }

  function extractActiveCaptions(tracks) {
    if (!Array.isArray(tracks)) return [];
    return tracks.flatMap(track => {
      if (!track || track.mode === "disabled") return [];
      const cues = Array.from(track.activeCues || [])
        .map(cue => String(cue?.text || "").replace(/\\s+/g, " ").trim())
        .filter(Boolean);
      return cues.length ? [{ kind: String(track.kind || ""), language: String(track.language || ""), cues: cues.slice(0, 8) }] : [];
    });
  }


  function hasUsableSpeechTranscript(text, media) {
    const pageText = String(text || "");
    const items = Array.isArray(media) ? media : [];
    const captionText = items.flatMap(item => {
      if (!item || typeof item !== "object") return [];
      const descriptions = item.type === "visible-caption" ? [item.description] : [];
      const cues = Array.isArray(item.captions)
        ? item.captions.flatMap(track => Array.isArray(track?.cues) ? track.cues : [])
        : [];
      return [...descriptions, ...cues].map(value => String(value || "").trim()).filter(Boolean);
    });
    if (captionText.some(value => value.length >= 2)) return true;

    // A written phrase explicitly attached to a speaking instruction is usable
    // even when the lesson does not expose a caption track.
    const explicitPhrase = /(?:say|speak|repeat|read aloud)(?:\s+(?:this|the following(?: phrase| sentence)?|the phrase|the sentence))?\s*[:：-]\s*[“"']?([\p{L}][^\n]{1,100})/iu;
    return explicitPhrase.test(pageText);
  }

  function requiresAudioTranscript(text, media) {
    const pageText = String(text || "");
    const repeatPrompt = /\b(?:listen and repeat|repeat after me|repeat what you hear|say what you hear|repeat the phrase you hear|repeat the sentence you hear|listen to the phrase and repeat)\b/i.test(pageText);
    return repeatPrompt && !hasUsableSpeechTranscript(pageText, media);
  }

  globalThis.GKInteraction = Object.freeze({
    isAllowedKey,
    normalizeSpeakingTypes,
    isRosettaUrl,
    resolveOption,
    validDragIndexes,
    validScreenPoint,
    validScreenDrag,
    canDragBetweenElements,
    extractActiveCaptions,
    hasUsableSpeechTranscript,
    requiresAudioTranscript,
    extractVisibleScores
  });
})();
