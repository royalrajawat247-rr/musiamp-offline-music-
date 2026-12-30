import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTrackBaseName,
  parseLrc,
  getActiveLyricIndex,
  matchLrcForTrack,
  filterTrackList,
  getNextThemeId,
  formatListeningDuration,
  formatLyricTimestamp,
  calculateTrackTransitionState,
  getBackdropConfig,
  getVisualizerModeConfig,
  calculateMiniSceneState,
  isSupportedAudioFile,
  dedupeAudioFiles,
  formatBytes,
  getTabSeoTitle,
  resolveRouteTab,
  shouldAutoScrollLyrics,
  createVinylPhysicsState,
  stepVinylPhysics,
  RR_HUB_APP_SUITE,
  countLiveApps,
  createPlaylistRecord,
  toggleTrackInPlaylist,
  detectBeatPulse,
  computeRippleGeometry,
  createStarburstParticles,
  RR_LINKS,
  CROSSFADE_OPTIONS,
  SLEEP_TIMER_PRESETS,
  clampCrossfadeSec,
  computeCrossfadeBlend,
  formatSleepCountdown,
  computeSleepFadeFactor
} from './musiamp-core.js';

test('normalizeTrackBaseName strips extension and normalizes case/spaces', () => {
  assert.equal(normalizeTrackBaseName('  Night   Drive (Edit).MP3 '), 'night drive (edit)');
  assert.equal(normalizeTrackBaseName('Song.lrc'), 'song');
});

test('parseLrc parses metadata, multi-timestamp lines, offset, and sorts cues', () => {
  const sample = `
    [ti:Neon Horizon]
    [ar:MusiAmp Artist]
    [al:Night Drive]
    [offset:500]
    [00:10.50]First line
    [00:05.50][00:20.50]Chorus hook
    [00:15]Second line
    Invalid line ignored
  `;
  const parsed = parseLrc(sample);
  assert.equal(parsed.meta.title, 'Neon Horizon');
  assert.equal(parsed.meta.artist, 'MusiAmp Artist');
  assert.equal(parsed.meta.album, 'Night Drive');
  assert.equal(parsed.meta.offsetMs, 500);
  assert.deepEqual(parsed.lines, [
    { time: 5, text: 'Chorus hook' },
    { time: 10, text: 'First line' },
    { time: 14.5, text: 'Second line' },
    { time: 20, text: 'Chorus hook' }
  ]);
});

test('getActiveLyricIndex tracks playback cursor accurately', () => {
  const lines = [
    { time: 2.0, text: 'Intro' },
    { time: 6.5, text: 'Verse 1' },
    { time: 12.0, text: 'Chorus' }
  ];
  assert.equal(getActiveLyricIndex(lines, 0), -1);
  assert.equal(getActiveLyricIndex(lines, 2.0), 0);
  assert.equal(getActiveLyricIndex(lines, 6.45), 1);
  assert.equal(getActiveLyricIndex(lines, 9.0), 1);
  assert.equal(getActiveLyricIndex(lines, 25.0), 2);
});

test('matchLrcForTrack pairs LRC text with track title or file name', () => {
  const map = new Map([['midnight groove', '[00:01.00]Hello']]);
  assert.equal(matchLrcForTrack({ title: 'Midnight Groove' }, map), '[00:01.00]Hello');
  assert.equal(matchLrcForTrack({ title: 'Other', file: { name: 'midnight groove.mp3' } }, map), '[00:01.00]Hello');
  assert.equal(matchLrcForTrack({ title: 'Missing' }, map), null);
});

test('filterTrackList filters categories and hides clips under 30s when enabled', () => {
  const tracks = [
    { id: '1', title: 'Full Song', duration: 185 },
    { id: '2', title: 'Call Rec', duration: 18 },
    { id: '3', title: 'Unloaded', duration: 0 }
  ];
  const favs = new Set(['1', '2']);

  assert.equal(filterTrackList(tracks, { category: 'all', hideShortClips: false }).length, 3);
  assert.deepEqual(
    filterTrackList(tracks, { category: 'all', hideShortClips: true }).map((t) => t.id),
    ['1', '3']
  );
  assert.deepEqual(
    filterTrackList(tracks, { category: 'favorites', favoritesSet: favs, hideShortClips: true }).map((t) => t.id),
    ['1']
  );
  assert.deepEqual(
    filterTrackList(tracks, { category: 'recent', recentIds: ['2', '1'], hideShortClips: true }).map((t) => t.id),
    ['1']
  );
});

