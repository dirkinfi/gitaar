// Luistert via de microfoon en levert ongeveer 60 keer per seconde een meting:
// volume, toonhoogte, hoe duidelijk de toon is, en (als dat nodig is) het spectrum.

import { PitchDetector } from "../vendor/pitchy.js";

const PITCH_SIZE = 2048; // ~43 ms: genoeg voor de dikke E-snaar (82 Hz)
const SPECTRUM_SIZE = 8192; // ~170 ms: fijn genoeg voor dubbelgrepen, kort genoeg om de vorige noot te vergeten

export class Listener {
  constructor(onFrame) {
    this.onFrame = onFrame;
    this.running = false;
    this.wantSpectrum = () => false;
  }

  // Moet vanuit een tik op een knop worden aangeroepen, anders weigert iPadOS de microfoon.
  // Twee keer snel achter elkaar aanroepen start maar één keer.
  start() {
    if (!this.startPromise) {
      this.startPromise = this.startOnce().catch((e) => {
        this.startPromise = null;
        throw e;
      });
    }
    return this.startPromise;
  }

  async startOnce() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Deze browser kan de microfoon niet gebruiken. Open de app in Safari.");
    }
    // Eerst de microfoon, daarna pas de geluidsverbinding. Andersom levert de microfoon
    // op de iPad soms alleen stilte (de verbinding is dan al ingesteld op alleen afspelen).
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    // Dezelfde samplerate als de microfoon: als die verschillen, rekent iPadOS soms verkeerd om
    // en klinkt alles een stukje hoger of lager (de app hoort dan verkeerde noten).
    const micRate = this.stream.getAudioTracks()[0]?.getSettings?.().sampleRate;
    try {
      this.ctx = micRate ? new AudioCtx({ sampleRate: micRate }) : new AudioCtx();
    } catch {
      this.ctx = new AudioCtx();
    }
    await this.ctx.resume().catch(() => {});
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.source = source;

    this.pitchAnalyser = this.ctx.createAnalyser();
    this.pitchAnalyser.fftSize = PITCH_SIZE;
    source.connect(this.pitchAnalyser);

    this.spectrumAnalyser = this.ctx.createAnalyser();
    this.spectrumAnalyser.fftSize = SPECTRUM_SIZE;
    this.spectrumAnalyser.smoothingTimeConstant = 0;
    source.connect(this.spectrumAnalyser);

    this.samples = new Float32Array(PITCH_SIZE);
    this.spectrum = new Float32Array(SPECTRUM_SIZE / 2);
    this.detector = PitchDetector.forFloat32Array(PITCH_SIZE);
    this.detector.clarityThreshold = 0.5; // zelf filteren we strenger, per gevoeligheid
    this.detector.minVolumeAbsolute = 0.001;

    // iPadOS zet het geluid soms stil (ander geluid, app even weg, scherm uit).
    // Bij de volgende tik of terugkomst starten we het weer.
    if (!this.wakeHandlers) {
      this.wakeHandlers = true;
      const wake = () => this.wake();
      document.addEventListener("pointerdown", wake, true);
      document.addEventListener("visibilitychange", wake);
      window.addEventListener("pageshow", wake);
    }

    this.startedAt = performance.now();
    this.zeroSince = null;
    this.restarts = this.restarts ?? 0;
    this.running = true;
    this.loop();
  }

  // Alles opnieuw opstarten: nieuwe microfoon en nieuwe geluidsverbinding.
  async restart() {
    if (this.restarting) return;
    this.restarting = true;
    this.restarts = (this.restarts ?? 0) + 1;
    try {
      this.stop();
      await this.start();
    } catch {
      // lukt het niet, dan bij de volgende tik nog eens
    } finally {
      this.restarting = false;
    }
  }

  // Levert de microfoon al een tijdje alleen nullen, of is hij afgesloten?
  get micDead() {
    const track = this.stream?.getAudioTracks()[0];
    if (track && track.readyState === "ended") return true;
    return this.zeroSince !== null && performance.now() - this.zeroSince > 1000;
  }

  wake() {
    if (!this.ctx || this.restarting) return;
    if (this.micDead) {
      this.restart();
      return;
    }
    if (this.ctx.state !== "running" && this.ctx.state !== "closed") this.ctx.resume().catch(() => {});
  }

  // Korte beschrijving voor de luistertest, om problemen op te sporen.
  status() {
    if (!this.ctx) return "microfoon nog niet gestart";
    const track = this.stream?.getAudioTracks()[0];
    const settings = track?.getSettings?.() ?? {};
    const parts = [`${this.ctx.sampleRate} Hz`, `geluid: ${this.ctx.state}`];
    parts.push(`microfoon ${settings.sampleRate ? `${settings.sampleRate} Hz` : "onbekend"}`);
    if (track) parts.push(`microfoon: ${track.readyState}${track.muted ? ", gedempt" : ""}`);
    if (this.micDead) parts.push("microfoon geeft stilte, tik op het scherm");
    if (this.restarts) parts.push(`${this.restarts}× herstart`);
    return parts.join(" · ");
  }

  stop() {
    this.running = false;
    this.source?.disconnect();
    this.startPromise = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
  }

  loop() {
    if (!this.running) return;
    this.pitchAnalyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (let i = 0; i < this.samples.length; i++) sum += this.samples[i] * this.samples[i];
    const rms = Math.sqrt(sum / this.samples.length);
    // Echte stilte bestaat niet: een microfoon ruist altijd een beetje. Precies nul is een storing.
    const now = performance.now();
    if (sum === 0) this.zeroSince ??= now;
    else this.zeroSince = null;
    // Eén keer vanzelf opnieuw proberen; daarna bij de volgende tik.
    if (this.micDead && this.restarts === 0 && now - this.startedAt > 1500) {
      this.restart();
      return;
    }
    const [freq, clarity] = this.detector.findPitch(this.samples, this.ctx.sampleRate);

    const frame = { t: performance.now(), rms, freq, clarity };
    if (this.wantSpectrum()) {
      this.spectrumAnalyser.getFloatFrequencyData(this.spectrum);
      frame.spectrum = this.spectrum;
      frame.sampleRate = this.ctx.sampleRate;
      frame.fftSize = SPECTRUM_SIZE;
    }
    this.onFrame(frame);
    requestAnimationFrame(() => this.loop());
  }
}
