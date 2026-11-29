import type { SectorId } from '../game/types';

export type SoundKey =
  | 'shoot_ak47'
  | 'shoot_pistol'
  | 'shoot_shotgun'
  | 'shoot_m14'
  | 'shoot_smg'
  | 'shoot_sniper'
  | 'reload_pistol_start'
  | 'reload_pistol_end'
  | 'reload_rifle_start'
  | 'reload_rifle_end'
  | 'reload_shotgun'
  | 'active_reload_hit'
  | 'cover_ricochet'
  | 'footstep'
  | 'footstep_metal'
  | 'footstep_water'
  | 'water_splash'
  | 'footstep_dirt'
  | 'dash'
  | 'hit_crit'
  | 'hit_armor'
  | 'hit_organic'
  | 'hit_solid'
  | 'tide_siren'
  | 'power_switch'
  | 'shift_bell'
  | 'pa_chime'
  | 'safebox_lock'
  | 'dry_fire'
  | 'equip_gun'
  | 'duck_death'
  | 'quack'
  | 'open_chest'
  | 'open_bag'
  | 'pickup_item'
  | 'pickup_ammo'
  | 'pickup_med'
  | 'use_bandage'
  | 'use_medkit'
  | 'use_drink'
  | 'shop_buy'
  | 'shop_sell'
  | 'cash_register'
  | 'ui_equip'
  | 'ui_confirm'
  | 'ui_cancel'
  | 'ui_exp_up'
  | 'ui_skill_up'
  | 'quest_complete'
  | 'evac_success'
  | 'map_open'
  | 'hitmarker'
  | 'killmarker_crit'
  | 'gun_silenced'
  | 'explosion_grenade'
  | 'explosion_fire'
  | 'grenade_bounce'
  | 'throw_whoosh'
  | 'melee_slash'
  | 'evac_beep'
  | 'radio_squelch'
  | 'beacon_ping'
  | 'glass_break'
  | 'ladder_latch'
  | 'decoy_ring'
  | 'spray_paint'
  | 'vault_hop'
  | 'binoc_click';

