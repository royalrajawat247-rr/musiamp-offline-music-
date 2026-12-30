/* ============================================================
   MusiAmp Core Pure Logic Module (LRC Lyrics, Filters, Themes)
   ============================================================ */

/**
 * Normalizes a track title or filename for LRC file pairing.
 * Strips extension, lowercases, and collapses extra whitespace.
 */
export function normalizeTrackBaseName(name) {
  return String(name || '')
    .replace(/\.[^/.]+$/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Parses standard LRC text into sorted lyric cues + metadata.
 * Supports [mm:ss.xx], [mm:ss.xxx], [mm:ss], multiple timestamps per line,
 * metadata tags ([ti:], [ar:], [al:]), and [offset:+/-ms].
 *
 * @param {string} lrcText
 * @returns {{ meta: { title: string, artist: string, album: string, offsetMs: number }, lines: Array<{ time: number, text: string }> }}
 */
export function parseLrc(lrcText) {
  const meta = { title: '', artist: '', album: '', offsetMs: 0 };
  const rawLines = String(lrcText || '').split(/\r?\n/);
  const entries = [];
  const timeTagRe = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  const metaTagRe = /^\[(ti|ar|al|offset):(.*)\]$/i;

  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line) continue;

    timeTagRe.lastIndex = 0;
    const matches = [...line.matchAll(timeTagRe)];
    if (matches.length === 0) {
      const mMeta = metaTagRe.exec(line);
      if (mMeta) {
        const key = mMeta[1].toLowerCase();
        const val = mMeta[2].trim();
        if (key === 'ti') meta.title = val;
        else if (key === 'ar') meta.artist = val;
        else if (key === 'al') meta.album = val;
        else if (key === 'offset') {
          const parsedOffset = Number(val);
          if (Number.isFinite(parsedOffset)) meta.offsetMs = parsedOffset;
        }
      }
      continue;
    }

    const text = line.replace(timeTagRe, '').trim();
    for (const m of matches) {
      const mins = parseInt(m[1], 10);
      const secs = parseInt(m[2], 10);
      const fracStr = m[3] || '';
      let fracSec = 0;
      if (fracStr.length === 1) fracSec = parseInt(fracStr, 10) / 10;
      else if (fracStr.length === 2) fracSec = parseInt(fracStr, 10) / 100;
      else if (fracStr.length === 3) fracSec = parseInt(fracStr, 10) / 1000;

      const baseTime = mins * 60 + secs + fracSec;
      if (Number.isFinite(baseTime)) {
        entries.push({ baseTime, text: text || '♪' });
      }
    }
  }

  const offsetSec = (meta.offsetMs || 0) / 1000;
  const lines = entries
    .map((item) => ({
      time: Math.max(0, Number((item.baseTime - offsetSec).toFixed(3))),
      text: item.text
    }))
    .sort((a, b) => a.time - b.time);

  return { meta, lines };
}

/**
 * Returns the index of the currently active LRC line for a given playback time.
 * Returns -1 when before the first cue or when lines is empty.
 */
export function getActiveLyricIndex(lines, currentTimeSec) {
  if (!Array.isArray(lines) || lines.length === 0) return -1;
  const t = Number(currentTimeSec);
  if (!Number.isFinite(t) || t < 0) return -1;

  const lookahead = t + 0.08;
  let low = 0;
  let high = lines.length - 1;
  let active = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= lookahead) {
      active = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return active;
}

/**
 * Looks up paired LRC text from an lrcMap (Map or plain object) by track title or filename.
 */
export function matchLrcForTrack(track, lrcMap) {
  if (!track || !lrcMap) return null;
  const keys = [
    normalizeTrackBaseName(track.title),
    normalizeTrackBaseName(track.file && track.file.name)
  ].filter(Boolean);

  for (const k of keys) {
    if (lrcMap instanceof Map && lrcMap.has(k)) {
      return lrcMap.get(k);
    }
    if (!(lrcMap instanceof Map) && Object.prototype.hasOwnProperty.call(lrcMap, k)) {
      return lrcMap[k];
    }
  }
  return null;
}

