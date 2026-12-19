(() => {
  "use strict";
  if (window.__gkRosettaMicBridge) return;
  window.__gkRosettaMicBridge = true;

  let micOutput = null;
  const patched = { getUserMedia: false };
  const send = (type, detail = {}) => {
    try { window.postMessage({ source: "GK_MAIN_WORLD", type, ...detail }, "*"); } catch (_) {}
  };

  function resample(input, fromRate, toRate) {
    if (fromRate === toRate) return input;
    const length = Math.max(1, Math.ceil(input.length * toRate / fromRate));
    const output = new Float32Array(length);
    const ratio = fromRate / toRate;
    for (let i = 0; i < length; i++) {
      const position = i * ratio;
      const left = Math.min(input.length - 1, Math.floor(position));
      const right = Math.min(input.length - 1, left + 1);
      const fraction = position - left;
      output[i] = input[left] * (1 - fraction) + input[right] * fraction;
    }
    return output;
  }

  const mediaDevices = navigator.mediaDevices;
  if (mediaDevices && typeof mediaDevices.getUserMedia === "function") {
    const originalGetUserMedia = mediaDevices.getUserMedia.bind(mediaDevices);
    try {
      const wrappedGetUserMedia = async constraints => {
        const stream = await originalGetUserMedia(constraints);
        if (!constraints || !constraints.audio || !stream.getAudioTracks().length) return stream;
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!AudioContextClass) throw Error("Web Audio is unavailable in this frame.");
          const context = new AudioContextClass();
          if (context.state === "suspended") await context.resume();
          // Privacy mode: Rosetta receives a synthetic audio-only track.
          // Do not connect the physical microphone source to this destination.
          const physicalMicTracks = stream.getAudioTracks();
          const destination = context.createMediaStreamDestination();
          const outputTrack = destination.stream.getAudioTracks()[0];
          const cleanup = () => {
            if (micOutput?.destination === destination) micOutput = null;
            try { physicalMicTracks.forEach(track => { if (track.readyState === "live") track.stop(); }); } catch (_) {}
            try { context.close().catch(() => {}); } catch (_) {}
          };
          // Release the real microphone immediately; the generated destination
          // track remains live and receives only audio added by this extension.
          try { physicalMicTracks.forEach(track => track.stop()); } catch (_) {}
          try {
            const originalStop = outputTrack.stop.bind(outputTrack);
            outputTrack.stop = () => { originalStop(); cleanup(); };
          } catch (_) {}
          outputTrack.addEventListener("ended", cleanup, { once: true });
          micOutput = { context, destination, originalStream: stream };
          const combined = new MediaStream([...stream.getVideoTracks(), outputTrack]);
          send("GK_MIC_READY", { sampleRate: context.sampleRate });
          return combined;
        } catch (error) {
          send("GK_MIC_ERROR", { message: String(error?.message || error).slice(0, 180) });
          return stream;
        }
      };
      // Defining an own method is more reliable than assignment on browser
      // MediaDevices implementations whose prototype accessor is non-writable.
      Object.defineProperty(mediaDevices, "getUserMedia", {
        configurable: true, enumerable: true, writable: true, value: wrappedGetUserMedia
      });
      patched.getUserMedia = mediaDevices.getUserMedia === wrappedGetUserMedia;
      if (!patched.getUserMedia) throw Error("Could not install the Rosetta microphone audio bridge.");
    } catch (error) {
      send("GK_MIC_ERROR", { message: "Could not connect the local speech mixer: " + String(error?.message || error).slice(0, 150) });
    }
  }

  window.addEventListener("message", event => {
    if (event.source !== window || event.data?.source !== "GK_EXTENSION") return;
    const data = event.data;
    if (data.type === "GK_QUERY_MIC_BRIDGE") {
      send(micOutput ? "GK_MIC_READY" : "GK_MIC_NOT_READY", {
        sampleRate: micOutput?.context?.sampleRate || null
      });
      return;
    }
    if (data.type !== "GK_PLAY_SYNTHETIC_SPEECH") return;
    if (!micOutput) {
      send("GK_MIC_AUDIO_ERROR", { id: data.id, message: "Rosetta has not opened a microphone stream in this frame." });
      return;
    }
    try {
      const samples = data.audio instanceof ArrayBuffer ? new Float32Array(data.audio) : null;
      const sourceRate = Number(data.samplingRate);
      if (!samples || !samples.length || samples.length > sourceRate * 60 ||
          !Number.isFinite(sourceRate) || sourceRate < 8000 || sourceRate > 96000) {
        throw Error("The generated Spanish audio data is invalid.");
      }
      const context = micOutput.context;
      const prepared = resample(samples, sourceRate, context.sampleRate);
      const buffer = context.createBuffer(1, prepared.length, context.sampleRate);
      buffer.copyToChannel(prepared, 0);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(micOutput.destination);
      source.onended = () => send("GK_MIC_AUDIO_PLAYED", { id: data.id });
      const start = () => {
        try { source.start(); }
        catch (error) { send("GK_MIC_AUDIO_ERROR", { id: data.id, message: String(error?.message || error) }); }
      };
      if (context.state === "suspended") context.resume().then(start).catch(error =>
        send("GK_MIC_AUDIO_ERROR", { id: data.id, message: String(error?.message || error) })
      );
      else start();
    } catch (error) {
      send("GK_MIC_AUDIO_ERROR", { id: data.id, message: String(error?.message || error).slice(0, 180) });
    }
  });
})();