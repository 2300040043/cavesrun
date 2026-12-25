import type { GameSettings, MapId } from './types';

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface AmbientTrackProfile {
  name: string;
  rootMidi: number;
  scale: number[]; // Intervals in semitones relative to rootMidi
  chords: number[][]; // 4-chord progression of scale-degree offsets
  bpm: number; // Slow relaxing pulse (48..72)
  padCutoff: number;
  padWaveA: OscillatorType;
  padWaveB: OscillatorType;
  voiceStyle: 'harp' | 'piano' | 'kalimba' | 'bell' | 'celesta' | 'glass' | 'bowed';
  melodyOctave: number; // Offset in semitones (0, +12, -12)
  melodyRestChance: number; // Space for calm breathing room
  reverbSend: number; // 0..1
  windBaseHz: number;
  envFeatures: Array<'drips' | 'waterfall' | 'chimes' | 'bubbles' | 'lava' | 'ice'>;
}

/**
 * 10 distinct, peaceful, relaxing ambient musical profiles designed for calm focus.
 * Zero aggressive drums, zero harsh leads — soft felt piano, harp, celesta, kalimba & evolving pads.
 */
const TRACK_PROFILES: Record<MapId, AmbientTrackProfile> = {
  crystal: {
    name: 'Crystal Resonance',
    rootMidi: 50, // D3
    scale: [0, 2, 4, 7, 9, 12, 14, 16, 19],
    chords: [
      [0, 2, 4, 6],
      [4, 6, 8, 10],
      [2, 4, 6, 8],
      [3, 5, 7, 9],
    ],
    bpm: 58,
    padCutoff: 780,
    padWaveA: 'sine',
    padWaveB: 'triangle',
    voiceStyle: 'piano',
    melodyOctave: 12,
    melodyRestChance: 0.34,
    reverbSend: 0.65,
    windBaseHz: 520,
    envFeatures: ['drips', 'chimes', 'waterfall'],
  },
  jungle: {
    name: 'Emerald Canopy',
    rootMidi: 55, // G3
    scale: [0, 2, 4, 7, 9, 12, 14, 16],
    chords: [
      [0, 2, 4, 5],
      [3, 5, 7, 9],
      [1, 3, 5, 7],
      [4, 6, 7, 9],
    ],
    bpm: 64,
    padCutoff: 690,
    padWaveA: 'triangle',
    padWaveB: 'sine',
    voiceStyle: 'kalimba',
    melodyOctave: 12,
    melodyRestChance: 0.28,
    reverbSend: 0.5,
    windBaseHz: 460,
    envFeatures: ['waterfall', 'drips'],
  },
  lava: {
    name: 'Warm Caldera',
    rootMidi: 50, // D3 (rich warm low registers)
    scale: [0, 2, 3, 5, 7, 10, 12, 14],
    chords: [
      [0, 2, 4, 6],
      [5, 7, 9, 11],
      [3, 5, 7, 9],
      [4, 6, 8, 10],
    ],
    bpm: 48,
    padCutoff: 420,
    padWaveA: 'triangle',
    padWaveB: 'sine',
    voiceStyle: 'bowed',
    melodyOctave: 0,
    melodyRestChance: 0.44,
    reverbSend: 0.7,
    windBaseHz: 240,
    envFeatures: ['lava'],
  },
  frozen: {
    name: 'Glacial Stillness',
    rootMidi: 60, // C4 Lydian calm
    scale: [0, 2, 4, 6, 7, 9, 11, 12, 14],
    chords: [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
      [4, 6, 8, 10],
      [3, 5, 7, 9],
    ],
    bpm: 52,
    padCutoff: 920,
    padWaveA: 'sine',
    padWaveB: 'sine',
    voiceStyle: 'bell',
    melodyOctave: 12,
    melodyRestChance: 0.42,
    reverbSend: 0.78,
    windBaseHz: 680,
    envFeatures: ['chimes', 'ice'],
  },
  golden: {
    name: 'Sanctum of Dawn',
    rootMidi: 50, // D3 Lydian serene temple
    scale: [0, 2, 4, 6, 7, 9, 11, 12, 14],
    chords: [
      [0, 2, 4, 5],
      [2, 4, 6, 7],
      [4, 6, 7, 9],
      [3, 5, 7, 8],
    ],
    bpm: 56,
    padCutoff: 740,
    padWaveA: 'triangle',
    padWaveB: 'sine',
    voiceStyle: 'harp',
    melodyOctave: 12,
    melodyRestChance: 0.3,
    reverbSend: 0.68,
    windBaseHz: 390,
    envFeatures: ['chimes'],
  },
  shadow: {
    name: 'Velvet Twilight',
    rootMidi: 52, // E3 minor peaceful
    scale: [0, 2, 3, 5, 7, 8, 10, 12, 14],
    chords: [
      [0, 2, 4, 6],
      [5, 7, 9, 11],
      [2, 4, 6, 8],
      [4, 6, 8, 10],
    ],
    bpm: 50,
    padCutoff: 540,
    padWaveA: 'sine',
    padWaveB: 'triangle',
    voiceStyle: 'piano',
    melodyOctave: 12,
    melodyRestChance: 0.46,
    reverbSend: 0.74,
    windBaseHz: 310,
    envFeatures: ['drips'],
  },
  ocean: {
    name: 'Pelagic Drift',
    rootMidi: 54, // F#3 calm underwater
    scale: [0, 2, 4, 7, 9, 11, 12, 14],
    chords: [
      [0, 2, 4, 6],
      [4, 6, 7, 9],
      [2, 4, 6, 8],
      [3, 5, 7, 9],
    ],
    bpm: 52,
    padCutoff: 490,
    padWaveA: 'sine',
    padWaveB: 'sine',
    voiceStyle: 'harp',
    melodyOctave: 12,
    melodyRestChance: 0.36,
    reverbSend: 0.78,
    windBaseHz: 280,
    envFeatures: ['bubbles', 'drips'],
  },
  alien: {
    name: 'Bioluminescent Dream',
    rootMidi: 54, // F#3 Lydian dreamy
    scale: [0, 2, 4, 6, 7, 11, 12, 14],
    chords: [
      [0, 2, 4, 5],
      [3, 5, 7, 8],
      [2, 4, 6, 7],
      [5, 7, 8, 10],
    ],
    bpm: 60,
    padCutoff: 880,
    padWaveA: 'sine',
    padWaveB: 'triangle',
    voiceStyle: 'glass',
    melodyOctave: 12,
    melodyRestChance: 0.38,
    reverbSend: 0.76,
    windBaseHz: 560,
    envFeatures: ['chimes', 'bubbles'],
  },
  haunted: {
    name: 'Mist Lantern Lullaby',
    rootMidi: 53, // F3 minor mysterious yet gentle
    scale: [0, 2, 3, 5, 7, 8, 10, 12, 14],
    chords: [
      [0, 2, 4, 6],
      [3, 5, 7, 9],
      [5, 7, 9, 10],
      [4, 6, 8, 10],
    ],
    bpm: 49,
    padCutoff: 580,
    padWaveA: 'sine',
    padWaveB: 'triangle',
    voiceStyle: 'celesta',
    melodyOctave: 12,
    melodyRestChance: 0.48,
    reverbSend: 0.82,
    windBaseHz: 410,
    envFeatures: ['drips'],
  },
  galaxy: {
    name: 'Astral Drift',
    rootMidi: 49, // C#3 vast cosmic major 7th
    scale: [0, 4, 7, 9, 11, 12, 16, 19],
    chords: [
      [0, 2, 4, 5],
      [3, 5, 6, 8],
      [1, 3, 5, 7],
      [4, 5, 7, 9],
    ],
    bpm: 46,
    padCutoff: 1020,
    padWaveA: 'sine',
    padWaveB: 'sine',
    voiceStyle: 'glass',
    melodyOctave: 24,
    melodyRestChance: 0.44,
    reverbSend: 0.86,
    windBaseHz: 620,
    envFeatures: ['chimes'],
  },
};