/**
 * Filters tracks by active category ('all' | 'favorites' | 'recent' | 'playlist:<id>'),
 * optional real-time searchQuery (title or artist), and optional short-clip filter (< 30s).
 * Tracks with unknown duration (0 or falsy) are preserved until metadata loads.
 */
export function filterTrackList(tracks, { category = 'all', favoritesSet = new Set(), recentIds = [], hideShortClips = false, playlistTrackIds = null, searchQuery = '' } = {}) {
  const list = Array.isArray(tracks) ? tracks : [];
  let base;
  if (category === 'favorites') {
    base = list.filter((t) => favoritesSet.has(t.id));
  } else if (category === 'recent') {
    const byId = new Map(list.map((t) => [t.id, t]));
    base = recentIds.map((id) => byId.get(id)).filter(Boolean);
  } else if (typeof category === 'string' && category.startsWith('playlist:')) {
    const byId = new Map(list.map((t) => [t.id, t]));
    const ids = Array.isArray(playlistTrackIds) ? playlistTrackIds : [];
    base = ids.map((id) => byId.get(id)).filter(Boolean);
  } else {
    base = list;
  }

  const clipFiltered = hideShortClips
    ? base.filter((t) => !(t.duration > 0 && t.duration < 30))
    : base;

  const q = String(searchQuery || '').trim().toLowerCase();
  if (!q) return clipFiltered;

  return clipFiltered.filter((t) => {
    const title = String(t?.title || '').toLowerCase();
    const artist = String(t?.artist || '').toLowerCase();
    const fileName = String(t?.file?.name || '').toLowerCase();
    return title.includes(q) || artist.includes(q) || fileName.includes(q);
  });
}

/**
 * Cycles through the ordered list of themes cleanly.
 */
export function getNextThemeId(currentThemeId, themes) {
  if (!Array.isArray(themes) || themes.length === 0) return currentThemeId;
  const idx = themes.findIndex((t) => t.id === currentThemeId);
  return themes[(idx + 1 + themes.length) % themes.length].id;
}

/**
 * Formats cumulative listening seconds as "Xh Ym".
 */