const WAV_MAP: Partial<Record<SoundKey, string[]>> = {
  shoot_ak47: ['/assets/audio/shoot_ak47_1.wav', '/assets/audio/shoot_ak47_2.wav'],
  shoot_pistol: ['/assets/audio/shoot_pistol_1.wav', '/assets/audio/shoot_pistol_2.wav'],
  shoot_shotgun: ['/assets/audio/shoot_shotgun.wav'],
  shoot_m14: ['/assets/audio/shoot_m14.wav'],
  shoot_smg: ['/assets/audio/shoot_smg.wav'],
  shoot_sniper: ['/assets/audio/shoot_sniper.wav'],
  gun_silenced: ['/assets/audio/gun_silenced.wav'],
  reload_pistol_start: ['/assets/audio/reload_pistol_start.wav'],
  reload_pistol_end: ['/assets/audio/reload_pistol_end.wav'],
  reload_rifle_start: ['/assets/audio/reload_rifle_start.wav'],
  reload_rifle_end: ['/assets/audio/reload_rifle_end.wav'],
  reload_shotgun: ['/assets/audio/reload_shotgun.wav'],
  footstep: ['/assets/audio/footstep_1.wav', '/assets/audio/footstep_2.wav'],
  footstep_dirt: ['/assets/audio/footstep_1.wav', '/assets/audio/footstep_2.wav'],
  dash: ['/assets/audio/dash_1.wav', '/assets/audio/dash_2.wav'],
  hit_crit: ['/assets/audio/hit_crit.wav'],
  hit_organic: ['/assets/audio/hit_organic.wav'],
  hit_solid: ['/assets/audio/hit_solid.wav'],
  hitmarker: ['/assets/audio/hitmarker.wav'],
  killmarker_crit: ['/assets/audio/killmarker_crit.wav'],
  dry_fire: ['/assets/audio/dry_fire.wav'],
  equip_gun: ['/assets/audio/equip_gun.wav'],
  duck_death: ['/assets/audio/duck_death_1.wav', '/assets/audio/duck_death_2.wav'],
  quack: ['/assets/audio/quack_1.wav', '/assets/audio/quack_2.wav'],
  open_chest: ['/assets/audio/open_chest.wav'],
  open_bag: ['/assets/audio/open_bag.wav'],
  pickup_item: ['/assets/audio/pickup_item.wav'],
  pickup_ammo: ['/assets/audio/pickup_ammo.wav'],
  pickup_med: ['/assets/audio/pickup_med.wav'],
  use_bandage: ['/assets/audio/use_bandage.wav'],
  use_medkit: ['/assets/audio/use_medkit.wav'],
  use_drink: ['/assets/audio/use_drink.wav'],
  shop_buy: ['/assets/audio/shop_buy.wav'],
  shop_sell: ['/assets/audio/shop_sell.wav'],
  cash_register: ['/assets/audio/cash_register.wav'],
  ui_equip: ['/assets/audio/ui_equip.wav'],
  ui_confirm: ['/assets/audio/ui_confirm.wav'],
  ui_cancel: ['/assets/audio/ui_cancel.wav'],
  ui_exp_up: ['/assets/audio/ui_exp_up.wav'],
  ui_skill_up: ['/assets/audio/ui_skill_up.wav'],
  quest_complete: ['/assets/audio/quest_complete.wav'],
  evac_success: ['/assets/audio/evac_success.wav'],
  map_open: ['/assets/audio/map_open.wav'],
  explosion_grenade: ['/assets/audio/explosion_grenade.wav'],
  explosion_fire: ['/assets/audio/explosion_fire.wav'],
  grenade_bounce: ['/assets/audio/grenade_bounce.wav'],
  throw_whoosh: ['/assets/audio/throw_whoosh.wav'],
  melee_slash: ['/assets/audio/melee_slash.wav'],
  evac_beep: ['/assets/audio/evac_beep.wav'],
  decoy_ring: ['/assets/audio/alarm_beep.wav'],
};

const MUSIC_TRACKS = {
  menu: '/assets/audio/music_menu.mp3',
  hideout: '/assets/audio/music_base.mp3',
  zona_cero: '/assets/audio/music_zero.mp3',
  aduana_bajamar: '/assets/audio/music_warehouse.mp3',
  poligono_sal: '/assets/audio/music_poligono.mp3',
  jlab_tormenta: '/assets/audio/music_jlab.mp3',
  storm: '/assets/audio/music_storm.mp3',
  death: '/assets/audio/music_death.mp3',
} as const;

/**
 * Audio manager for «Marea de Chatarra».
 * Plays real Escape from Duckov FMOD WAV SFX and adaptive MP3 music tracks,
 * falling back transparently to real-time Web Audio synthesis if buffers are not yet decoded.
 */