test('getNextThemeId cycles through 3 themes and reverts cleanly', () => {
  const themes = [{ id: 'amoled' }, { id: 'neon-purple' }, { id: 'light' }];
  assert.equal(getNextThemeId('amoled', themes), 'neon-purple');
  assert.equal(getNextThemeId('neon-purple', themes), 'light');
  assert.equal(getNextThemeId('light', themes), 'amoled');
});

test('formatListeningDuration and formatLyricTimestamp format values cleanly', () => {
  assert.equal(formatListeningDuration(0), '0h 0m');
  assert.equal(formatListeningDuration(3725), '1h 2m');
  assert.equal(formatLyricTimestamp(65.8), '1:05');
});

test('calculateTrackTransitionState handles switching, repeats, and re-clicks', () => {
  const switchState = calculateTrackTransitionState('track-1', 'track-2');
  assert.equal(switchState.shouldAnimate, true);
  assert.equal(switchState.fadeOutMs, 140);
  assert.equal(switchState.fadeInMs, 260);
  assert.equal(switchState.animClasses.out, 'track-switching-out');
  assert.equal(switchState.animClasses.in, 'track-switching-in');
  assert.equal(switchState.animClasses.stage, 'track-stage-pulse');
  assert.equal(switchState.animClasses.disc, 'track-disc-pulse');
  assert.equal(switchState.animClasses.discRing, 'track-disc-ring-pulse');
  assert.equal(switchState.animClasses.dock, 'track-dock-pulse');
  assert.equal(switchState.pulseDurationMs, 720);

  const reclickState = calculateTrackTransitionState('track-1', 'track-1');
  assert.equal(reclickState.shouldAnimate, false);

  const repeatState = calculateTrackTransitionState('track-1', 'track-1', { forceSeamless: true });
  assert.equal(repeatState.shouldAnimate, true);

  const initialLoad = calculateTrackTransitionState(null, 'track-1');
  assert.equal(initialLoad.shouldAnimate, true);
});

test('getBackdropConfig returns requested 3D backdrop or defaults to cosmic', () => {
  const cosmic = getBackdropConfig('cosmic');
  assert.equal(cosmic.name, 'Cosmic DJ Stage');
  assert.equal(cosmic.accent, '#38bdf8');

  const vinyl = getBackdropConfig('vinyl');
  assert.equal(vinyl.name, 'Vinyl Lounge 3D');

  const laser = getBackdropConfig('laser');
  assert.equal(laser.name, 'Laser Festival');

  const lofi = getBackdropConfig('lofi');
  assert.equal(lofi.name, 'Rain & Lo-Fi Glass');

  const matrix = getBackdropConfig('matrix');
  assert.equal(matrix.name, 'Bass Matrix');

  const fallback = getBackdropConfig('non-existent');
  assert.equal(fallback.id, 'cosmic');
});

test('getVisualizerModeConfig returns correct label and badge for all 4 modes', () => {
  assert.equal(getVisualizerModeConfig('cyber').label, 'Cyber Sphere');
  assert.equal(getVisualizerModeConfig('turntable').label, 'Vinyl Turntable');
  assert.equal(getVisualizerModeConfig('spectrum').label, 'Neon Spectrum');
  assert.equal(getVisualizerModeConfig('pulse').label, 'Pulse Core');
  assert.equal(getVisualizerModeConfig('unknown').id, 'cyber');
});

test('calculateMiniSceneState handles Stage 1 frost, Stage 2 characters, and dismiss', () => {
  // Stage 1: frost creeping inward (0s - 2.5s)
  const st1 = calculateMiniSceneState(1.25);
  assert.equal(st1.stage, 'stage1');
  assert.equal(st1.frostInward, 0.5);
  assert.equal(st1.charactersInward, 0);
  assert.equal(st1.isFinished, false);

  // Stage 2: characters gliding in (2.5s - 16s)
  const st2 = calculateMiniSceneState(3.5);
  assert.equal(st2.stage, 'stage2');
  assert.equal(st2.frostInward, 1);
  assert.equal(st2.charactersInward, 1);
  assert.equal(st2.isFinished, false);

  // Dismiss: reversing outward over 650ms
  const disMid = calculateMiniSceneState(5.0, true, 0.325);
  assert.equal(disMid.stage, 'dismissing');
  assert.equal(Math.round(disMid.frostInward * 10) / 10, 0.5);
  assert.equal(Math.round(disMid.charactersInward * 10) / 10, 0.5);
  assert.equal(disMid.isFinished, false);

  const disDone = calculateMiniSceneState(5.0, true, 0.7);
  assert.equal(disDone.stage, 'dismissing');
  assert.equal(disDone.isFinished, true);
});

