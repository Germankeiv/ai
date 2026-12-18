(() => {
  "use strict";
  const ALLOWED_KEYS = new Set([
    "Enter", " ", "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
    "Backspace", "Delete", "Escape"
  ]);

  function isAllowedKey(key) {
    return ALLOWED_KEYS.has(String(key));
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

  globalThis.GKInteraction = Object.freeze({
    isAllowedKey,
    resolveOption,
    validDragIndexes
  });
})();
