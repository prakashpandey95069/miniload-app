const SOUND_ENABLED_KEY = 'miniload_sound_alerts_enabled';

export const NOTIFICATION_SOUND_MAP = {
  new_booking_nearby: {
    url: '/sounds/new-ride.wav',
    label: 'New Ride Ringtone',
    vibrate: [400, 150, 400, 150, 600, 150, 400],
    notes: [
      { freq: 880, start: 0, dur: 0.2 },
      { freq: 1175, start: 0.24, dur: 0.2 },
      { freq: 880, start: 0.56, dur: 0.22 },
      { freq: 1319, start: 0.82, dur: 0.28 },
    ],
  },
  goods_picked_up: {
    url: '/sounds/ride-picked-up.wav',
    label: 'Ride Picked Up Chime',
    vibrate: [180, 90, 260, 90, 180],
    notes: [
      { freq: 523.25, start: 0, dur: 0.18 },
      { freq: 659.25, start: 0.18, dur: 0.18 },
      { freq: 1046.5, start: 0.36, dur: 0.38 },
    ],
  },
  driver_assigned: {
    url: '/sounds/driver-assigned.wav',
    label: 'Driver Assigned Chime',
    vibrate: [220, 100, 220],
    notes: [
      { freq: 783.99, start: 0, dur: 0.28 },
      { freq: 659.25, start: 0.26, dur: 0.4 },
    ],
  },
  driver_arriving_pickup: {
    url: '/sounds/driver-assigned.wav',
    label: 'Driver Arriving Chime',
    vibrate: [250, 100, 250, 100, 250],
    notes: [
      { freq: 783.99, start: 0, dur: 0.24 },
      { freq: 987.77, start: 0.24, dur: 0.3 },
    ],
  },
  goods_delivered: {
    url: '/sounds/ride-delivered.wav',
    label: 'Delivered Sparkle',
    vibrate: [140, 80, 140, 80, 320],
    notes: [
      { freq: 523.25, start: 0, dur: 0.15 },
      { freq: 659.25, start: 0.13, dur: 0.15 },
      { freq: 783.99, start: 0.26, dur: 0.15 },
      { freq: 1046.5, start: 0.39, dur: 0.45 },
    ],
  },
  payment_verified: {
    url: '/sounds/ride-delivered.wav',
    label: 'Payment Received',
    vibrate: [140, 80, 220],
    notes: [
      { freq: 659.25, start: 0, dur: 0.16 },
      { freq: 1046.5, start: 0.16, dur: 0.34 },
    ],
  },
  upi_reference_shared: {
    url: '/sounds/driver-assigned.wav',
    label: 'UPI Alert',
    vibrate: [180, 90, 180],
    notes: [
      { freq: 783.99, start: 0, dur: 0.22 },
      { freq: 659.25, start: 0.22, dur: 0.3 },
    ],
  },
  booking_cancelled: {
    url: '/sounds/ride-alert.wav',
    label: 'Alert Tone',
    vibrate: [500, 200, 500],
    notes: [
      { freq: 698.46, start: 0, dur: 0.22 },
      { freq: 523.25, start: 0.26, dur: 0.24 },
      { freq: 392.0, start: 0.54, dur: 0.3 },
    ],
  },
  sos_emergency: {
    url: '/sounds/ride-alert.wav',
    label: 'Emergency Siren',
    vibrate: [600, 150, 600, 150, 600],
    notes: [
      { freq: 880, start: 0, dur: 0.22 },
      { freq: 622, start: 0.24, dur: 0.22 },
      { freq: 880, start: 0.48, dur: 0.22 },
    ],
  },
  return_offer_received: {
    url: '/sounds/new-ride.wav',
    label: 'Return Load Offer',
    vibrate: [400, 150, 400, 150, 600],
    notes: [
      { freq: 880, start: 0, dur: 0.2 },
      { freq: 1175, start: 0.24, dur: 0.2 },
      { freq: 1319, start: 0.56, dur: 0.28 },
    ],
  },
  return_offer_countered: {
    url: '/sounds/driver-assigned.wav',
    label: 'Counter Offer',
    vibrate: [220, 100, 220],
    notes: [
      { freq: 783.99, start: 0, dur: 0.24 },
      { freq: 659.25, start: 0.24, dur: 0.34 },
    ],
  },
  return_offer_accepted: {
    url: '/sounds/ride-delivered.wav',
    label: 'Deal Confirmed',
    vibrate: [150, 80, 150, 80, 350],
    notes: [
      { freq: 523.25, start: 0, dur: 0.15 },
      { freq: 659.25, start: 0.13, dur: 0.15 },
      { freq: 1046.5, start: 0.3, dur: 0.4 },
    ],
  },
};

const DEFAULT_SOUND = NOTIFICATION_SOUND_MAP.driver_assigned;

let audioCtx = null;
const audioCache = new Map();
let audioUnlocked = false;

export const getSoundAlertsEnabled = () => {
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
};

export const setSoundAlertsEnabled = (enabled) => {
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
};

const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
};

/**
 * Unlocks HTMLAudio & WebAudio playback on first user gesture so background
 * ride alerts can ring immediately when a booking or pickup arrives.
 */
export const unlockNotificationAudio = () => {
  if (audioUnlocked || typeof window === 'undefined') return;
  audioUnlocked = true;

  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // ignore
  }

  try {
    const urls = new Set(Object.values(NOTIFICATION_SOUND_MAP).map((s) => s.url));
    urls.forEach((url) => {
      if (!audioCache.has(url)) {
        const audio = new Audio(url);
        audio.preload = 'auto';
        audio.load();
        audioCache.set(url, audio);
      }
    });
  } catch {
    // ignore
  }
};

const playSynthesizedFallback = (profile) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const notes = profile?.notes || DEFAULT_SOUND.notes;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.28, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // ignore audio fallback failures
  }
};

/**
 * Plays the distinct alert sound and device vibration pattern for a given
 * ride lifecycle event type.
 */
export const playNotificationAlert = async (eventType, { force = false } = {}) => {
  if (typeof window === 'undefined') return;
  if (!force && !getSoundAlertsEnabled()) return;

  const profile = NOTIFICATION_SOUND_MAP[eventType] || DEFAULT_SOUND;

  // Trigger mobile haptic vibration when supported
  try {
    if (navigator?.vibrate && Array.isArray(profile.vibrate)) {
      navigator.vibrate(profile.vibrate);
    }
  } catch {
    // ignore vibrate restrictions
  }

  try {
    let audio = audioCache.get(profile.url);
    if (!audio) {
      audio = new Audio(profile.url);
      audio.preload = 'auto';
      audioCache.set(profile.url, audio);
    }
    audio.currentTime = 0;
    audio.volume = 1;
    await audio.play();
  } catch {
    playSynthesizedFallback(profile);
  }
};

export const previewNotificationSound = (eventType) =>
  playNotificationAlert(eventType, { force: true });