test('isSupportedAudioFile recognizes all 7 required formats and audio MIME types', () => {
  ['a.mp3', 'b.wav', 'c.m4a', 'd.ogg', 'e.flac', 'f.aac', 'g.webm'].forEach((name) => {
    assert.equal(isSupportedAudioFile(name), true);
  });
  assert.equal(isSupportedAudioFile('track.unknown', 'audio/mpeg'), true);
  assert.equal(isSupportedAudioFile('cover.png', 'image/png'), false);
  assert.equal(isSupportedAudioFile('notes.txt', 'text/plain'), false);
});

test('dedupeAudioFiles deduplicates by normalized filename and size', () => {
  const existing = new Set(['midnight beat::4096']);
  const result = dedupeAudioFiles(existing, [
    { name: 'Midnight Beat.mp3', size: 4096 },
    { name: 'Midnight Beat.mp3', size: 8192 },
    { name: 'New Track.flac', size: 1024 },
    { name: 'new track.wav', size: 1024 }
  ]);
  assert.equal(result.unique.length, 2);
  assert.equal(result.skipped, 2);
  assert.equal(result.unique[0].size, 8192);
  assert.equal(result.unique[1].name, 'New Track.flac');
});

test('formatBytes formats bytes, KB, MB, and GB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatBytes(1.5 * 1024 * 1024 * 1024), '1.50 GB');
});

test('getTabSeoTitle returns unique titles per tab in EN and HI', () => {
  const enTitles = ['songs', 'studio', 'eq', 'settings', '404'].map((t) => getTabSeoTitle(t, 'en'));
  const hiTitles = ['songs', 'studio', 'eq', 'settings', '404'].map((t) => getTabSeoTitle(t, 'hi'));
  assert.equal(new Set(enTitles).size, 5);
  assert.equal(new Set(hiTitles).size, 5);
  assert.match(enTitles[1], /Studio/);
  assert.match(hiTitles[2], /इक्वलाइज़र/);
});

test('resolveRouteTab resolves valid routes and returns 404 for unknown paths', () => {
  assert.equal(resolveRouteTab(''), 'songs');
  assert.equal(resolveRouteTab('/'), 'songs');
  assert.equal(resolveRouteTab('#studio'), 'studio');
  assert.equal(resolveRouteTab('#/equalizer'), 'eq');
  assert.equal(resolveRouteTab('#eq'), 'eq');
  assert.equal(resolveRouteTab('#settings'), 'settings');
  assert.equal(resolveRouteTab('#/unknown-page'), '404');
  assert.equal(resolveRouteTab('/does-not-exist'), '404');
});

test('shouldAutoScrollLyrics respects lock state and active index changes', () => {
  assert.equal(shouldAutoScrollLyrics(false, 2, 1), true);
  assert.equal(shouldAutoScrollLyrics(false, 2, 2), false);
  assert.equal(shouldAutoScrollLyrics(false, -1, 0), false);
  assert.equal(shouldAutoScrollLyrics(true, 3, 1), false);
});

test('stepVinylPhysics handles smooth spin-up, coast-down, scratching, and inertia', () => {
  let state = createVinylPhysicsState();
  // Smooth spin-up when playing
  for (let i = 0; i < 20; i++) {
    state = stepVinylPhysics(state, { isPlaying: true, playbackSpeed: 1.0 }, 0.05);
  }
  assert.ok(state.velocity > 1.7 && state.velocity <= 1.86);
  assert.ok(state.angle > 1.0);

  // Interactive reverse scratch produces negative scrubSecondsDelta and rotates disc back
  const angleBefore = state.angle;
  const scratched = stepVinylPhysics(state, { isPlaying: true, isScratching: true, scratchDeltaRad: -0.5, secondsPerRad: 2.0 }, 0.016);
  assert.equal(scratched.angle, angleBefore - 0.5);
  assert.equal(scratched.scrubSecondsDelta, -1.0);
  assert.ok(scratched.velocity < 0);

  // Coast-down smoothly decays toward 0 when paused
  let coast = scratched;
  for (let i = 0; i < 70; i++) {
    coast = stepVinylPhysics(coast, { isPlaying: false }, 0.05);
  }
  assert.equal(coast.velocity, 0);
});

