class SoundFX {
  private ctx: AudioContext | null = null;
  public muted: boolean = false;
  public notifMuted: boolean = false;
  public notifMode: 'all' | 'mentions' | 'mute' = 'all';

  constructor() {
    try {
      this.muted = localStorage.getItem('crown_lounge_muted') === '1';
      const savedMode = localStorage.getItem('diskord_notif_mode_v1');
      if (savedMode === 'all' || savedMode === 'mentions' || savedMode === 'mute') {
        this.notifMode = savedMode;
        this.notifMuted = savedMode === 'mute';
      } else {
        this.notifMuted = localStorage.getItem('crown_lounge_notif_muted') === '1';
        this.notifMode = this.notifMuted ? 'mute' : 'all';
      }
    } catch {
      this.muted = false;
      this.notifMuted = false;
      this.notifMode = 'all';
    }
  }

  public setMuted(val: boolean) {
    this.muted = val;
    try {
      localStorage.setItem('crown_lounge_muted', val ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  public setNotifMuted(val: boolean) {
    this.notifMuted = val;
    this.notifMode = val ? 'mute' : 'all';
    try {
      localStorage.setItem('crown_lounge_notif_muted', val ? '1' : '0');
      localStorage.setItem('diskord_notif_mode_v1', this.notifMode);
    } catch {
      // Ignore storage errors
    }
  }

  public setNotifMode(mode: 'all' | 'mentions' | 'mute') {
    this.notifMode = mode;
    this.notifMuted = mode === 'mute';
    try {
      localStorage.setItem('diskord_notif_mode_v1', mode);
      localStorage.setItem('crown_lounge_notif_muted', this.notifMuted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  private getCtx(bypassGameMute = false): AudioContext | null {
    if ((!bypassGameMute && this.muted) || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0,
    bypassGameMute = false
  ) {
    const ctx = this.getCtx(bypassGameMute);
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playNotificationChime() {
    if (this.notifMuted) return;
    this.tone(783.99, 0.11, 'sine', 0.075, 0, true); // G5
    this.tone(1046.5, 0.17, 'sine', 0.08, 0.085, true); // C6
  }

  playStone() {
    this.tone(420, 0.07, 'triangle', 0.12);
    this.tone(180, 0.06, 'sine', 0.09, 0.01);
  }

  playChessMove(capture = false) {
    if (capture) {
      this.tone(240, 0.09, 'triangle', 0.12);
      this.tone(140, 0.08, 'sawtooth', 0.05, 0.02);
    } else {
      this.tone(330, 0.07, 'triangle', 0.09);
    }
  }

  playWin() {
    this.tone(523.25, 0.14, 'triangle', 0.09, 0);
    this.tone(659.25, 0.14, 'triangle', 0.09, 0.1);
    this.tone(783.99, 0.28, 'triangle', 0.11, 0.2);
  }

  playAlert() {
    this.tone(587.33, 0.12, 'sawtooth', 0.06, 0);
    this.tone(440, 0.18, 'sawtooth', 0.06, 0.13);
  }

  playPop() {
    this.tone(660, 0.06, 'sine', 0.05);
  }

  playTick() {
    this.tone(880, 0.035, 'square', 0.035);
  }

  playBoom() {
    this.tone(110, 0.35, 'sawtooth', 0.14);
    this.tone(65, 0.45, 'triangle', 0.16, 0.04);
  }

  playShotgunBlast() {
    const ctx = this.getCtx(false);
    if (!ctx) return;
    const now = ctx.currentTime;

    // Punchy low sub-thump
    this.tone(135, 0.24, 'triangle', 0.22, 0);
    this.tone(62, 0.34, 'sawtooth', 0.14, 0.01);

    // Filtered noise burst for crisp shotgun crack
    try {
      const len = Math.floor(ctx.sampleRate * 0.32);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.075));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.3);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.32);
    } catch {
      // Fallback already played via tones
    }
  }

  playDryClick() {
    this.tone(1550, 0.028, 'triangle', 0.1, 0);
    this.tone(2400, 0.022, 'square', 0.045, 0.012);
  }

  playPumpRack() {
    this.tone(280, 0.05, 'triangle', 0.1, 0);
    this.tone(420, 0.05, 'square', 0.05, 0.075);
    this.tone(540, 0.045, 'triangle', 0.08, 0.12);
  }

  playBadmintonHit(isSmash = false) {
    const ctx = this.getCtx(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isSmash) {
      this.tone(220, 0.12, 'triangle', 0.2, 0);
      this.tone(640, 0.075, 'sawtooth', 0.1, 0);
      try {
        const len = Math.floor(ctx.sampleRate * 0.11);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.028));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        src.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.11);
      } catch {
        // Fallback already played via tones
      }
    } else {
      this.tone(540, 0.048, 'triangle', 0.12, 0);
      this.tone(290, 0.055, 'sine', 0.09, 0.008);
    }
  }

  playBadmintonPoint(scored: boolean) {
    if (scored) {
      this.tone(587.33, 0.09, 'triangle', 0.09, 0);
      this.tone(880, 0.15, 'triangle', 0.1, 0.075);
    } else {
      this.tone(311.13, 0.11, 'triangle', 0.08, 0);
      this.tone(220, 0.18, 'triangle', 0.08, 0.09);
    }
  }

  playBrawlAttack(step: 1 | 2 | 3) {
    if (step === 1) {
      this.tone(420, 0.045, 'triangle', 0.075, 0);
      this.tone(260, 0.04, 'sine', 0.06, 0.01);
    } else if (step === 2) {
      this.tone(520, 0.055, 'triangle', 0.085, 0);
      this.tone(310, 0.05, 'sine', 0.065, 0.012);
    } else {
      this.tone(360, 0.08, 'sawtooth', 0.075, 0);
      this.tone(680, 0.085, 'triangle', 0.09, 0.018);
    }
  }

  playBrawlHit(isHeavy = false, blocked = false) {
    if (blocked) {
      this.tone(920, 0.055, 'square', 0.065, 0);
      this.tone(1320, 0.05, 'triangle', 0.075, 0.01);
      return;
    }
    const ctx = this.getCtx(false);
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isHeavy) {
      this.tone(150, 0.18, 'triangle', 0.22, 0);
      this.tone(85, 0.22, 'sawtooth', 0.13, 0.01);
      try {
        const len = Math.floor(ctx.sampleRate * 0.14);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.036));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        src.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.14);
      } catch {
        // Fallback already played
      }
    } else {
      this.tone(210, 0.09, 'triangle', 0.15, 0);
      this.tone(120, 0.08, 'sawtooth', 0.08, 0.01);
    }
  }

  playBrawlSpecial() {
    this.tone(320, 0.08, 'sawtooth', 0.09, 0);
    this.tone(640, 0.12, 'triangle', 0.11, 0.03);
    this.tone(960, 0.15, 'sine', 0.08, 0.06);
  }

  playBrawlKO() {
    this.tone(160, 0.25, 'sawtooth', 0.18, 0);
    this.tone(90, 0.42, 'triangle', 0.2, 0.04);
    this.tone(55, 0.5, 'sine', 0.18, 0.1);
  }

  playTdsPlace() {
    this.tone(440, 0.06, 'triangle', 0.09, 0);
    this.tone(660, 0.075, 'triangle', 0.08, 0.045);
  }

  playTdsUpgrade() {
    this.tone(523.25, 0.06, 'triangle', 0.08, 0);
    this.tone(659.25, 0.08, 'triangle', 0.09, 0.045);
    this.tone(783.99, 0.11, 'triangle', 0.09, 0.09);
  }

  playTdsAwaken() {
    this.tone(523.25, 0.09, 'triangle', 0.11, 0);
    this.tone(659.25, 0.09, 'triangle', 0.11, 0.065);
    this.tone(783.99, 0.11, 'triangle', 0.12, 0.13);
    this.tone(1046.5, 0.24, 'sine', 0.14, 0.195);
  }

  playTdsBuy() {
    this.tone(880, 0.07, 'sine', 0.08, 0);
    this.tone(1318.5, 0.14, 'triangle', 0.1, 0.055);
  }

  playTdsWave() {
    this.tone(330, 0.1, 'triangle', 0.09, 0);
    this.tone(440, 0.15, 'triangle', 0.1, 0.085);
  }

  playTdsShot(kind: 'seed' | 'bark' | 'sniper' | 'web' | 'laser' | 'thunder' | 'magic') {
    if (kind === 'seed') {
      this.tone(680, 0.025, 'square', 0.025, 0);
    } else if (kind === 'bark') {
      this.tone(180, 0.07, 'triangle', 0.065, 0);
      this.tone(120, 0.08, 'sawtooth', 0.035, 0.015);
    } else if (kind === 'sniper') {
      this.tone(980, 0.05, 'sawtooth', 0.04, 0);
      this.tone(420, 0.06, 'triangle', 0.04, 0.012);
    } else if (kind === 'web') {
      this.tone(560, 0.045, 'sine', 0.04, 0);
    } else if (kind === 'laser') {
      this.tone(760, 0.06, 'sawtooth', 0.04, 0);
      this.tone(1180, 0.05, 'sine', 0.035, 0.015);
    } else if (kind === 'thunder') {
      this.tone(240, 0.08, 'sawtooth', 0.055, 0);
      this.tone(820, 0.06, 'square', 0.03, 0.015);
    } else {
      this.tone(620, 0.06, 'sine', 0.04, 0);
    }
  }
}

export const soundFX = new SoundFX();
