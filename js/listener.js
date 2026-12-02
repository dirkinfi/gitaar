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
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await this.ctx.resume();
    const source = this.ctx.createMediaStreamSource(this.stream);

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
    const wake = () => this.wake();
    document.addEventListener("pointerdown", wake, true);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);

    this.running = true;
    this.loop();
  }

  wake() {
    if (this.ctx && this.ctx.state !== "running" && this.ctx.state !== "closed") this.ctx.resume().catch(() => {});
  }

  // Korte beschrijving voor de luistertest, om problemen op te sporen.
  status() {
    if (!this.ctx) return "microfoon nog niet gestart";
    const track = this.stream?.getAudioTracks()[0];
    const settings = track?.getSettings?.() ?? {};
    const parts = [`${this.ctx.sampleRate} Hz`, `geluid: ${this.ctx.state}`];
    if (settings.sampleRate && settings.sampleRate !== this.ctx.sampleRate) parts.push(`microfoon ${settings.sampleRate} Hz`);
    if (track) parts.push(`microfoon: ${track.readyState}${track.muted ? ", gedempt" : ""}`);
    return parts.join(" · ");
  }

  stop() {
    this.running = false;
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
