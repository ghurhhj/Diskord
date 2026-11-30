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
}

export const soundFX = new SoundFX();