test('countLiveApps dynamically counts Live items in RR_HUB_APP_SUITE', () => {
  const stats = countLiveApps(RR_HUB_APP_SUITE);
  assert.equal(stats.liveCount, 6);
  assert.equal(stats.totalCount, 6);
  assert.equal(stats.label, '6 / 6 Live');
  assert.equal(countLiveApps([{ status: 'Live' }, { status: 'SOON' }]).label, '1 / 2 Live');
});

test('createPlaylistRecord validates names, prevents duplicates, and builds IndexedDB record', () => {
  assert.deepEqual(createPlaylistRecord('   ', []), { ok: false, error: 'empty', playlist: null });
  const created = createPlaylistRecord('  Gym   Hits  ', [], 1700000000000);
  assert.equal(created.ok, true);
  assert.equal(created.playlist.name, 'Gym Hits');
  assert.deepEqual(created.playlist.trackIds, []);
  assert.ok(created.playlist.id.startsWith('pl_1700000000000_'));

  const dup = createPlaylistRecord('gym hits', [created.playlist]);
  assert.equal(dup.ok, false);
  assert.equal(dup.error, 'duplicate');
});

test('toggleTrackInPlaylist adds/removes tracks and filterTrackList filters playlist category', () => {
  const base = createPlaylistRecord('Road Trip', [], 1000).playlist;
  const added1 = toggleTrackInPlaylist(base, 't2', 1001);
  const added2 = toggleTrackInPlaylist(added1, 't1', 1002);
  assert.deepEqual(added2.trackIds, ['t2', 't1']);

  const tracks = [
    { id: 't1', title: 'One', duration: 120 },
    { id: 't2', title: 'Two', duration: 18 },
    { id: 't3', title: 'Three', duration: 200 }
  ];
  const filtered = filterTrackList(tracks, { category: `playlist:${added2.id}`, playlistTrackIds: added2.trackIds });
  assert.deepEqual(filtered.map((t) => t.id), ['t2', 't1']);
  const filteredNoShort = filterTrackList(tracks, { category: `playlist:${added2.id}`, playlistTrackIds: added2.trackIds, hideShortClips: true });
  assert.deepEqual(filteredNoShort.map((t) => t.id), ['t1']);

  const removed = toggleTrackInPlaylist(added2, 't2', 1003);
  assert.deepEqual(removed.trackIds, ['t1']);
});

test('filterTrackList filters tracks in real time by title or artist', () => {
  const tracks = [
    { id: '1', title: 'Midnight Neon Drive', artist: 'Arijit Synth', duration: 210 },
    { id: '2', title: 'Bassline Overdrive', artist: 'DJ Vikrant', duration: 190 },
    { id: '3', title: 'Morning Acoustic', artist: 'Arijit Synth', duration: 25 }
  ];
  assert.deepEqual(
    filterTrackList(tracks, { searchQuery: '  ARIJIT ' }).map((t) => t.id),
    ['1', '3']
  );
  assert.deepEqual(
    filterTrackList(tracks, { searchQuery: 'arijit', hideShortClips: true }).map((t) => t.id),
    ['1']
  );
  assert.deepEqual(
    filterTrackList(tracks, { searchQuery: 'overdrive' }).map((t) => t.id),
    ['2']
  );
  assert.deepEqual(
    filterTrackList(tracks, { searchQuery: 'nonexistent-song' }).map((t) => t.id),
    []
  );
});

test('detectBeatPulse identifies bass peaks with adaptive threshold and cooldown', () => {
  const silent = detectBeatPulse(null, { avgEnergy: 0.4, lastBeatAt: 0 }, 500);
  assert.equal(silent.isBeat, false);
  assert.ok(silent.avgEnergy < 0.4);

  // Baseline frame
  const base = new Uint8Array([90, 85, 80, 75, 70, 65]); // ~0.304
  const state1 = detectBeatPulse(base, { avgEnergy: 0.30, lastBeatAt: 0 }, 1000);
  assert.equal(state1.isBeat, false);

  // Sudden bass transient triggers beat
  const drop = new Uint8Array([235, 225, 210, 195, 180, 165]);
  const hit = detectBeatPulse(drop, state1, 1300);
  assert.equal(hit.isBeat, true);
  assert.ok(hit.intensity >= 0.45);
  assert.equal(hit.lastBeatAt, 1300);

  // Too soon within 180ms cooldown does not double-fire
  const suppressed = detectBeatPulse(drop, hit, 1380);
  assert.equal(suppressed.isBeat, false);

  // Fires again after cooldown clears
  const nextDrop = new Uint8Array([250, 245, 240, 230, 220, 210]);
  const nextHit = detectBeatPulse(nextDrop, suppressed, 1600);
  assert.equal(nextHit.isBeat, true);
});

