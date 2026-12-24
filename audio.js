(() => {
  const CHORDS = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [130.81, 164.81, 196.0, 246.94], // Cmaj7
    [220.0, 261.63, 329.63, 392.0], // Am7
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [164.81, 196.0, 246.94, 293.66], // Em7
  ];

  let ctx = null;
  let master = null;
  let padFilter = null;
  let delay = null;
  let playing = false;
  let chordIndex = 0;
  let timer = 0;
  let voices = [];

  function ensureContext() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0;
    padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 980;
    padFilter.Q.value = 0.7;
    delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.46;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    padFilter.connect(master);
    padFilter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(master);
    master.connect(ctx.destination);
  }

  function stopVoices(when) {
    voices.forEach((voice) => {
      try {
        voice.gain.gain.cancelScheduledValues(when);
        voice.gain.gain.setTargetAtTime(0, when, 0.8);
        voice.nodes.forEach((node) => node.stop(when + 3.2));
      } catch (err) {
        /* already stopped */
      }
    });
    voices = [];
  }

  function playTone(freq, start, duration, type, peak, dest) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 1.4);
    gain.gain.setTargetAtTime(peak * 0.72, start + duration * 0.45, 1.6);
    gain.gain.setTargetAtTime(0, start + duration - 0.4, 1.1);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + duration + 2.4);
    voices.push({ nodes: [osc], gain });
  }

  function playChord() {
    if (!playing || !ctx) return;
    const now = ctx.currentTime + 0.05;
    const chord = CHORDS[chordIndex % CHORDS.length];
    chordIndex += 1;
    stopVoices(now);

    chord.forEach((freq, i) => {
      playTone(freq, now, 9.2, "sine", 0.028, padFilter);
      playTone(freq * 1.003, now, 9.2, "triangle", 0.012, padFilter);
      const pianoAt = now + 0.35 + i * 0.55;
      playTone(freq * 2, pianoAt, 4.8, "triangle", 0.035, padFilter);
      playTone(freq * 2.002, pianoAt, 4.8, "sine", 0.02, padFilter);
    });

    timer = window.setTimeout(playChord, 8600);
  }

  async function fadeTo(value, seconds) {
    if (!master || !ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(value, now + seconds);
  }

  async function start() {
    ensureContext();
    if (ctx.state === "suspended") await ctx.resume();
    if (playing) return;
    playing = true;
    chordIndex = 0;
    playChord();
    await fadeTo(0.18, 1.8);
  }

  async function stop() {
    if (!playing) return;
    playing = false;
    window.clearTimeout(timer);
    await fadeTo(0, 1.4);
    window.setTimeout(() => {
      if (!playing) stopVoices(ctx ? ctx.currentTime : 0);
    }, 1500);
  }

  async function toggle() {
    if (playing) {
      await stop();
      return false;
    }
    await start();
    return true;
  }

  window.GalleryAudio = {
    toggle,
    start,
    stop,
    isPlaying: () => playing,
  };
})();