export class DuckovAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private decodedBuffers = new Map<string, AudioBuffer>();
  /** Voice budget: a 6-pellet shotgun hit used to start ~12 sources in one frame. */
  private lastPlayedAt = new Map<SoundKey, number>();
  private activeSampleVoices = 0;
  private static readonly SAME_SOUND_MIN_GAP_SEC = 0.03;
  private static readonly MAX_SAMPLE_VOICES = 28;
  private loadingUrls = new Set<string>();
  private preloadStarted = false;

  private masterVolume = 0.85;
  private sfxVolume = 0.9;
  private musicVolume = 0.55;
  private muted = false;

  // Real music playback + subtle radio ambient
  private musicEl: HTMLAudioElement | null = null;
  private musicSourceNode: MediaElementAudioSourceNode | null = null;
  private currentMusicUrl: string | null = null;

  private ambientRunning = false;
  private ambientMode: 'off' | 'menu' | 'hideout' | 'raid' = 'off';
  private currentSector: SectorId = 'zona_cero';
  private droneOsc1: OscillatorNode | null = null;
  private staticSource: AudioBufferSourceNode | null = null;
  private staticFilter: BiquadFilterNode | null = null;
  private ambientSubGain: GainNode | null = null;

  public get isMuted(): boolean {
    return this.muted;
  }

  public applyVolumes(master: number, sfx: number, music: number): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.syncGains();
  }

  private syncGains(): void {
    if (this.musicEl && !this.musicSourceNode) {
      this.musicEl.volume = this.muted ? 0 : this.masterVolume * this.musicVolume * 0.45;
    }
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.04);
  }

  public unlock(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
      this.syncGains();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.preloadStarted && this.ctx) {
      this.preloadStarted = true;
      void this.preloadAllWavSfx();
    }
    if (this.ambientMode !== 'off') {
      if (!this.ambientRunning) this.startAmbientNodes();
      this.syncMusicTrack();
    }
  }

  private async preloadAllWavSfx(): Promise<void> {
    if (!this.ctx || typeof fetch !== 'function') return;
    const uniqueUrls = new Set<string>();
    Object.values(WAV_MAP).forEach((list) => list?.forEach((u) => uniqueUrls.add(u)));
    const urls = Array.from(uniqueUrls);
    const batch = 8;
    for (let i = 0; i < urls.length; i += batch) {
      await Promise.all(urls.slice(i, i + batch).map((u) => this.loadAndDecodeWav(u)));
    }
  }

  /**
   * Every effect ships as a ~16× smaller Opus `.ogg` next to its `.wav` (8.4 MB -> 0.5 MB for all SFX).
   * Browsers without Ogg/Opus decoding (older Safari) keep loading the WAV.
   */
  private static readonly supportsOggOpus: boolean = (() => {
    try {
      return typeof Audio !== 'undefined' && new Audio().canPlayType('audio/ogg; codecs="opus"') !== '';
    } catch {
      return false;
    }
  })();

  private async fetchAndDecode(url: string): Promise<AudioBuffer | null> {
    const resp = await fetch(url);
    if (!resp.ok || !this.ctx) return null;
    const arr = await resp.arrayBuffer();
    if (!this.ctx) return null;
    return this.ctx.decodeAudioData(arr);
  }

  private async loadAndDecodeWav(url: string): Promise<void> {
    if (!this.ctx || this.decodedBuffers.has(url) || this.loadingUrls.has(url)) return;
    this.loadingUrls.add(url);
    try {
      let buf: AudioBuffer | null = null;
      if (DuckovAudio.supportsOggOpus && url.endsWith('.wav')) {
        try {
          buf = await this.fetchAndDecode(url.replace(/\.wav$/, '.ogg'));
        } catch {
          buf = null; // decoder refused it: fall back to the WAV below
        }
      }
      if (!buf) buf = await this.fetchAndDecode(url);
      if (buf) this.decodedBuffers.set(url, buf);
    } catch {
      // Fall back gracefully to procedural synthesis
    } finally {
      this.loadingUrls.delete(url);
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncGains();
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    this.syncGains();
  }

  public setRaidSector(sector: SectorId): void {
    this.currentSector = sector;
    if (this.ambientMode === 'raid') {
      this.syncMusicTrack();
    }
  }

  public playStormBossMusic(): void {
    this.playMusicUrl(MUSIC_TRACKS.storm, true, 0.36);
  }

  public playDeathStinger(): void {
    this.playMusicUrl(MUSIC_TRACKS.death, false, 0.42);
  }

  private syncMusicTrack(): void {
    if (this.ambientMode === 'off') {
      this.stopMusic();
      return;
    }
    const url =
      this.ambientMode === 'menu'
        ? MUSIC_TRACKS.menu
        : this.ambientMode === 'hideout'
          ? MUSIC_TRACKS.hideout
          : MUSIC_TRACKS[this.currentSector] ?? MUSIC_TRACKS.zona_cero;
    this.playMusicUrl(url, true, this.ambientMode === 'menu' ? 0.34 : this.ambientMode === 'hideout' ? 0.28 : 0.24);
  }

  private playMusicUrl(url: string, loop: boolean, gainScale: number): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (this.currentMusicUrl === url && this.musicEl && !this.musicEl.paused) return;

    if (!this.musicEl) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';
      this.musicEl = el;
      if (this.ctx && this.musicGain) {
        try {
          this.musicSourceNode = this.ctx.createMediaElementSource(el);
          const sub = this.ctx.createGain();
          sub.gain.value = 0.34;
          this.musicSourceNode.connect(sub);
          sub.connect(this.musicGain);
        } catch {
          this.musicSourceNode = null;
        }
      }
    }

    this.currentMusicUrl = url;
    this.musicEl.loop = loop;
    this.musicEl.src = url;
    if (!this.musicSourceNode) {
      this.musicEl.volume = this.muted ? 0 : this.masterVolume * this.musicVolume * gainScale;
    }
    void this.musicEl.play().catch(() => {
      // Autoplay blocked until next user gesture
    });
  }

  private stopMusic(): void {
    this.currentMusicUrl = null;
    if (this.musicEl) {
      this.musicEl.pause();
    }
  }

  /**
   * Starts or adjusts music + low-key harbor/radio ambience.
   * Never leaks duplicate oscillators across repeated transitions.
   */
  public setAmbientMode(mode: 'off' | 'menu' | 'hideout' | 'raid', sector?: SectorId): void {
    if (sector) this.currentSector = sector;
    this.ambientMode = mode;
    if (mode === 'off') {
      this.stopAmbientNodes();
      this.stopMusic();
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.syncMusicTrack();
    if (!this.ambientRunning) {
      this.startAmbientNodes();
    }
    if (this.ambientSubGain && this.staticFilter) {
      const now = this.ctx.currentTime;
      const targetLevel = mode === 'menu' ? 0.045 : mode === 'hideout' ? 0.035 : 0.025;
      const targetFreq = mode === 'menu' ? 1150 : mode === 'hideout' ? 880 : 540;
      this.ambientSubGain.gain.setTargetAtTime(targetLevel, now, 0.25);
      this.staticFilter.frequency.setTargetAtTime(targetFreq, now, 0.25);
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private startAmbientNodes(): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer || this.ambientRunning) return;
    this.ambientRunning = true;

    const sub = this.ctx.createGain();
    sub.gain.value = 0.001;
    sub.connect(this.musicGain);
    this.ambientSubGain = sub;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55;
    const osc1Gain = this.ctx.createGain();
    osc1Gain.gain.value = 0.14;
    osc1.connect(osc1Gain);
    osc1Gain.connect(sub);
    osc1.start();
    this.droneOsc1 = osc1;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 2.4;
    const nGain = this.ctx.createGain();
    nGain.gain.value = 0.12;
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(sub);
    src.start();
    this.staticSource = src;
    this.staticFilter = filter;

    const targetLevel = this.ambientMode === 'menu' ? 0.045 : this.ambientMode === 'hideout' ? 0.035 : 0.025;
    sub.gain.setTargetAtTime(targetLevel, this.ctx.currentTime, 0.35);
  }

  private stopAmbientNodes(): void {
    if (!this.ambientRunning) return;
    this.ambientRunning = false;
    try {
      this.droneOsc1?.stop();
      this.staticSource?.stop();
    } catch {
      // ignore
    }
    this.droneOsc1?.disconnect();
    this.staticSource?.disconnect();
    this.ambientSubGain?.disconnect();
    this.droneOsc1 = null;
    this.staticSource = null;
    this.staticFilter = null;
    this.ambientSubGain = null;
  }

  public dispose(): void {
    this.stopAmbientNodes();
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  public get isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  public playShiftBell(): void {
    this.play('shift_bell', 0.68, 0.02);
  }

  public playPaChime(): void {
    this.play('pa_chime', 0.55, 0.01);
  }

  public playTideSiren(): void {
    this.play('tide_siren', 0.62, 0.01);
  }

  public playFootstepForSurface(surface: 'concrete' | 'metal' | 'water' | 'dirt', volume: number): void {
    const key: SoundKey =
      surface === 'metal'
        ? 'footstep_metal'
        : surface === 'water'
          ? 'footstep_water'
          : surface === 'dirt'
            ? 'footstep_dirt'
            : 'footstep';
    this.play(key, volume, 0.14);
  }

  public duckAmbientForExtraction(): void {
    if (!this.ctx || !this.ambientSubGain) return;
    this.ambientSubGain.gain.setTargetAtTime(0.008, this.ctx.currentTime, 0.12);
  }

  public play(key: SoundKey, volume = 0.52, pitchJitter = 0.06): void {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Same sound fired again within 30 ms (pellets, multi-hits) adds nothing audible: skip it.
    const last = this.lastPlayedAt.get(key);
    if (last !== undefined && now - last < DuckovAudio.SAME_SOUND_MIN_GAP_SEC) return;
    this.lastPlayedAt.set(key, now);
    const pitch = 1 + (Math.random() * 2 - 1) * pitchJitter;

    // 1. Prefer real decoded FMOD WAV sample when loaded
    const candidates = WAV_MAP[key];
    if (candidates && candidates.length > 0) {
      const url = candidates[Math.floor(Math.random() * candidates.length)];
      const buf = this.decodedBuffers.get(url);
      if (buf) {
        if (this.activeSampleVoices >= DuckovAudio.MAX_SAMPLE_VOICES) return;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.setValueAtTime(Math.max(0.5, Math.min(2.0, pitch)), now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(Math.max(0.01, Math.min(1.5, volume)), now);
        src.connect(g);
        g.connect(this.sfxGain);
        this.activeSampleVoices++;
        src.onended = () => {
          this.activeSampleVoices = Math.max(0, this.activeSampleVoices - 1);
          src.disconnect();
          g.disconnect();
        };
        src.start(now);
        return;
      }
      void this.loadAndDecodeWav(url);
    }

    // 2. Fallback Web Audio synth (zero silent frames while WAVs decode)
    const noiseBurst = (dur: number, freq: number, q: number, gainAmt: number, filterType: BiquadFilterType = 'bandpass') => {
      if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = filterType;
      filt.frequency.setValueAtTime(freq * pitch, now);
      filt.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.001, gainAmt * volume), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    };

    const tone = (
      type: OscillatorType,
      fStart: number,
      fEnd: number,
      dur: number,
      gainAmt: number,
      delay = 0
    ) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(fStart * pitch, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd * pitch), now + delay + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.001, gainAmt * volume), now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    switch (key) {
      case 'shoot_pistol':
        noiseBurst(0.11, 1400, 0.9, 0.65, 'bandpass');
        tone('triangle', 220, 65, 0.09, 0.5);
        break;
      case 'shoot_ak47':
        noiseBurst(0.14, 980, 0.8, 0.78, 'bandpass');
        tone('sawtooth', 165, 52, 0.11, 0.52);
        break;
      case 'shoot_shotgun':
        noiseBurst(0.24, 620, 0.6, 0.95, 'lowpass');
        tone('triangle', 120, 38, 0.18, 0.72);
        break;
      case 'shoot_m14':
      case 'shoot_sniper':
        noiseBurst(0.17, 1250, 0.75, 0.88, 'bandpass');
        tone('sawtooth', 190, 48, 0.13, 0.58);
        break;
      case 'shoot_smg':
        noiseBurst(0.085, 1650, 1.05, 0.68, 'bandpass');
        tone('sawtooth', 240, 78, 0.075, 0.44);
        break;
      case 'quack':
        tone('sawtooth', 480, 340, 0.09, 0.36, 0);
        tone('sawtooth', 460, 290, 0.11, 0.32, 0.11);
        break;
      case 'active_reload_hit':
        tone('triangle', 680, 1080, 0.055, 0.34, 0);
        tone('sine', 1120, 1520, 0.08, 0.32, 0.045);
        noiseBurst(0.05, 2800, 2.4, 0.24, 'bandpass');
        break;
      case 'cover_ricochet':
        tone('triangle', 1200, 380, 0.07, 0.32, 0);
        noiseBurst(0.08, 2200, 1.7, 0.38, 'bandpass');
        break;
      case 'gun_silenced':
        noiseBurst(0.075, 2200, 1.4, 0.34, 'highpass');
        tone('sine', 290, 120, 0.05, 0.2);
        break;
      case 'dry_fire':
        tone('square', 980, 420, 0.03, 0.25);
        break;
      case 'reload_pistol_start':
      case 'reload_rifle_start':
      case 'reload_shotgun':
        tone('square', 360, 210, 0.06, 0.24);
        noiseBurst(0.07, 1800, 2.0, 0.2);
        break;
      case 'reload_pistol_end':
      case 'reload_rifle_end':
        tone('triangle', 480, 740, 0.06, 0.28);
        tone('square', 680, 920, 0.04, 0.22, 0.05);
        break;
      case 'footstep':
        noiseBurst(0.05, 340, 1.2, 0.3, 'lowpass');
        break;
      case 'footstep_metal':
        noiseBurst(0.055, 1950, 2.2, 0.28, 'bandpass');
        tone('triangle', 620, 410, 0.055, 0.24);
        break;
      case 'footstep_water':
      case 'water_splash':
        noiseBurst(0.11, 920, 0.9, 0.36, 'bandpass');
        tone('sine', 260, 140, 0.08, 0.14);
        break;
      case 'footstep_dirt':
        noiseBurst(0.065, 260, 0.85, 0.32, 'lowpass');
        break;
      case 'hit_armor':
        tone('square', 920, 520, 0.06, 0.36);
        noiseBurst(0.06, 3100, 3.0, 0.34, 'bandpass');
        break;
      case 'shift_bell':
        tone('triangle', 840, 820, 0.26, 0.48, 0);
        tone('triangle', 840, 820, 0.26, 0.44, 0.24);
        tone('triangle', 840, 820, 0.32, 0.42, 0.48);
        break;
      case 'pa_chime':
        tone('sine', 523.25, 523.25, 0.18, 0.36, 0);
        tone('sine', 659.25, 659.25, 0.26, 0.36, 0.17);
        break;
      case 'tide_siren':
        tone('sawtooth', 260, 440, 0.55, 0.34, 0);
        tone('sawtooth', 440, 240, 0.65, 0.32, 0.55);
        break;
      case 'power_switch':
        tone('square', 180, 360, 0.11, 0.36, 0);
        noiseBurst(0.09, 1200, 1.5, 0.3, 'bandpass');
        break;
      case 'safebox_lock':
        tone('triangle', 540, 820, 0.08, 0.32, 0);
        tone('sine', 960, 1240, 0.09, 0.28, 0.07);
        break;
      case 'dash':
        noiseBurst(0.18, 820, 0.9, 0.45, 'bandpass');
        tone('sine', 240, 95, 0.14, 0.25);
        break;
      case 'hitmarker':
        tone('triangle', 1350, 880, 0.045, 0.36);
        break;
      case 'hit_crit':
        tone('sine', 1550, 2100, 0.08, 0.45);
        break;
      case 'killmarker_crit':
        tone('sine', 880, 1320, 0.09, 0.46);
        tone('triangle', 1320, 1760, 0.12, 0.42, 0.06);
        break;
      case 'hit_organic':
        noiseBurst(0.08, 520, 1.1, 0.42, 'lowpass');
        break;
      case 'hit_solid':
        noiseBurst(0.07, 2400, 2.2, 0.36, 'bandpass');
        tone('square', 720, 380, 0.04, 0.2);
        break;
      case 'duck_death':
        tone('sawtooth', 420, 160, 0.22, 0.34);
        tone('triangle', 310, 110, 0.26, 0.3, 0.07);
        break;
      case 'melee_slash':
        noiseBurst(0.14, 1700, 1.4, 0.48, 'bandpass');
        tone('sine', 520, 180, 0.1, 0.22);
        break;
      case 'throw_whoosh':
        noiseBurst(0.16, 950, 1.5, 0.38, 'bandpass');
        break;
      case 'grenade_bounce':
        tone('triangle', 680, 320, 0.05, 0.35);
        break;
      case 'explosion_grenade':
      case 'explosion_fire':
        noiseBurst(0.58, 320, 0.5, 1.0, 'lowpass');
        tone('sawtooth', 105, 26, 0.46, 0.85);
        break;
      case 'open_chest':
      case 'open_bag':
        noiseBurst(0.11, 900, 1.2, 0.34, 'bandpass');
        tone('triangle', 260, 360, 0.08, 0.22);
        break;
      case 'pickup_item':
      case 'pickup_ammo':
      case 'pickup_med':
      case 'equip_gun':
      case 'ui_equip':
        tone('sine', 520, 760, 0.07, 0.3);
        break;
      case 'ui_confirm':
      case 'ui_exp_up':
      case 'ui_skill_up':
        tone('sine', 620, 880, 0.08, 0.32);
        break;
      case 'ui_cancel':
        tone('sine', 420, 280, 0.08, 0.26);
        break;
      case 'use_bandage':
      case 'use_medkit':
      case 'use_drink':
        noiseBurst(0.15, 1400, 1.8, 0.24, 'bandpass');
        tone('sine', 420, 620, 0.14, 0.24, 0.06);
        break;
      case 'shop_buy':
      case 'shop_sell':
      case 'cash_register':
        tone('sine', 740, 1080, 0.09, 0.32);
        tone('sine', 1080, 1320, 0.11, 0.28, 0.06);
        break;
      case 'map_open':
        noiseBurst(0.09, 2000, 1.4, 0.25, 'highpass');
        break;
      case 'evac_beep':
        tone('sine', 960, 960, 0.08, 0.32);
        break;
      case 'beacon_ping':
        tone('sine', 660, 990, 0.16, 0.45);
        tone('sine', 990, 1320, 0.22, 0.4, 0.14);
        break;
      case 'radio_squelch':
        noiseBurst(0.11, 1800, 2.5, 0.32, 'bandpass');
        tone('sine', 1120, 940, 0.05, 0.18);
        break;
      case 'quest_complete':
        tone('triangle', 523, 523, 0.1, 0.35, 0);
        tone('triangle', 659, 659, 0.1, 0.35, 0.09);
        tone('triangle', 784, 784, 0.16, 0.4, 0.18);
        break;
      case 'evac_success':
        tone('sine', 440, 440, 0.12, 0.35, 0);
        tone('sine', 554, 554, 0.12, 0.35, 0.1);
        tone('sine', 659, 659, 0.14, 0.38, 0.2);
        tone('sine', 880, 880, 0.28, 0.42, 0.3);
        break;
      case 'glass_break':
        noiseBurst(0.28, 3400, 0.9, 0.85, 'highpass');
        tone('triangle', 2600, 920, 0.12, 0.35, 0);
        tone('sine', 3100, 1400, 0.14, 0.28, 0.05);
        tone('triangle', 2100, 780, 0.18, 0.24, 0.11);
        break;
      case 'ladder_latch':
        tone('square', 320, 180, 0.08, 0.42, 0);
        tone('triangle', 480, 720, 0.12, 0.38, 0.09);
        noiseBurst(0.18, 1200, 1.5, 0.45, 'bandpass');
        break;
      case 'decoy_ring':
        tone('square', 1180, 1180, 0.07, 0.34, 0);
        tone('square', 1480, 1480, 0.07, 0.34, 0.09);
        tone('square', 1180, 1180, 0.07, 0.34, 0.18);
        tone('square', 1480, 1480, 0.09, 0.36, 0.27);
        break;
      case 'spray_paint':
        noiseBurst(0.26, 2600, 1.8, 0.32, 'highpass');
        break;
      case 'vault_hop':
        noiseBurst(0.12, 540, 1.1, 0.35, 'lowpass');
        tone('triangle', 200, 120, 0.09, 0.24, 0.04);
        break;
      case 'binoc_click':
        tone('sine', 820, 1120, 0.04, 0.22, 0);
        break;
    }
  }
}