type MusicPhaseMode = 'menu' | 'playing' | 'paused' | 'gameover';

/**
 * 100% live procedural Web Audio API relaxing music & environmental sound engine.
 * - Soft algorithmic stereo hall reverb & dynamics compressor (no clipping, no sudden loudness).
 * - Seamless continuous scheduler for all 10 unique map soundtracks with smooth crossfading.
 * - Dynamic speed-reactive wind, cave drips, waterfall rush, bubbles, crystal chimes, lava & ice ambience.
 * - Automatic gentle ducking when important gameplay cues play.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private musicFadeGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private sfxMasterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturnGain: GainNode | null = null;

  // Continuous speed-reactive cave wind bed
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // Continuous waterfall / lava bed
  private bedSource: AudioBufferSourceNode | null = null;
  private bedFilter: BiquadFilterNode | null = null;
  private bedGain: GainNode | null = null;

  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;

  private settings: GameSettings;
  private currentMap: MapId = 'crystal';
  private phaseMode: MusicPhaseMode = 'menu';
  private unlocked = false;

  // Continuous scheduler state (seamless looping with zero restarts)
  private musicTimer: number | null = null;
  private envTimer: number | null = null;
  private chordIndex = 0;
  private beatStep = 0;
  private lastWhooshTime = 0;
  private lastFlapTime = 0;
  private crystalCombo = 0;
  private lastCrystalTime = 0;
  private speedRatio = 0;
  private duckReleaseTimer: number | null = null;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Master dynamics compressor so audio always feels silky, balanced, and never harsh
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.025;
      this.compressor.release.value = 0.25;

      this.masterGain = this.ctx.createGain();
      this.musicMasterGain = this.ctx.createGain();
      this.musicFadeGain = this.ctx.createGain();
      this.musicDuckGain = this.ctx.createGain();
      this.sfxMasterGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      // Lush generated stereo hall reverb (2.8s smooth exponential decay)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createReverbImpulse(2.8, 2.3);
      this.reverbReturnGain = this.ctx.createGain();
      this.reverbReturnGain.gain.value = 0.42;

      // Music signal chain: voice -> musicDuckGain -> musicFadeGain -> musicMasterGain -> masterGain
      this.musicDuckGain.gain.value = 1.0;
      this.musicFadeGain.gain.value = 0.001;
      this.musicDuckGain.connect(this.musicFadeGain);
      this.musicFadeGain.connect(this.musicMasterGain);
      this.musicMasterGain.connect(this.masterGain);

      // Reverb return feeds into musicFadeGain & subtle master warmth
      this.reverbNode.connect(this.reverbReturnGain);
      this.reverbReturnGain.connect(this.masterGain);

      // SFX & ambience chains
      this.ambienceGain.connect(this.sfxMasterGain);
      this.sfxMasterGain.connect(this.masterGain);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.createNoiseBuffers();
      this.startAmbienceBeds();
      this.applyVolumes();
      this.unlocked = true;

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      this.applyPhaseFade(this.phaseMode);
      this.startMusicScheduler();
      this.startEnvScheduler();
    } catch {
      // Restricted browser audio fallback
    }
  }

  private createReverbImpulse(durationSec: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay) * Math.min(1, i / (ctx.sampleRate * 0.018));
        // Soft low-passed noise tail for cozy cave acoustics without metallic hiss
        const raw = Math.random() * 2 - 1;
        lp = lp * 0.62 + raw * 0.38;
        data[i] = lp * env * 0.72;
      }
    }
    return buffer;
  }

  private createNoiseBuffers(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 3.0);

    // Pink-ish warm noise buffer (Paul Kellet approximation)
    const pink = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = pink.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.085;
        b6 = w * 0.115926;
      }
    }
    this.pinkNoiseBuffer = pink;

    // Gentle white noise buffer for delicate clicks / sparkles
    const white = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const wd = white.getChannelData(0);
    for (let i = 0; i < wd.length; i++) {
      wd[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = white;
  }

  private startAmbienceBeds(): void {
    if (!this.ctx || !this.pinkNoiseBuffer || !this.ambienceGain) return;
    const profile = TRACK_PROFILES[this.currentMap];

    // 1. Continuous gentle cave wind modulated by flying speed
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = profile.windBaseHz;
    this.windFilter.Q.value = 0.75;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.05;

    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = this.pinkNoiseBuffer;
    this.windSource.loop = true;
    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.ambienceGain);
    this.windSource.start();

    // 2. Map-specific soft waterfall / subterranean lava bed
    this.bedFilter = this.ctx.createBiquadFilter();
    this.bedFilter.type = 'lowpass';
    this.bedFilter.frequency.value = 320;
    this.bedFilter.Q.value = 0.6;

    this.bedGain = this.ctx.createGain();
    this.bedGain.gain.value = 0.001;

    this.bedSource = this.ctx.createBufferSource();
    this.bedSource.buffer = this.pinkNoiseBuffer;
    this.bedSource.loop = true;
    this.bedSource.connect(this.bedFilter);
    this.bedFilter.connect(this.bedGain);
    this.bedGain.connect(this.ambienceGain);
    this.bedSource.start();

    this.updateAmbienceBedForMap(this.currentMap);
  }

  private updateAmbienceBedForMap(mapId: MapId): void {
    if (!this.ctx || !this.bedFilter || !this.bedGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    const profile = TRACK_PROFILES[mapId];

    const targetWindFreq = profile.windBaseHz + this.speedRatio * 340;
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.35);

    if (profile.envFeatures.includes('waterfall')) {
      this.bedFilter.frequency.setTargetAtTime(620, now, 0.5);
      this.bedGain.gain.setTargetAtTime(this.phaseMode === 'playing' ? 0.095 : 0.045, now, 0.6);
    } else if (profile.envFeatures.includes('lava')) {
      this.bedFilter.frequency.setTargetAtTime(145, now, 0.5);
      this.bedGain.gain.setTargetAtTime(this.phaseMode === 'playing' ? 0.14 : 0.065, now, 0.6);
    } else if (profile.envFeatures.includes('bubbles')) {
      this.bedFilter.frequency.setTargetAtTime(220, now, 0.5);
      this.bedGain.gain.setTargetAtTime(this.phaseMode === 'playing' ? 0.065 : 0.032, now, 0.6);
    } else {
      this.bedGain.gain.setTargetAtTime(0.001, now, 0.5);
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicMasterGain || !this.sfxMasterGain || !this.reverbReturnGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    const music = this.settings.musicEnabled ? this.settings.musicVolume * 0.58 : 0;
    const sfx = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.72 : 0;

    this.masterGain.gain.setTargetAtTime(master, now, 0.045);
    this.musicMasterGain.gain.setTargetAtTime(music, now, 0.08);
    this.sfxMasterGain.gain.setTargetAtTime(sfx, now, 0.045);
    // Keep reverb return proportional to active audio channels
    const activeRev = this.settings.muted ? 0 : Math.max(music * 0.85, sfx * 0.4);
    this.reverbReturnGain.gain.setTargetAtTime(Math.min(0.45, activeRev), now, 0.08);
  }

  /**
   * Smoothly modulates ambient cave wind and flying air rush based on gameplay speed (0..1).
   */
  public setSpeedFactor(speedRatio: number, isPlaying: boolean): void {
    this.speedRatio = Math.max(0, Math.min(1, speedRatio));
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    const profile = TRACK_PROFILES[this.currentMap];
    const targetFreq = profile.windBaseHz + (isPlaying ? 180 + this.speedRatio * 480 : 0);
    const targetVol = isPlaying ? 0.075 + this.speedRatio * 0.145 : 0.038;
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.18);
    this.windGain.gain.setTargetAtTime(targetVol, now, 0.18);
  }

  public setMap(mapId: MapId): void {
    if (this.currentMap === mapId) return;
    this.currentMap = mapId;
    this.chordIndex = 0;
    this.beatStep = 0;
    if (!this.ctx) return;

    // Gentle dip & crossfade bloom into new map's harmonic atmosphere
    if (this.musicDuckGain) {
      const now = this.ctx.currentTime;
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setTargetAtTime(0.45, now, 0.12);
      this.musicDuckGain.gain.setTargetAtTime(1.0, now + 0.32, 0.45);
    }

    this.updateAmbienceBedForMap(mapId);
    // Play a subtle soft welcome chord immediately on map transition
    if (this.ctx.state === 'running' && this.settings.musicEnabled && !this.settings.muted) {
      this.playPadChord(TRACK_PROFILES[mapId], 0);
    }
  }

  public setPhaseMode(mode: MusicPhaseMode): void {
    this.phaseMode = mode;
    this.applyPhaseFade(mode);
    this.updateAmbienceBedForMap(this.currentMap);
  }

  /** Cleanly suspends/resumes AudioContext when the tab goes background/foreground. */
  public setHidden(hidden: boolean): void {
    if (!this.ctx || this.ctx.state === 'closed') return;
    try {
      if (hidden && this.ctx.state === 'running') {
        void this.ctx.suspend();
      } else if (!hidden && this.ctx.state === 'suspended' && !this.settings.muted) {
        void this.ctx.resume();
      }
    } catch {
      // Safe no-op on browsers blocking resume outside a user gesture
    }
  }

  /** Backward-compatible helper used by existing callers. */
  public setIntensity(isActiveRun: boolean): void {
    this.setPhaseMode(isActiveRun ? 'playing' : 'menu');
  }

  private applyPhaseFade(mode: MusicPhaseMode): void {
    if (!this.ctx || !this.musicFadeGain) return;
    const now = this.ctx.currentTime;
    let target = 0.45;
    let timeConstant = 0.55;
    if (mode === 'playing') {
      target = 1.0;
      timeConstant = 0.65;
    } else if (mode === 'paused') {
      target = 0.24;
      timeConstant = 0.28;
    } else if (mode === 'gameover') {
      target = 0.28;
      timeConstant = 0.45;
    } else {
      // Soft calm ambience on main menu
      target = 0.42;
      timeConstant = 0.7;
    }
    this.musicFadeGain.gain.setTargetAtTime(target, now, timeConstant);
  }

  /**
   * Softly ducks background music briefly when an important gameplay SFX plays.
   */
  private duckMusic(amount = 0.74, holdMs = 260): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(amount, now, 0.03);
    if (this.duckReleaseTimer !== null) window.clearTimeout(this.duckReleaseTimer);
    this.duckReleaseTimer = window.setTimeout(() => {
      if (!this.ctx || !this.musicDuckGain) return;
      this.musicDuckGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.28);
    }, holdMs);
  }

  private startMusicScheduler(): void {
    if (this.musicTimer !== null || !this.ctx) return;

    const tick = () => {
      if (!this.ctx) return;
      const profile = TRACK_PROFILES[this.currentMap];
      const beatMs = (60 / profile.bpm) * 1000;

      if (this.ctx.state === 'running' && this.settings.musicEnabled && !this.settings.muted && this.settings.musicVolume > 0.01) {
        // Every 4 beats: breathe into a new lush evolving chord pad
        if (this.beatStep % 4 === 0) {
          this.playPadChord(profile, this.chordIndex % profile.chords.length);
          this.chordIndex++;
        }

        // Sparse peaceful melody notes (leave natural silence between phrases!)
        const playNote = this.beatStep % 2 === 0 || Math.random() > profile.melodyRestChance;
        if (playNote && Math.random() > profile.melodyRestChance * 0.65) {
          const currentChord = profile.chords[(Math.max(0, this.chordIndex - 1)) % profile.chords.length];
          const useChordTone = Math.random() < 0.7;
          const deg = useChordTone
            ? currentChord[Math.floor(Math.random() * currentChord.length)]
            : Math.floor(Math.random() * profile.scale.length);
          const interval = profile.scale[deg % profile.scale.length] + (deg >= profile.scale.length ? 12 : 0);
          const freq = midiToHz(profile.rootMidi + interval + profile.melodyOctave);
          this.playMelodyVoice(profile, freq, (beatMs / 1000) * (1.8 + Math.random() * 1.4));
        }

        // Occasional delicate high shimmer fifth on crystal/frozen/galaxy/golden
        if (
          this.beatStep % 8 === 4 &&
          (this.currentMap === 'crystal' ||
            this.currentMap === 'frozen' ||
            this.currentMap === 'galaxy' ||
            this.currentMap === 'golden')
        ) {
          const highFreq = midiToHz(profile.rootMidi + 24 + profile.scale[Math.floor(Math.random() * 4)]);
          this.playBellSparkle(highFreq, 2.2, 0.032, profile.reverbSend);
        }

        this.beatStep++;
      }

      this.musicTimer = window.setTimeout(tick, beatMs);
    };

    tick();
  }

  private playPadChord(profile: AmbientTrackProfile, chordIdx: number): void {
    if (!this.ctx || !this.musicDuckGain || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    const chord = profile.chords[chordIdx % profile.chords.length];
    const barSec = (60 / profile.bpm) * 4;
    const attack = 1.45;
    const release = 2.6;
    const totalDur = barSec + release;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(profile.padCutoff * 0.72, now);
    filter.frequency.linearRampToValueAtTime(profile.padCutoff * 1.15, now + barSec * 0.5);
    filter.frequency.linearRampToValueAtTime(profile.padCutoff * 0.75, now + totalDur);
    filter.Q.value = 0.85;

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.linearRampToValueAtTime(0.088, now + attack);
    padGain.gain.setValueAtTime(0.082, now + barSec * 0.78);
    padGain.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    const revSend = this.ctx.createGain();
    revSend.gain.value = profile.reverbSend * 0.55;

    filter.connect(padGain);
    padGain.connect(this.musicDuckGain);
    padGain.connect(revSend);
    revSend.connect(this.reverbNode);

    chord.slice(0, 3).forEach((deg, idx) => {
      if (!this.ctx) return;
      const semi = profile.scale[deg % profile.scale.length] + (deg >= profile.scale.length ? 12 : 0);
      const freq = midiToHz(profile.rootMidi + semi - (idx === 0 ? 12 : 0));

      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? profile.padWaveA : profile.padWaveB;
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.value = (idx - 1) * 5.5; // Warm subtle chorus spread
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + totalDur + 0.08);
    });
  }

  private playMelodyVoice(profile: AmbientTrackProfile, freq: number, durSec: number): void {
    if (!this.ctx || !this.musicDuckGain || !this.reverbNode) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const revSend = this.ctx.createGain();

    let attack = 0.035;
    let peak = 0.09;
    filter.type = 'lowpass';

    switch (profile.voiceStyle) {
      case 'piano':
        osc.type = 'triangle';
        oscHarm.type = 'sine';
        oscHarm.frequency.setValueAtTime(freq * 2, now);
        filter.frequency.setValueAtTime(1450, now);
        filter.frequency.exponentialRampToValueAtTime(420, now + durSec);
        attack = 0.022;
        peak = 0.085;
        break;
      case 'kalimba':
        osc.type = 'sine';
        oscHarm.type = 'triangle';
        oscHarm.frequency.setValueAtTime(freq * 3, now);
        filter.frequency.setValueAtTime(1600, now);
        filter.frequency.exponentialRampToValueAtTime(600, now + durSec * 0.5);
        attack = 0.012;
        peak = 0.095;
        durSec *= 0.72;
        break;
      case 'bell':
      case 'celesta':
        osc.type = 'sine';
        oscHarm.type = 'sine';
        oscHarm.frequency.setValueAtTime(freq * 2.002, now);
        filter.frequency.value = 2400;
        attack = 0.014;
        peak = 0.068;
        break;
      case 'glass':
        osc.type = 'sine';
        oscHarm.type = 'triangle';
        oscHarm.frequency.setValueAtTime(freq * 2.996, now);
        filter.frequency.value = 2100;
        attack = 0.14;
        peak = 0.058;
        durSec *= 1.25;
        break;
      case 'bowed':
        osc.type = 'triangle';
        oscHarm.type = 'sine';
        oscHarm.frequency.setValueAtTime(freq * 0.5, now);
        filter.frequency.setValueAtTime(520, now);
        attack = 0.42;
        peak = 0.082;
        durSec *= 1.35;
        break;
      default: // harp
        osc.type = 'triangle';
        oscHarm.type = 'sine';
        oscHarm.frequency.setValueAtTime(freq * 2, now);
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(620, now + durSec * 0.7);
        attack = 0.016;
        peak = 0.085;
        break;
    }

    osc.frequency.setValueAtTime(freq, now);
    const harmGain = this.ctx.createGain();
    harmGain.gain.value = profile.voiceStyle === 'glass' || profile.voiceStyle === 'bell' ? 0.28 : 0.18;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    revSend.gain.value = profile.reverbSend * 0.65;

    osc.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicDuckGain);
    gain.connect(revSend);
    revSend.connect(this.reverbNode);

    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + durSec + 0.08);
    oscHarm.stop(now + durSec + 0.08);
  }

  private playBellSparkle(freq: number, durSec: number, peak: number, revAmount: number): void {
    if (!this.ctx || !this.musicDuckGain || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const rev = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
    rev.gain.value = revAmount;
    osc.connect(gain);
    gain.connect(this.musicDuckGain);
    gain.connect(rev);
    rev.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + durSec + 0.08);
  }

  private startEnvScheduler(): void {
    if (this.envTimer !== null || !this.ctx) return;

    const triggerEnv = () => {
      if (!this.ctx) return;
      const profile = TRACK_PROFILES[this.currentMap];

      if (
        this.ctx.state === 'running' &&
        this.settings.sfxEnabled &&
        !this.settings.muted &&
        this.settings.sfxVolume > 0.02 &&
        this.phaseMode !== 'paused'
      ) {
        const feat = profile.envFeatures[Math.floor(Math.random() * profile.envFeatures.length)];
        if (feat === 'drips') this.playWaterDrip();
        else if (feat === 'chimes') this.playCrystalAmbientChime(profile);
        else if (feat === 'bubbles') this.playBubblePop();
        else if (feat === 'lava') this.playLavaEmberCrackle();
        else if (feat === 'ice') this.playIceCreak();
      }

      const nextMs = 1700 + Math.random() * 2900;
      this.envTimer = window.setTimeout(triggerEnv, nextMs);
    };

    this.envTimer = window.setTimeout(triggerEnv, 1400);
  }

  private playWaterDrip(): void {
    if (!this.ctx || !this.ambienceGain || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const rev = this.ctx.createGain();
    const base = 680 + Math.random() * 520;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.085);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    rev.gain.value = 0.72;
    osc.connect(gain);
    gain.connect(this.ambienceGain);
    gain.connect(rev);
    rev.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playCrystalAmbientChime(profile: AmbientTrackProfile): void {
    if (!this.ctx || !this.ambienceGain || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    const deg = Math.floor(Math.random() * 5);
    const freq = midiToHz(profile.rootMidi + 24 + profile.scale[deg]);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const rev = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.026, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
    rev.gain.value = 0.85;
    osc.connect(gain);
    gain.connect(this.ambienceGain);
    gain.connect(rev);
    rev.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  private playBubblePop(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const startF = 240 + Math.random() * 220;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 2.4, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.038, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.ambienceGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private playLavaEmberCrackle(): void {
    if (!this.ctx || !this.ambienceGain || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + Math.random() * 900;
    filter.Q.value = 4.0;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  private playIceCreak(): void {
    if (!this.ctx || !this.ambienceGain || !this.whiteNoiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2600 + Math.random() * 1400;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  private canPlaySfx(): boolean {
    return Boolean(
      this.ctx &&
        this.sfxMasterGain &&
        this.settings.sfxEnabled &&
        !this.settings.muted &&
        this.ctx.state === 'running'
    );
  }

  public playCoinCollect(isRare = false): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const profile = TRACK_PROFILES[this.currentMap];
    const baseMidi = profile.rootMidi + 24;
    const intervals = isRare ? [profile.scale[0], profile.scale[2], profile.scale[4], 12] : [profile.scale[2], profile.scale[4]];
    if (isRare) this.duckMusic(0.76, 360);

    intervals.forEach((semi, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isRare ? 'triangle' : 'sine';
      const t = now + i * (isRare ? 0.05 : 0.042);
      osc.frequency.setValueAtTime(midiToHz(baseMidi + semi), t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(isRare ? 0.12 : 0.088, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (isRare ? 0.42 : 0.24));
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  public playCrystalCollect(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const profile = TRACK_PROFILES[this.currentMap];
    if (now - this.lastCrystalTime < 2.2) {
      this.crystalCombo = Math.min(profile.scale.length - 1, this.crystalCombo + 1);
    } else {
      this.crystalCombo = 0;
    }
    this.lastCrystalTime = now;
    this.duckMusic(0.78, 280);

    const freq = midiToHz(profile.rootMidi + 12 + profile.scale[this.crystalCombo]);
    [1, 1.5].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.04;
      osc.frequency.setValueAtTime(freq * mult, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11 - i * 0.03, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playDiamondCollect(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const profile = TRACK_PROFILES[this.currentMap];
    const baseMidi = profile.rootMidi + 24;
    this.duckMusic(0.72, 420);
    [0, 4, 7, 12].forEach((semi, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.046;
      osc.frequency.setValueAtTime(midiToHz(baseMidi + semi), t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.115 - i * 0.012, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  public playMilestoneReward(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const profile = TRACK_PROFILES[this.currentMap];
    this.duckMusic(0.65, 580);
    [0, 2, 4, 5].forEach((deg, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(midiToHz(profile.rootMidi + 12 + profile.scale[deg % profile.scale.length]), t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  public playUnlockSuccess(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    this.duckMusic(0.68, 480);
    [60, 64, 67, 72].forEach((midi, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(midiToHz(midi), t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  public playError(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxMasterGain!);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playNearMiss(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    if (!this.pinkNoiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520 + this.speedRatio * 360, now);
    filter.frequency.exponentialRampToValueAtTime(1180 + this.speedRatio * 420, now + 0.16);
    filter.Q.value = 1.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain!);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playMoveWhoosh(speedFactor: number): void {
    if (!this.canPlaySfx() || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    if (now - this.lastWhooshTime < 0.19) return;
    this.lastWhooshTime = now;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480 + speedFactor * 320 + this.speedRatio * 200, now);
    filter.frequency.exponentialRampToValueAtTime(860 + this.speedRatio * 240, now + 0.1);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.024);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain!);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + 0.13);
  }

  public playWingFlap(intensity = 0.7): void {
    if (!this.canPlaySfx() || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    if (now - this.lastFlapTime < 0.12) return;
    this.lastFlapTime = now;

    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220 + intensity * 180 + this.speedRatio * 140, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.11);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.095 * intensity, now + 0.024);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain!);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + 0.13);
  }

  public playObstacleWarning(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(329.63, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxMasterGain!);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCollision(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    this.duckMusic(0.32, 950);

    // Cushioned low impact thud (deep, resonant, never ear-splitting)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.36);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(gain);
    gain.connect(this.sfxMasterGain!);
    osc.start(now);
    osc.stop(now + 0.45);

    if (this.pinkNoiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.3);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.34, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxMasterGain!);
      noise.start(now);
      noise.stop(now + 0.35);
    }
  }

  public playGameOver(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const profile = TRACK_PROFILES[this.currentMap];
    const notes = [profile.scale[4], profile.scale[2], profile.scale[1], profile.scale[0]];
    notes.forEach((semi, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.16;
      osc.frequency.setValueAtTime(midiToHz(profile.rootMidi + 12 + semi), t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(gain);
      gain.connect(this.sfxMasterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  public playUiClick(): void {
    if (!this.canPlaySfx()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.072, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxMasterGain!);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Subtle warm tone when previewing volume sliders inside Audio Settings. */
  public playSettingsPreview(channel: 'music' | 'sfx'): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;
    if (channel === 'music' && this.settings.musicEnabled) {
      const profile = TRACK_PROFILES[this.currentMap];
      this.playMelodyVoice(profile, midiToHz(profile.rootMidi + 12 + profile.scale[2]), 0.9);
    } else if (channel === 'sfx' && this.settings.sfxEnabled) {
      this.playCoinCollect(false);
    }
  }

  public getTrackName(mapId: MapId): string {
    return TRACK_PROFILES[mapId]?.name ?? 'Crystal Resonance';
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.envTimer !== null) {
      window.clearTimeout(this.envTimer);
      this.envTimer = null;
    }
    if (this.duckReleaseTimer !== null) {
      window.clearTimeout(this.duckReleaseTimer);
      this.duckReleaseTimer = null;
    }
    try {
      this.windSource?.stop();
      this.bedSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
  }
}