export function formatListeningDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const totalMins = Math.floor(sec / 60);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${mins}m`;
}

/**
 * Formats seconds as [mm:ss] or m:ss for lyrics UI.
 */
export function formatLyricTimestamp(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

/**
 * Calculates track switching transition parameters and class names.
 * Ensures consistent animation timing and detects genuine track changes vs re-clicks.
 *
 * @param {string|null} prevTrackId
 * @param {string|null} nextTrackId
 * @param {{ isPlaying?: boolean, forceSeamless?: boolean }} [options]
 * @returns {{ shouldAnimate: boolean, fadeOutMs: number, fadeInMs: number, pulseDurationMs: number, animClasses: { out: string, in: string, stage: string, disc: string, discRing: string, dock: string } }}
 */
export function calculateTrackTransitionState(prevTrackId, nextTrackId, options = {}) {
  const isDifferent = Boolean(nextTrackId && (!prevTrackId || prevTrackId !== nextTrackId));
  const shouldAnimate = isDifferent || Boolean(options.forceSeamless);
  return {
    shouldAnimate,
    fadeOutMs: 140,
    fadeInMs: 260,
    pulseDurationMs: 720,
    animClasses: {
      out: 'track-switching-out',
      in: 'track-switching-in',
      stage: 'track-stage-pulse',
      disc: 'track-disc-pulse',
      discRing: 'track-disc-ring-pulse',
      dock: 'track-dock-pulse'
    }
  };
}

/**
 * 3D Music Backdrop Category Configurations
 */
export const BACKDROP_CATEGORIES = [
  {
    id: 'cosmic',
    name: 'Cosmic DJ Stage',
    desc: 'Orbital neon rings + deep violet/cyan stardust',
    accent: '#38bdf8',
    accent2: '#a855f7',
    glow: 'rgba(56, 189, 248, 0.35)',
    glowStrong: 'rgba(168, 85, 247, 0.45)',
    brandGrad: 'linear-gradient(90deg, #fbbf24 0%, #38bdf8 50%, #c084fc 100%)'
  },
  {
    id: 'vinyl',
    name: 'Vinyl Lounge 3D',
    desc: 'Warm amber-gold floating vinyl discs + acoustic wave arcs',
    accent: '#fbbf24',
    accent2: '#d97706',
    glow: 'rgba(251, 191, 36, 0.35)',
    glowStrong: 'rgba(217, 119, 6, 0.45)',
    brandGrad: 'linear-gradient(90deg, #f59e0b 0%, #fbbf24 50%, #fde68a 100%)'
  },
  {
    id: 'laser',
    name: 'Laser Festival',
    desc: 'Volumetric cyan/magenta diagonal light beams + beat particles',
    accent: '#06b6d4',
    accent2: '#ec4899',
    glow: 'rgba(6, 182, 212, 0.35)',
    glowStrong: 'rgba(236, 72, 153, 0.45)',
    brandGrad: 'linear-gradient(90deg, #06b6d4 0%, #a855f7 50%, #ec4899 100%)'
  },
  {
    id: 'lofi',
    name: 'Rain & Lo-Fi Glass',
    desc: 'Soft diagonal neon rain streaks + slow ripple rings',
    accent: '#2dd4bf',
    accent2: '#a78bfa',
    glow: 'rgba(45, 212, 191, 0.35)',
    glowStrong: 'rgba(167, 139, 250, 0.45)',
    brandGrad: 'linear-gradient(90deg, #2dd4bf 0%, #818cf8 50%, #c084fc 100%)'
  },
  {
    id: 'matrix',
    name: 'Bass Matrix',
    desc: 'Perspective 3D horizon grid pulsing upward with low frequencies',
    accent: '#10b981',
    accent2: '#38bdf8',
    glow: 'rgba(16, 185, 129, 0.35)',
    glowStrong: 'rgba(56, 189, 248, 0.45)',
    brandGrad: 'linear-gradient(90deg, #34d399 0%, #06b6d4 50%, #3b82f6 100%)'
  }
];

export function getBackdropConfig(id) {
  return BACKDROP_CATEGORIES.find((c) => c.id === id) || BACKDROP_CATEGORIES[0];
}

/**
 * Visualizer Mode Configurations for Studio Tab
 */
export const VISUALIZER_MODES = [
  { id: 'cyber', label: 'Cyber Sphere', badge: '3D CYBER SPHERE' },
  { id: 'turntable', label: 'Vinyl Turntable', badge: '3D VINYL TURNTABLE' },
  { id: 'spectrum', label: 'Neon Spectrum', badge: '3D NEON SPECTRUM' },
  { id: 'pulse', label: 'Pulse Core', badge: '3D PULSE CORE' }
];

export function getVisualizerModeConfig(id) {
  return VISUALIZER_MODES.find((m) => m.id === id) || VISUALIZER_MODES[0];
}

/**
 * Calculates animation parameters for the 5-character 3D mini-scene overlay.
 * Stage 1 (0s - 2.5s): Frost soundwave trails creep inward from edges.
 * Stage 2 (2.5s - 16s): 5 shaded characters glide in and bob smoothly.
 * Dismiss: reverse outward glide and center-to-sides peel over 650ms.
 */
export function calculateMiniSceneState(elapsedSec, isDismissing = false, dismissElapsedSec = 0) {
  if (isDismissing) {
    const p = Math.max(0, Math.min(1, dismissElapsedSec / 0.65));
    return {
      stage: 'dismissing',
      frostInward: 1 - p, // peels from center out to edges
      charactersInward: 1 - p, // glides back outward
      isFinished: p >= 1,
      alpha: 1 - p * 0.4
    };
  }

  if (elapsedSec < 2.5) {
    const frostProgress = Math.max(0, Math.min(1, elapsedSec / 2.5));
    return {
      stage: 'stage1',
      frostInward: frostProgress,
      charactersInward: 0,
      isFinished: false,
      alpha: 1
    };
  }

  const charGlide = Math.max(0, Math.min(1, (elapsedSec - 2.5) / 1.0));
  return {
    stage: 'stage2',
    frostInward: 1,
    charactersInward: charGlide,
    isFinished: false,
    alpha: 1
  };
}

export const SUPPORTED_AUDIO_EXTENSIONS_RE = /\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i;

/**
 * Checks whether a file name or MIME type is a supported offline audio file.
 * @param {string} name
 * @param {string} [mimeType]
 * @returns {boolean}
 */
export function isSupportedAudioFile(name, mimeType = '') {
  if (typeof mimeType === 'string' && mimeType.toLowerCase().startsWith('audio/')) {
    return true;
  }
  return SUPPORTED_AUDIO_EXTENSIONS_RE.test(String(name || '').trim());
}

/**
 * Deduplicates candidate audio files against existing filename+size keys.
 * @param {Set<string>|string[]} existingKeys
 * @param {Array<{ name?: string, title?: string, size?: number }>} candidates
 * @returns {{ unique: Array<{ name?: string, title?: string, size?: number }>, skipped: number }}
 */
export function dedupeAudioFiles(existingKeys, candidates) {
  const seen = new Set(existingKeys instanceof Set ? existingKeys : (Array.isArray(existingKeys) ? existingKeys : []));
  const unique = [];
  let skipped = 0;

  (Array.isArray(candidates) ? candidates : []).forEach((file) => {
    if (!file) return;
    const rawName = String(file.name || file.title || '').trim();
    const base = normalizeTrackBaseName(rawName);
    const size = Number(file.size) || 0;
    const key = `${base}::${size}`;
    if (seen.has(key)) {
      skipped += 1;
      return;
    }
    seen.add(key);
    unique.push(file);
  });

  return { unique, skipped };
}

/**
 * Formats byte count into a human-readable storage readout.
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  const val = Math.max(0, Number(bytes) || 0);
  if (val < 1024) return `${Math.round(val)} B`;
  if (val < 1024 * 1024) return `${(val / 1024).toFixed(1)} KB`;
  if (val < 1024 * 1024 * 1024) return `${(val / (1024 * 1024)).toFixed(1)} MB`;
  return `${(val / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Returns a unique SEO-friendly document title per active tab and language.
 * @param {string} tabId
 * @param {'en'|'hi'} [lang]
 * @returns {string}
 */
export function getTabSeoTitle(tabId, lang = 'en') {
  const hi = lang === 'hi';
  switch (tabId) {
    case 'studio':
      return hi
        ? 'स्टूडियो 3D विज़ुअलाइज़र — MusiAmp | RR Tech Labs'
        : 'Studio 3D Visualizer — MusiAmp | RR Tech Labs';
    case 'eq':
      return hi
        ? '5-बैंड इक्वलाइज़र और 8D साउंड — MusiAmp | RR Tech Labs'
        : '5-Band Equalizer & 8D Audio — MusiAmp | RR Tech Labs';
    case 'settings':
      return hi
        ? 'सेटिंग्स, प्राइवेसी और ऐप इंस्टॉल — MusiAmp | RR Tech Labs'
        : 'Settings, Privacy & App Install — MusiAmp | RR Tech Labs';
    case '404':
      return hi
        ? 'पेज नहीं मिला (404) — MusiAmp | RR Tech Labs'
        : 'Page Not Found (404) — MusiAmp | RR Tech Labs';
    case 'songs':
    default:
      return hi
        ? 'MusiAmp: 3D ऑफ़लाइन म्यूज़िक और बेस प्रो | RR Tech Labs'
        : 'Songs Library — MusiAmp Offline Music Player | RR Tech Labs';
  }
}

/**
 * Maps a URL hash or pathname to a known app view tab or '404' fallback.
 * @param {string} hashOrPath
 * @returns {'songs'|'studio'|'eq'|'settings'|'404'}
 */
export function resolveRouteTab(hashOrPath) {
  const raw = String(hashOrPath || '').trim().toLowerCase();
  if (!raw || raw === '#' || raw === '#/' || raw === '/' || raw === '/index.html') {
    return 'songs';
  }
  const cleaned = raw.replace(/^#+\/?/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  if (!cleaned || cleaned === 'index.html' || cleaned === 'songs' || cleaned === 'library') return 'songs';
  if (cleaned === 'studio' || cleaned === 'visualizer') return 'studio';
  if (cleaned === 'eq' || cleaned === 'equalizer') return 'eq';
  if (cleaned === 'settings' || cleaned === 'privacy' || cleaned === 'legal') return 'settings';
  return '404';
}

/**
 * Determines whether the Studio lyrics stage should auto-scroll to the active line.
 * When locked (auto-scroll paused), the user keeps manual scroll position.
 *
 * @param {boolean} isLocked
 * @param {number} activeIdx
 * @param {number} prevIdx
 * @returns {boolean}
 */
export function shouldAutoScrollLyrics(isLocked, activeIdx, prevIdx) {
  if (isLocked) return false;
  if (!Number.isInteger(activeIdx) || activeIdx < 0) return false;
  return activeIdx !== prevIdx;
}

/**
 * Creates initial state for smooth turntable platter rotation & scratching physics.
 */
export function createVinylPhysicsState() {
  return {
    angle: 0,
    velocity: 0,
    isScratching: false,
    tonearmOffset: 0
  };
}

/**
 * Advances vinyl disc rotation with realistic spin-up, coast-down damping,
 * interactive scratching velocity tracking, and inertia throw on release.
 *
 * @param {{ angle: number, velocity: number, isScratching: boolean, tonearmOffset?: number }} state
 * @param {{ isPlaying?: boolean, playbackSpeed?: number, isScratching?: boolean, scratchDeltaRad?: number, baseRadPerSec?: number, secondsPerRad?: number }} options
 * @param {number} dtSec
 * @returns {{ angle: number, velocity: number, isScratching: boolean, tonearmOffset: number, scrubSecondsDelta: number }}
 */
export function stepVinylPhysics(state, options = {}, dtSec = 0.016) {
  const dt = Math.max(0.001, Math.min(0.08, Number(dtSec) || 0.016));
  const baseSpeed = Number(options.baseRadPerSec) || 1.85;
  const playRate = Number(options.playbackSpeed) || 1.0;
  const targetVel = options.isPlaying ? baseSpeed * playRate : 0;
  const secondsPerRad = Number(options.secondsPerRad) || 1.8;

  let nextAngle = Number(state?.angle) || 0;
  let nextVel = Number(state?.velocity) || 0;
  let scrubSecondsDelta = 0;
  const scratching = Boolean(options.isScratching);

  if (scratching) {
    const delta = Number(options.scratchDeltaRad) || 0;
    nextAngle += delta;
    const instantVel = delta / dt;
    // Clamp absurd spikes while preserving snappy hand-feel
    const clampedInstant = Math.max(-28, Math.min(28, instantVel));
    nextVel = nextVel * 0.4 + clampedInstant * 0.6;
    scrubSecondsDelta = delta * secondsPerRad;
  } else {
    // Exponential motor torque smoothing (snappy spin-up, silky coast-down)
    const responseRate = options.isPlaying ? 4.8 : 2.9;
    const lerpFactor = 1 - Math.exp(-responseRate * dt);
    nextVel += (targetVel - nextVel) * lerpFactor;
    if (Math.abs(nextVel) < 0.004 && targetVel === 0) {
      nextVel = 0;
    }
    nextAngle += nextVel * dt;
  }

  // Subtle physical tonearm bounce/flutter linked to angular velocity change
  const targetArm = scratching ? Math.max(-0.08, Math.min(0.08, nextVel * 0.0035)) : 0;
  const prevArm = Number(state?.tonearmOffset) || 0;
  const tonearmOffset = prevArm + (targetArm - prevArm) * (1 - Math.exp(-10 * dt));

  return {
    angle: nextAngle,
    velocity: nextVel,
    isScratching: scratching,
    tonearmOffset,
    scrubSecondsDelta
  };
}

/**
 * RR Tech Labs Hub App Suite metadata. Status drives the dynamic "X / Y Live" badge.
 */
export const RR_HUB_APP_SUITE = [
  { id: 'jobready', name: 'JobReady CV Maker', descEn: 'Offline ATS Resume & CV Builder', descHi: 'रिज्यूमे और CV मेकर', status: 'Live', url: 'https://' + 'jobready-resume-cv-maker' + '.web.app/' },
  { id: 'purepdf', name: 'PurePDF Scanner & Editor', descEn: 'Watermark-Free Offline PDF Scanner', descHi: 'ऑफ़लाइन PDF स्कैनर और एडिटर', status: 'Live', url: 'https://' + 'purepdf-offline-pdf-scan-72f70' + '.web.app/' },
  { id: 'royalvault', name: 'Royal Calculator Vault', descEn: 'Private Calculator Locker', descHi: 'कैलकुलेटर और प्राइवेट वॉल्ट', status: 'Live', url: 'https://' + 'calculator-royal-vault' + '.web.app/' },
  { id: 'digiseva', name: 'RR Digital Seva', descEn: 'Sarkari Yojana & Citizen Hub', descHi: 'सरकारी योजना व नागरिक गाइड', status: 'Live', url: 'https://' + 'rr-digital-seva' + '.web.app/' },
  { id: 'stylishfonts', name: 'Stylish Fonts & Nickname Generator', descEn: 'Fancy Text & Bio', descHi: 'फैंसी टेक्स्ट और बायो', status: 'Live', url: 'https://' + 'stylish-fonts-nicknames' + '.web.app/' },
  { id: 'billbook', name: 'BillBook: GST & Udhaar Khata', descEn: 'Billing & Ledger', descHi: 'बिलिंग और उधार खाता', status: 'Live', url: 'https://' + 'billbook-gst-udhaar-khata' + '.web.app/' }
];

/**
 * Dynamically computes the live count badge from an app suite array.
 */
export function countLiveApps(suite = RR_HUB_APP_SUITE) {
  const list = Array.isArray(suite) ? suite : [];
  const totalCount = list.length;
  const liveCount = list.filter((item) => String(item?.status || '').toLowerCase() === 'live').length;
  return {
    liveCount,
    totalCount,
    label: `${liveCount} / ${totalCount} Live`
  };
}

/**
 * Validates and builds a new custom playlist folder record for IndexedDB.
 * Rejects empty names and case-insensitive duplicates against existing playlists.
 */
export function createPlaylistRecord(rawName, existingPlaylists = [], nowMs = Date.now()) {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 48);
  if (!name) {
    return { ok: false, error: 'empty', playlist: null };
  }
  const lower = name.toLowerCase();
  const list = Array.isArray(existingPlaylists) ? existingPlaylists : [];
  if (list.some((p) => String(p?.name || '').trim().toLowerCase() === lower)) {
    return { ok: false, error: 'duplicate', playlist: null };
  }
  const rand = Math.random().toString(36).slice(2, 7);
  return {
    ok: true,
    error: null,
    playlist: {
      id: `pl_${nowMs}_${rand}`,
      name,
      trackIds: [],
      createdAt: nowMs,
      updatedAt: nowMs
    }
  };
}

/**
 * Immutably adds or removes a track ID from a playlist record.
 */
export function toggleTrackInPlaylist(playlist, trackId, nowMs = Date.now()) {
  if (!playlist || !trackId) return playlist;
  const current = Array.isArray(playlist.trackIds) ? playlist.trackIds : [];
  const exists = current.includes(trackId);
  const trackIds = exists
    ? current.filter((id) => id !== trackId)
    : [...current, trackId];
  return {
    ...playlist,
    trackIds,
    updatedAt: nowMs
  };
}

/**
 * Adaptive low-frequency beat pulse detector for waveform seek bar keyframes.
 * Computes bass-band energy, tracks a smoothed baseline, and emits beat hits with cooldown.
 *
 * @param {ArrayLike<number>|null|undefined} freqData
 * @param {{ avgEnergy?: number, lastBeatAt?: number }} [prevState]
 * @param {number} [nowMs]
 * @returns {{ isBeat: boolean, energy: number, intensity: number, avgEnergy: number, lastBeatAt: number }}
 */
export function detectBeatPulse(freqData, prevState = {}, nowMs = 0) {
  const prevAvg = Math.max(0, Number(prevState?.avgEnergy) || 0);
  const prevBeatAt = Number(prevState?.lastBeatAt) || 0;
  const ts = Number.isFinite(Number(nowMs)) ? Number(nowMs) : 0;

  if (!freqData || !freqData.length) {
    const decayed = prevAvg * 0.85;
    return {
      isBeat: false,
      energy: 0,
      intensity: 0,
      avgEnergy: decayed < 0.005 ? 0 : decayed,
      lastBeatAt: prevBeatAt
    };
  }

  const binCount = Math.min(6, freqData.length);
  let sum = 0;
  for (let i = 0; i < binCount; i++) {
    sum += Math.max(0, Math.min(255, Number(freqData[i]) || 0));
  }
  const energy = sum / (binCount * 255);
  const nextAvg = prevAvg === 0 ? energy : (prevAvg * 0.84 + energy * 0.16);
  const threshold = Math.max(0.32, prevAvg * 1.24);
  const cooldownReady = (ts - prevBeatAt) >= 180 || prevBeatAt === 0;
  const isBeat = energy >= threshold && cooldownReady && energy > 0.05;
  const intensity = isBeat
    ? Math.max(0.25, Math.min(1, (energy - 0.25) / 0.65))
    : Math.max(0, Math.min(0.6, energy * 0.55));

  return {
    isBeat,
    energy,
    intensity,
    avgEnergy: nextAvg,
    lastBeatAt: isBeat ? ts : prevBeatAt
  };
}

/**
 * Computes clamped local ripple origin (x, y) and circle base size so scale(0 -> 2.8)
 * fills the button cleanly from the exact tap point.
 *
 * @param {{ left?: number, top?: number, width?: number, height?: number }} rect
 * @param {number} [clientX]
 * @param {number} [clientY]
 * @returns {{ x: number, y: number, size: number }}
 */
export function computeRippleGeometry(rect, clientX, clientY) {
  const left = Number(rect?.left) || 0;
  const top = Number(rect?.top) || 0;
  const width = Math.max(24, Number(rect?.width) || 44);
  const height = Math.max(24, Number(rect?.height) || 44);

  const hasCoords = Number.isFinite(clientX) && Number.isFinite(clientY) && (clientX !== 0 || clientY !== 0);
  const rawX = hasCoords ? (clientX - left) : width / 2;
  const rawY = hasCoords ? (clientY - top) : height / 2;
  const x = Math.max(0, Math.min(width, rawX));
  const y = Math.max(0, Math.min(height, rawY));

  const farthestX = Math.max(x, width - x);
  const farthestY = Math.max(y, height - y);
  const maxRadius = Math.hypot(farthestX, farthestY);
  // Final radius at scale(2.8) = (size / 2) * 2.8 = size * 1.4 >= maxRadius
  const size = Math.max(36, Math.ceil((maxRadius / 1.32) * 1.05));

  return { x, y, size };
}

const STARBURST_PALETTE = ['#fb7185', '#f43f5e', '#fbbf24', '#38bdf8', '#c084fc', '#fde68a'];

/**
 * Generates radial starburst particle vectors for the favorite-heart burst animation.
 *
 * @param {number} [count]
 * @returns {Array<{ dx: number, dy: number, size: number, delayMs: number, durationMs: number, color: string, isStar: boolean, rotationDeg: number }>}
 */
export function createStarburstParticles(count = 12) {
  const n = Math.max(0, Math.min(32, Math.floor(Number(count) || 0)));
  if (n === 0) return [];
  const particles = [];
  for (let i = 0; i < n; i++) {
    const baseAngle = (Math.PI * 2 * i) / n;
    const jitter = ((i % 3) - 1) * 0.14;
    const angle = baseAngle + jitter;
    const isOuter = i % 2 === 0;
    const dist = isOuter ? 34 + (i % 3) * 4 : 20 + (i % 3) * 3;
    particles.push({
      dx: Number((Math.cos(angle) * dist).toFixed(2)),
      dy: Number((Math.sin(angle) * dist).toFixed(2)),
      size: isOuter ? 7 : 5,
      delayMs: (i % 3) * 18,
      durationMs: isOuter ? 560 : 460,
      color: STARBURST_PALETTE[i % STARBURST_PALETTE.length],
      isStar: i % 3 === 0,
      rotationDeg: Math.round((angle * 180) / Math.PI) + (isOuter ? 45 : -30)
    });
  }
  return particles;
}

/**
 * Canonical external RR Tech Labs links (concatenated so query params never truncate).
 */
export const RR_LINKS = Object.freeze({
  WEBSITE: 'https://' + 'rr-tech-labs.web.app/',
  INSTAGRAM: 'https://' + 'instagram.com/' + 'rrtech_labs_official?jplx=M2Roa2lvM2JwbW0x',
  TELEGRAM: 'https://' + 't.me/' + 'rrtechlabs_official',
  WHATSAPP_CHANNEL: 'https://' + 'whatsapp.com/' + 'channel/' + '0029VbAJ6Hf7j6gE2eUF6a2Z'
});

/**
 * Preset durations (seconds) for gapless crossfade transitions between tracks.
 * 0 = Off, 0.4 = Seamless Gapless, 2..8 = DJ Crossfade overlap.
 */
export const CROSSFADE_OPTIONS = Object.freeze([0, 0.4, 2, 4, 6, 8]);

/**
 * Preset durations (minutes) for sleep timer. Use 'end' string for end-of-track mode.
 */
export const SLEEP_TIMER_PRESETS = Object.freeze([0, 15, 30, 45, 60]);

/**
 * Clamps a crossfade duration value (in seconds) to a safe numeric range [0, 12].
 */
export function clampCrossfadeSec(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(12, Math.round(num * 10) / 10);
}

/**
 * Computes the effective crossfade duration for a track of given duration.
 * Prevents overlap exceeding 45% of very short tracks.
 */
export function computeCrossfadeBlend(durationSec, crossfadeSec) {
  const requested = clampCrossfadeSec(crossfadeSec);
  const dur = Number(durationSec);
  if (requested <= 0 || !Number.isFinite(dur) || dur <= 0.5) {
    return { enabled: false, effectiveSec: 0, effectiveMs: 0 };
  }
  const effectiveSec = Math.round(Math.min(requested, dur * 0.45) * 100) / 100;
  return {
    enabled: effectiveSec > 0,
    effectiveSec,
    effectiveMs: Math.round(effectiveSec * 1000)
  };
}

/**
 * Formats a sleep timer state into a concise human-readable clock string.
 */
export function formatSleepCountdown(remainingSec, lang = 'en', mode = 'timer') {
  const hi = lang === 'hi';
  if (mode === 'end') {
    return hi ? 'सक्रिय · वर्तमान गाने के अंत में रुकेगा' : 'Active · Pauses after current track';
  }
  const sec = Math.max(0, Math.floor(Number(remainingSec) || 0));
  if (sec <= 0) {
    return hi ? 'बंद · सामान्य प्लेबैक जारी है' : 'Off · Playback continues normally';
  }
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const clock = `${m}:${s < 10 ? '0' : ''}${s}`;
  return hi
    ? `सक्रिय · ${clock} में म्यूज़िक रुक जाएगा`
    : `Active · Playback pauses in ${clock}`;
}

/**
 * Computes smooth linear-squared gain attenuation factor (0..1) during the final
 * fadeWindowSec seconds of an active sleep timer.
 */
export function computeSleepFadeFactor(remainingSec, fadeWindowSec = 10) {
  const rem = Number(remainingSec);
  const win = Math.max(1, Number(fadeWindowSec) || 10);
  if (!Number.isFinite(rem) || rem <= 0) return 0;
  if (rem >= win) return 1;
  const ratio = rem / win;
  return Math.round(ratio * ratio * 1000) / 1000;
}