test('computeRippleGeometry calculates clamped origin and scaling coverage', () => {
  const g1 = computeRippleGeometry({ left: 100, top: 200, width: 180, height: 42 }, 112, 221);
  assert.equal(g1.x, 12);
  assert.equal(g1.y, 21);
  // At scale 2.8, radius = (size / 2) * 2.8 >= distance to farthest corner (168, 21)
  assert.ok((g1.size / 2) * 2.8 >= Math.hypot(168, 21));

  // Keyboard / missing pointer falls back to center
  const g2 = computeRippleGeometry({ left: 0, top: 0, width: 120, height: 40 }, 0, 0);
  assert.equal(g2.x, 60);
  assert.equal(g2.y, 20);
});

test('createStarburstParticles generates radial sparks with valid bounds', () => {
  assert.deepEqual(createStarburstParticles(0), []);
  const burst = createStarburstParticles(12);
  assert.equal(burst.length, 12);
  burst.forEach((p) => {
    const r = Math.hypot(p.dx, p.dy);
    assert.ok(r >= 19 && r <= 44);
    assert.ok(p.size >= 5 && p.size <= 7);
    assert.ok(p.durationMs >= 460 && p.durationMs <= 560);
    assert.ok(typeof p.color === 'string' && p.color.startsWith('#'));
  });
  assert.ok(burst.some((p) => p.isStar));
  assert.ok(burst.some((p) => !p.isStar));
});

test('RR_LINKS are well-formed HTTPS URLs with no missing slashes', () => {
  assert.equal(RR_LINKS.WEBSITE, 'https://rr-tech-labs.web.app/');
  assert.equal(RR_LINKS.INSTAGRAM, 'https://instagram.com/rrtech_labs_official?jplx=M2Roa2lvM2JwbW0x');
  assert.equal(RR_LINKS.TELEGRAM, 'https://t.me/rrtechlabs_official');
  assert.equal(RR_LINKS.WHATSAPP_CHANNEL, 'https://whatsapp.com/channel/0029VbAJ6Hf7j6gE2eUF6a2Z');
  for (const url of Object.values(RR_LINKS)) {
    const parsed = new URL(url);
    assert.equal(parsed.protocol, 'https:');
    assert.ok(parsed.hostname.includes('.'));
  }
});

test('clampCrossfadeSec and computeCrossfadeBlend handle edge cases safely', () => {
  assert.ok(CROSSFADE_OPTIONS.includes(0));
  assert.ok(CROSSFADE_OPTIONS.includes(4));
  assert.ok(SLEEP_TIMER_PRESETS.includes(15));
  assert.equal(clampCrossfadeSec(-3), 0);
  assert.equal(clampCrossfadeSec('invalid'), 0);
  assert.equal(clampCrossfadeSec(4.26), 4.3);
  assert.equal(clampCrossfadeSec(25), 12);

  assert.deepEqual(computeCrossfadeBlend(180, 0), { enabled: false, effectiveSec: 0, effectiveMs: 0 });
  assert.deepEqual(computeCrossfadeBlend(180, 4), { enabled: true, effectiveSec: 4, effectiveMs: 4000 });
  assert.deepEqual(computeCrossfadeBlend(4, 8), { enabled: true, effectiveSec: 1.8, effectiveMs: 1800 });
  assert.deepEqual(computeCrossfadeBlend(0.2, 2), { enabled: false, effectiveSec: 0, effectiveMs: 0 });
});

test('formatSleepCountdown and computeSleepFadeFactor format and attenuate accurately', () => {
  assert.match(formatSleepCountdown(0, 'en'), /^Off/);
  assert.match(formatSleepCountdown(125, 'en'), /2:05/);
  assert.match(formatSleepCountdown(0, 'en', 'end'), /current track/i);
  assert.match(formatSleepCountdown(65, 'hi'), /1:05/);
  assert.match(formatSleepCountdown(0, 'hi', 'end'), /अंत में/);

  assert.equal(computeSleepFadeFactor(25, 10), 1);
  assert.equal(computeSleepFadeFactor(10, 10), 1);
  assert.equal(computeSleepFadeFactor(5, 10), 0.25);
  assert.equal(computeSleepFadeFactor(0, 10), 0);
  assert.equal(computeSleepFadeFactor(-2, 10), 0);
});
