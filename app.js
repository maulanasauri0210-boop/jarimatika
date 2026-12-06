const $ = selector => document.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let audioContext;
let userInteracted = false;
let muted = false;
const defaultProfiles = [{ id: 'kakak', name: 'Kakak' }, { id: 'adik', name: 'Adik' }];

function readProfiles() {
  try {
    const profiles = JSON.parse(localStorage.getItem('jarimatika-profiles'));
    if (Array.isArray(profiles) && profiles.length) {
      const validProfiles = profiles.filter(profile => profile?.id && profile?.name).map(profile => ({ id: String(profile.id), name: String(profile.name) }));
      if (validProfiles.length) return validProfiles;
    }
  } catch {}
  localStorage.setItem('jarimatika-profiles', JSON.stringify(defaultProfiles));
  return defaultProfiles.map(profile => ({ ...profile }));
}

function getActiveProfile() {
  const profiles = readProfiles();
  let activeId = null;
  try { activeId = localStorage.getItem('jarimatika-active-profile'); } catch {}
  const active = profiles.find(profile => profile.id === activeId) || profiles[0];
  try { localStorage.setItem('jarimatika-active-profile', active.id); } catch {}
  return active;
}

function getProfileKey(key) {
  const suffix = String(key).replace(/^jarimatika-/, '');
  return `jarimatika-${getActiveProfile().id}-${suffix}`;
}

function getProfileStorageKey(profileId, key) {
  const suffix = String(key).replace(/^jarimatika-/, '');
  return `jarimatika-${profileId}-${suffix}`;
}

function migrateProfiles() {
  let migrated = false;
  try { migrated = localStorage.getItem('jarimatika-migrated-profiles') === 'true'; } catch {}
  const profiles = readProfiles();
  if (!migrated) {
    ['stars', 'unlocked', 'level', 'last-session'].forEach(suffix => {
      const oldKey = `jarimatika-${suffix}`;
      const newKey = `jarimatika-kakak-${suffix}`;
      try {
        const oldValue = localStorage.getItem(oldKey);
        if (oldValue !== null && localStorage.getItem(newKey) === null) localStorage.setItem(newKey, oldValue);
        if (oldValue !== null) localStorage.removeItem(oldKey);
      } catch {}
    });
    try {
      if (!localStorage.getItem('jarimatika-active-profile')) localStorage.setItem('jarimatika-active-profile', profiles[0].id);
      localStorage.setItem('jarimatika-migrated-profiles', 'true');
    } catch {}
  }
}

migrateProfiles();

// Restruktur level v2 (Des 2026): urutan lama [×6, ×7, ×8–9, ×10+, Pemula 2–5]
// menjadi [tambah, kurang, ×2–5, ×6, ×7, ×8–9, ×10+].
// 'level' (level aktif) dan 'completed-levels' dipetakan per indeks:
// 0->3, 1->4, 2->5, 3->6, 4->2.
// 'unlocked' adalah WATERMARK (level tertinggi yang terbuka), bukan indeks
// biasa — "tambah 2" akan salah (Pemula lama indeks 4, di luar urutan).
// Yang benar: watermark baru = indeks baru tertinggi dari semua level lama
// yang sudah terbuka (0..U) plus Pemula (kini indeks 2).
// Contoh: U lama 1 (×6+×7 terbuka) -> max(3, 4, 2) = 4; U lama 4 (semua
// terbuka) -> 6. Jadi tidak ada level yang tiba-tiba terkunci lagi.
const LEVEL_MIGRATION = { 0: 3, 1: 4, 2: 5, 3: 6, 4: 2 };
function remapUnlocked(old) {
  let max = 2; // Perkalian 2–5 (dulu Pemula) selalu terbuka.
  for (let i = 0; i <= old; i++) {
    if (LEVEL_MIGRATION[i] !== undefined) max = Math.max(max, LEVEL_MIGRATION[i]);
  }
  return max;
}
function remapStoredLevelIndex(profileId) {
  try {
    const levelKey = getProfileStorageKey(profileId, 'jarimatika-level');
    const levelRaw = localStorage.getItem(levelKey);
    if (levelRaw !== null) {
      const old = parseInt(levelRaw, 10);
      if (Number.isInteger(old) && LEVEL_MIGRATION[old] !== undefined) localStorage.setItem(levelKey, String(LEVEL_MIGRATION[old]));
    }
  } catch {}
  try {
    const unlockedKey = getProfileStorageKey(profileId, 'jarimatika-unlocked');
    const unlockedRaw = localStorage.getItem(unlockedKey);
    if (unlockedRaw !== null) {
      const old = parseInt(unlockedRaw, 10);
      if (Number.isInteger(old) && old >= 0) localStorage.setItem(unlockedKey, String(remapUnlocked(Math.min(old, 4))));
    }
  } catch {}
  try {
    const completedKey = getProfileStorageKey(profileId, 'jarimatika-completed-levels');
    const completedRaw = localStorage.getItem(completedKey);
    if (completedRaw !== null) {
      const list = JSON.parse(completedRaw);
      if (Array.isArray(list)) localStorage.setItem(completedKey, JSON.stringify(list.map(value => (LEVEL_MIGRATION[value] !== undefined ? LEVEL_MIGRATION[value] : value))));
    }
  } catch {}
}
function migrateLevelStructure() {
  let done = false;
  try { done = localStorage.getItem('jarimatika-levels-v2') === 'true'; } catch {}
  if (done) return;
  readProfiles().forEach(profile => {
    remapStoredLevelIndex(profile.id);
    // Contoh terpandu tampil sekali lagi — isinya kini mengikuti level
    // (tambah/kurang/kali), dan anak belum pernah melihat contoh tambah/kurang.
    try { localStorage.removeItem(getProfileStorageKey(profile.id, 'jarimatika-guided-seen')); } catch {}
  });
  try { localStorage.setItem('jarimatika-levels-v2', 'true'); } catch {}
}
migrateLevelStructure();
try { muted = localStorage.getItem('jarimatika-muted') === 'true'; } catch {}

let voiceUnavailable = false;
let voiceCheckTimer = 0;

// A4: beri tahu anak/orang tua kalau suara tidak bisa diputar di HP ini.
function updateSoundStatus() {
  const status = $('#sound-status');
  if (!status) return;
  if (voiceUnavailable) {
    status.textContent = '🔇 Suara tidak tersedia di HP ini — narasi tidak bisa diputar, tapi nada tetap berbunyi.';
    status.hidden = false;
  } else if (muted) {
    status.textContent = '🔇 Suara mati — ketuk ikon speaker di atas untuk menyalakan.';
    status.hidden = false;
  } else {
    status.hidden = true;
  }
}

function markVoiceUnavailable() {
  if (voiceUnavailable) return;
  voiceUnavailable = true;
  updateSoundStatus();
}

function checkVoicesAvailable() {
  try {
    if (!('speechSynthesis' in window)) { markVoiceUnavailable(); return; }
    if (window.speechSynthesis.getVoices().length > 0) {
      voiceUnavailable = false;
      updateSoundStatus();
      return;
    }
    // Daftar suara kadang baru terisi beberapa detik kemudian (Android) —
    // periksa sekali lagi sebelum menyimpulkan suara tidak tersedia.
    if (!voiceCheckTimer) {
      voiceCheckTimer = window.setTimeout(() => {
        voiceCheckTimer = 0;
        try {
          if (window.speechSynthesis.getVoices().length === 0) markVoiceUnavailable();
          else { voiceUnavailable = false; updateSoundStatus(); }
        } catch { markVoiceUnavailable(); }
      }, 4000);
    }
  } catch { markVoiceUnavailable(); }
}

function updateMuteButton() {
  const button = $('#mute-btn');
  if (!button) return;
  button.setAttribute('aria-pressed', String(muted));
  button.setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Matikan suara');
  button.classList.toggle('is-muted', muted);
  updateSoundStatus();
}

function getAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioContext = new AudioContextClass();
  }
  return audioContext;
}

function unlockAudio() {
  userInteracted = true;
  try {
    const context = getAudioContext();
    if (context?.state === 'suspended') context.resume().catch(() => {});
  } catch {}
}

function tone(frequency, duration, start = 0, type = 'sine', volume = 0.045) {
  if (muted || !userInteracted) return;
  try {
    const context = getAudioContext();
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const when = context.currentTime + start;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(when);
    oscillator.stop(when + duration + 0.02);
  } catch {}
}

function playClick() { tone(620, 0.08, 0, 'sine', 0.035); }
function playCorrect() {
  tone(523.25, 0.14, 0, 'sine', 0.045);
  tone(659.25, 0.14, 0.09, 'sine', 0.045);
  tone(783.99, 0.2, 0.18, 'sine', 0.05);
}
function playWrong() {
  tone(294, 0.18, 0, 'sine', 0.028);
  tone(247, 0.23, 0.12, 'sine', 0.024);
}
function playFanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => tone(frequency, 0.22, index * 0.1, 'sine', 0.05));
}
function playTimerTick() { tone(880, 0.045, 0, 'square', 0.02); }

function speak(text) {
  if (!userInteracted || muted) return;
  if (!('speechSynthesis' in window)) { markVoiceUnavailable(); return; }
  try {
    const voices = window.speechSynthesis.getVoices();
    // Di Android, daftar suara sering masih kosong saat pertama dipanggil —
    // coba lagi begitu daftar suara siap.
    if (!voices.length) {
      const retry = () => {
        window.speechSynthesis.removeEventListener('voiceschanged', retry);
        if (!muted && userInteracted) speak(text);
      };
      window.speechSynthesis.addEventListener('voiceschanged', retry);
      checkVoicesAvailable();
      return;
    }
    voiceUnavailable = false;
    updateSoundStatus();
    const voice = voices.find(item => item.lang?.toLowerCase() === 'id-id') || voices.find(item => item.lang?.toLowerCase().startsWith('id-'));
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.rate = 0.9;
    // Kalau HP tidak punya suara Bahasa Indonesia, pakai suara default HP —
    // tetap bersuara, jangan diam.
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  } catch {}
}

// Kalau daftar suara baru terisi belakangan, hapus pemberitahuan "tidak tersedia".
if ('speechSynthesis' in window) {
  try {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      try {
        if (window.speechSynthesis.getVoices().length > 0) { voiceUnavailable = false; updateSoundStatus(); }
      } catch {}
    });
  } catch {}
}

document.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
document.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') unlockAudio();
}, { capture: true });
document.addEventListener('click', event => {
  if (event.target.closest('button')) playClick();
}, { capture: true });

// Restruktur level (Des 2026, disetujui Sopian): dasar dulu —
// L1 tambah, L2 kurang, baru perkalian. Indeks lama -> baru: 0->3, 1->4, 2->5, 3->6, 4->2.
const levels = [
  { label: 'Pertambahan', description: '1 + 1 sampai 10 + 10 — untuk Adik', op: '+' },
  { label: 'Pengurangan', description: 'Kurang sampai 20 · hasil tidak negatif', op: '−' },
  { label: 'Perkalian 2–5', description: '2 × 2 sampai 5 × 5', factors: [2, 3, 4, 5] },
  { label: 'Perkalian 6', description: '6 × 6 sampai 6 × 9', factors: [6] },
  { label: 'Perkalian 7', description: '7 × 6 sampai 7 × 9', factors: [7] },
  { label: 'Perkalian 8–9', description: '8 × 6 sampai 9 × 9', factors: [8, 9] },
  { label: 'Perkalian 10 + campuran', description: '10 dan campuran 6–10', factors: [10, 6, 7, 8, 9] }
];

const storedLevel = key => Math.min(levels.length - 1, Math.max(0, parseInt(localStorage.getItem(getProfileKey(key)), 10) || 0));
const badgeDefinitions = [
  { id: 'bintang-pertama', name: 'Bintang Pertama', requirement: 'Dapatkan 1 bintang di game apa pun.' },
  { id: 'kombo-10', name: '10 Benar Beruntun', requirement: 'Jawab 10 soal benar beruntun dalam satu sesi.' },
  { id: 'master-perkalian', name: 'Master Perkalian', requirement: 'Selesaikan Bermain 10 soal tanpa salah.' },
  { id: 'rajin-3-hari', name: 'Rajin 3 Hari', requirement: 'Main 3 hari berturut-turut.' },
  { id: 'penakluk-level', name: 'Penakluk Level', requirement: 'Selesaikan ketujuh level.' }
];

function readProfileJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(getProfileKey(key))) || fallback; } catch { return fallback; }
}

function writeProfileJson(key, value) {
  try { localStorage.setItem(getProfileKey(key), JSON.stringify(value)); } catch {}
}

function recordPlayDate() {
  const dates = readProfileJson('jarimatika-play-dates', []);
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  if (!dates.includes(today)) writeProfileJson('jarimatika-play-dates', [...dates, today]);
}

function recordStars(count) {
  if (!count) return;
  const record = Number(localStorage.getItem(getProfileKey('jarimatika-stars'))) || 0;
  localStorage.setItem(getProfileKey('jarimatika-stars'), String(Math.max(record, count)));
}

function todayString() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

// B4: streak = hari BERURUTAN (bukan sekadar tanggal berbeda).
function computeStreak(dates) {
  if (!dates?.length) return 0;
  const dayMs = 86400000;
  const toDate = value => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d); };
  const sorted = [...dates].sort();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const last = toDate(sorted[sorted.length - 1]);
  if (Math.round((today - last) / dayMs) > 1) return 0;
  let streak = 0;
  let expected = last;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const day = toDate(sorted[i]);
    if (day.getTime() === expected.getTime()) {
      streak += 1;
      expected = new Date(expected.getTime() - dayMs);
    } else if (day.getTime() < expected.getTime()) {
      break;
    }
  }
  return streak;
}

// B3: hasil per mode (game, race, tebak, bentuk, berhitung) per profil.
const MODE_LABELS = { game: 'Bermain', race: 'Lomba Waktu', tebak: 'Tebak Jari', bentuk: 'Bentuk Angka', berhitung: 'Berhitung' };
function recordModeSession(mode, data) {
  const stats = readProfileJson('jarimatika-mode-stats', {});
  const prev = stats[mode] || { sessions: 0, stars: 0, best: 0, correct: 0, total: 0 };
  stats[mode] = {
    sessions: prev.sessions + 1,
    stars: prev.stars + (data.stars || 0),
    best: Math.max(prev.best, data.stars || 0),
    correct: prev.correct + (data.correct || 0),
    total: prev.total + (data.total || 0)
  };
  writeProfileJson('jarimatika-mode-stats', stats);
}

function showBadgeBanner(name) {
  const banner = $('#badge-banner');
  if (!banner) return;
  banner.textContent = `Lencana baru: ${name}!`;
  banner.hidden = false;
  clearTimeout(showBadgeBanner.timer);
  showBadgeBanner.timer = window.setTimeout(() => { banner.hidden = true; }, 3600);
  launchConfetti();
}

const praiseMessages = ['Hebat! 🎉', 'Kamu bisa! 🎈', 'Luar biasa! 🌟', 'Pintar sekali! 😄'];
const encouragementMessages = ['Coba lagi yuk 💪', 'Sedikit lagi! 🙂'];

// B5: wajah maskot kecil yang ekspresinya berubah (senyum / sedih).
function miniMascot(mood) {
  const mouth = mood === 'sad'
    ? '<path d="M13 27q7-6 14 0" fill="none" stroke="#361c0d" stroke-width="2.5" stroke-linecap="round"/>'
    : '<path d="M12 25q8 8 16 0" fill="none" stroke="#361c0d" stroke-width="2.5" stroke-linecap="round"/>';
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#ffdab0" stroke="#361c0d" stroke-width="2.5"/><circle cx="13" cy="15" r="2.6" fill="#321d0c"/><circle cx="27" cy="15" r="2.6" fill="#321d0c"/>${mouth}</svg>`;
}

function setMascotReaction(container, message, kind) {
  const reaction = container?.querySelector('.mascot-reaction');
  if (!reaction) return;
  reaction.className = `mascot-reaction ${kind}`;
  reaction.textContent = message;
  const face = container.querySelector('.mascot-face');
  if (face) {
    const mood = kind === 'try' ? 'sad' : 'happy';
    face.dataset.mood = mood;
    face.innerHTML = miniMascot(mood);
  }
}

function launchConfetti() {
  const layer = $('#confetti-layer');
  if (!layer) return;
  layer.replaceChildren();
  const colors = ['#ff6709', '#ffca0c', '#39a852', '#238bd1', '#d957b5', '#8b5cf6'];
  for (let index = 0; index < 40; index += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.setProperty('--confetti-x', `${Math.random() * 100}%`);
    piece.style.setProperty('--confetti-delay', `${Math.random() * 180}ms`);
    piece.style.setProperty('--confetti-duration', `${1100 + Math.random() * 650}ms`);
    piece.style.setProperty('--confetti-rotate', `${Math.random() * 360}deg`);
    piece.style.setProperty('--confetti-color', colors[index % colors.length]);
    layer.append(piece);
  }
  window.setTimeout(() => layer.replaceChildren(), 2100);
}

function checkBadges() {
  const earned = readProfileJson('jarimatika-badges', []);
  const dates = readProfileJson('jarimatika-play-dates', []);
  const completedLevels = readProfileJson('jarimatika-completed-levels', []);
  const stars = Number(localStorage.getItem(getProfileKey('jarimatika-stars'))) || 0;
  const conditions = {
    'bintang-pertama': stars >= 1,
    'kombo-10': Boolean(state.game?.bestStreak >= 10),
    'master-perkalian': Boolean(state.game?.completed === 10 && state.game?.wrongAnswers === 0),
    'rajin-3-hari': computeStreak(dates) >= 3,
    'penakluk-level': completedLevels.length >= 7
  };
  const newlyEarned = badgeDefinitions.filter(badge => conditions[badge.id] && !earned.includes(badge.id));
  if (newlyEarned.length) {
    writeProfileJson('jarimatika-badges', [...earned, ...newlyEarned.map(badge => badge.id)]);
    showBadgeBanner(newlyEarned[0].name);
  }
  if (state.screen === 'koleksi') renderKoleksi();
}

const state = {
  unlocked: Math.max(storedLevel('jarimatika-unlocked'), storedLevel('jarimatika-level')),
  level: storedLevel('jarimatika-level'),
  screen: 'home',
  returnFromLevels: 'home',
  tutorial: 0,
  game: null,
  basics: null,
  bentuk: null,
  race: null,
  raceInterval: 0,
  tebak: null,
  berhitung: null,
  timer: 0,
  practiceStarted: false
};

const instructions = [
  'Kepalkan tangan kanan.',
  'Buka telunjuk kanan.',
  'Tambah jari tengah.',
  'Tambah jari manis.',
  'Buka empat jari kanan tanpa ibu jari.',
  'Hanya ibu jari kanan terbuka.',
  'Buka ibu jari dan telunjuk kanan.',
  'Buka ibu jari, telunjuk, dan tengah kanan.',
  'Buka ibu jari, telunjuk, tengah, dan manis kanan.',
  'Buka semua jari kanan.'
];

const steps = [
  { title: 'Kenalan dengan tanganmu', dot: 0, kind: 'intro' },
  ...instructions.map((instruction, number) => ({
    title: `Angka ${number}`,
    header: number >= 4 ? 'Kenalan dengan Jarimatika' : undefined,
    dot: number === 0 ? 1 : number < 4 ? 2 : (number - 4) % 3,
    kind: 'digit',
    number,
    instruction
  })),
  {
    title: 'Puluhan', kind: 'tens',
    instruction: 'Di tangan kiri, telunjuk, jari tengah, jari manis, dan kelingking masing-masing bernilai 10.'
  },
  { title: 'Angka 10', kind: 'left', number: 10, instruction: 'Buka telunjuk kiri.' },
  { title: 'Angka 50', kind: 'left', number: 50, instruction: 'Buka ibu jari kiri saja.' },
  { title: 'Angka 12', kind: 'pair', instruction: 'Tangan kiri menunjukkan 10. Tangan kanan menunjukkan 2.' },
  { title: 'Coba jumlahkan', kind: 'quiz' },
  {
    title: 'Latihan selesai!', kind: 'finish',
    instruction: 'Buka ibu jari kanan untuk 5. Tambahkan telunjuk dan jari tengah untuk menjadi 7.'
  }
];

const use = (id, className = '') => `<svg class="${className}" aria-hidden="true"><use href="#${id}"/></svg>`;
const rays = () => use('rays', 'rays') + use('rays', 'rays right');
const badge = title => `<div class="cloud-badge ${title.length > 12 ? 'long' : ''}">${use('cloud')}${rays()}<h1 id="tutorial-title" tabindex="-1">${title}</h1></div>`;
const art = (content, classes = '') => `<div class="art ${classes}">${use('puff', 'puff')}${rays()}${content}</div>`;
const card = (content, detail = false) => `<p class="instruction ${detail ? 'detail' : ''}">${content}</p>`;
const tile = (value, big = false) => `<span class="tile ${big ? 'big' : ''}">${value}</span>`;
const formula = (...values) => `<div class="formula">${values.map(value => typeof value === 'number' || value === '?' ? tile(value) : `<span>${value}</span>`).join(' ')}</div>`;
const nextButton = () => `<button class="primary" data-next>Lanjut ${use('play')}</button>`;

const digits = [
  {
    name: 'ibu jari',
    upHit: 'M103 126C83 109 50 88 37 109C31 123 63 141 80 153L99 170Z',
    down: 'M109 155C119 141 138 138 158 144C177 149 184 160 173 172C165 182 150 174 138 182C131 188 118 184 109 177',
    downHit: 'M109 151C120 139 154 136 173 147C188 160 175 176 164 175L140 177L119 184L106 177Z'
  },
  {
    name: 'telunjuk',
    up: 'C115 106 105 67 105 34C105 12 130 9 135 30L144 125',
    upHit: 'M112 131C117 101 95 34 106 21C115 8 133 13 136 29L146 127Z',
    down: 'C108 107 119 82 135 91C152 99 150 124 147 139C143 161 121 158 116 144C112 134 113 122 111 115',
    downHit: 'M115 96Q130 81 144 100Q156 119 144 146Q134 164 120 149Q111 137 115 96Z'
  },
  {
    name: 'jari tengah',
    up: 'L151 27C153 2 180 4 181 26L177 129',
    upHit: 'M144 128L149 24C151 4 180 1 183 25L178 129Z',
    down: 'C143 102 152 77 170 86C187 94 180 128 177 140C172 160 152 159 146 145C143 135 146 121 146 111',
    downHit: 'M148 91Q163 78 177 88Q190 102 177 143Q170 164 150 151Q140 147 148 91Z'
  },
  {
    name: 'jari manis',
    up: 'L192 36C200 14 223 22 221 43L210 141',
    upHit: 'M176 130L190 34C199 11 224 20 223 42L210 144Z',
    down: 'C179 110 181 82 200 93C217 103 211 133 205 147C198 164 180 160 176 148C173 137 179 123 179 114',
    downHit: 'M182 100Q196 84 208 97Q220 109 205 149Q197 166 180 156Q171 149 182 100Z'
  },
  {
    name: 'kelingking',
    up: 'L229 68C240 49 262 58 257 77L239 148',
    upHit: 'M208 141L228 66C243 45 263 57 260 75L239 149Z',
    down: 'C209 117 215 95 229 105C246 116 239 143 231 154C221 169 204 163 201 151C198 141 207 131 209 120',
    downHit: 'M210 113Q222 96 235 108Q247 124 232 153Q222 171 205 162Q194 151 210 113Z'
  }
];

function digitMask(value) {
  const ones = value % 5;
  return (((1 << ones) - 1) << 1) | Number(value >= 5);
}

function handSvg(mask, side, { interactive = true, mirror = side === 'kiri' } = {}) {
  const up = index => Boolean(mask & (1 << index));
  const fingerJoins = ['Q124 109 144 125', 'Q160 108 177 129', 'Q196 114 210 141', 'Q225 123 239 148'];
  const openThumb = 'C92 208 90 177 67 157C48 140 24 124 35 109C51 86 86 108 111 133';
  const closedThumb = 'C94 206 83 190 84 171C84 155 93 143 111 133';
  const outline = `M112 246L110 221${up(0) ? openThumb : closedThumb}${digits.slice(1).map((digit, index) => up(index + 1) ? digit.up : fingerJoins[index]).join('')}C235 186 222 210 207 220L210 247Q158 267 112 246Z`;

  const folded = digits.slice(1).map((digit, index) => {
    const start = ['M111 115', 'M146 111', 'M179 114', 'M209 120'][index];
    return up(index + 1) ? '' : `<path d="${start}${digit.down}Z"/>`;
  }).join('');

  // Put the folded thumb on top of the other folded fingers.
  const hitOrder = [1, 2, 3, 4, 0];
  const targets = interactive ? hitOrder.map(index => {
    const digit = digits[index];
    return `<path class="finger-hit" data-finger="${index}" role="button" tabindex="0" aria-pressed="${up(index)}"
      aria-label="${digit.name} ${side}" d="${up(index) ? digit.upHit : digit.downHit}"/>`;
  }).join('') : '';

  return `<svg class="hand-svg" viewBox="15 0 260 285" ${interactive ? `role="group" aria-label="Tangan ${side}"` : 'aria-hidden="true"'}>
    <g transform="${mirror ? 'translate(290 0) scale(-1 1)' : ''}">
      <g fill="url(#skin)" stroke="#3b1b0c" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="${outline}"/>
        ${folded}
        ${up(0) ? '' : `<path d="${digits[0].down}"/>`}
      </g>
      <path d="M${up(0) ? '124 147' : '145 177'}q31 8 34 38m-63 3 16 5m75-4-14 5" fill="none" stroke="#df7d43" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M108 235Q157 255 213 235Q218 237 220 245L224 262Q158 281 101 262L105 243Q105 238 108 235Z"
        fill="url(#cuff)" stroke="#07522e" stroke-width="5" stroke-linejoin="round"/>
      ${targets}
    </g>
  </svg>`;
}

function heroArt() {
  return `<svg viewBox="0 0 365 322" xmlns="http://www.w3.org/2000/svg">
    <path fill="#2e9f4b" d="M0 313v-35c8-9 19-6 24 4 11-12 27-4 30 8 13-2 21 3 23 14Zm365 0v-37c-9-9-21-7-27 4-11-13-29-7-35 8-9-3-19 5-20 16Z"/>
    <g color="#ffb300"><use href="#rays" x="4" y="33" width="64" height="81"/><use href="#rays" x="-360" y="30" width="64" height="81" transform="scale(-1 1)"/></g>
    <g stroke="#361c0d" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M85 261c23-26 52-43 81-48h34c34 6 65 22 91 48l-28 27-23-18 7 45H118l8-45-24 16Z" fill="url(#cuff)"/>
      <path d="M119 310l14-62c3-11 10-19 22-24 11 23 41 25 57 0 12 6 18 13 21 24l14 62" fill="#fff8e6"/>
      <path d="M165 198h34l7 22c-12 22-40 21-49 0Z" fill="url(#skin)"/>
      <path d="M110 155C77 131 80 85 105 65 94 55 101 38 114 56c27-32 80-43 116-25 1-14 17-15 17-3l-2 9c23 9 35 28 30 49 11 9 11 24 3 26 9 21 0 39-19 46Z" fill="#5a341c"/>
      <path d="M109 132c-11-9-26-2-26 16s16 27 28 26c12 29 41 50 73 50 38 0 66-23 76-52 16 0 26-11 25-26-1-12-14-20-23-13-2-25-10-42-29-55-13 17-34 23-59 24 7-6 10-11 12-16-19 16-41 19-65 23l-12 23Z" fill="url(#skin)"/>
      <path d="M100 143q-7 3 1 13m168-10q7-7 9 0" fill="none" stroke="#dc7a48" stroke-width="3"/>
      <path d="M119 64c25-25 69-42 108-27M106 106q7-22 17-29" fill="none" stroke="#8f5b35" stroke-width="4"/>
      <path d="M124 122q11-12 24-4m66-3q13-8 24 5" fill="none"/>
      <ellipse cx="138" cy="142" rx="13" ry="16" fill="#fffdf1" stroke="none"/>
      <ellipse cx="226" cy="140" rx="13" ry="16" fill="#fffdf1" stroke="none"/>
      <ellipse cx="140" cy="144" rx="8.5" ry="12" fill="#321d0c" stroke="none"/>
      <ellipse cx="226" cy="142" rx="8.5" ry="12" fill="#321d0c" stroke="none"/>
      <circle cx="143" cy="139" r="3" fill="white" stroke="none"/><circle cx="229" cy="137" r="3" fill="white" stroke="none"/>
      <ellipse cx="122" cy="168" rx="13" ry="9" fill="#ee9a74" stroke="none"/>
      <ellipse cx="244" cy="166" rx="13" ry="9" fill="#ee9a74" stroke="none"/>
      <path d="M176 152q6-10 13 0" fill="none" stroke="#d37842" stroke-width="3"/>
      <path d="M162 169q22 6 42-1c-2 32-36 34-42 1Z" fill="#842b15" stroke-width="3.5"/>
      <path d="M168 181q15-9 29 0c-5 13-22 14-29 0Z" fill="#f57642" stroke="none"/>
    </g>
    <g transform="translate(-4 149) rotate(-23 74 83) scale(.47)">${handSvg(31, 'kanan', { interactive: false, mirror: true })}</g>
    <g transform="translate(225 153) rotate(23 60 80) scale(.47)">${handSvg(31, 'kiri', { interactive: false, mirror: false })}</g>
  </svg>`;
}

function countText(mask, side) {
  const value = (mask & 1 ? 5 : 0) + [1, 2, 3, 4].filter(index => mask & (1 << index)).length;
  return `Hitungan ${side}: ${side === 'kiri' ? value * 10 : value}`;
}

function mountHand(container, { mask, side, mirror, onChange }) {
  let current = mask;
  const draw = () => { container.innerHTML = handSvg(current, side, { mirror }); };
  const toggle = target => {
    const index = Number(target.dataset.finger);
    const wasFocused = target === document.activeElement;
    current ^= 1 << index;
    draw();
    const changed = container.querySelector(`[data-finger="${index}"]`);
    changed?.classList.add('finger-changed');
    window.setTimeout(() => changed?.classList.remove('finger-changed'), 520);
    if (wasFocused) {
      container.querySelector(`[data-finger="${index}"]`).focus({ preventScroll: true });
    }
    onChange(current);
  };
  container.onclick = event => {
    const finger = event.target.closest('.finger-hit');
    if (finger) toggle(finger);
  };
  container.onkeydown = event => {
    const finger = event.target.closest('.finger-hit');
    if (finger && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      toggle(finger);
    }
  };
  draw();
  onChange(current);
}

// B4: tantangan Bentuk berputar dari kumpulan set — set pertama tetap [5, 7, 12]
// supaya perilaku lama (profil baru) tidak berubah.
const BENTUK_SETS = [[5, 7, 12], [6, 8, 10], [9, 11, 15], [5, 12, 20], [7, 10, 11]];
function bentukChallengeFor(target) {
  const leftTarget = Math.floor(target / 10) * 10;
  const rightTarget = target % 10;
  const concept = target === 5 ? 'nilai ibu jari' : target < 10 ? 'gabungan jari satu tangan' : 'gabungan dua tangan';
  const explanation = target === 5
    ? 'Ibu jari bernilai 5!'
    : target < 10
      ? `Ibu jari bernilai 5, ${['', 'satu', 'dua', 'tiga', 'empat'][target - 5]} jari lainnya bernilai ${target - 5}. Jadi ${target}!`
      : `Tangan kiri ${leftTarget}, tangan kanan ${rightTarget}. Jadi ${target}!`;
  return { target, title: `Bentuk ${target}`, prompt: `Coba tunjukkan angka ${target}.`, concept, explanation };
}

function valueForMask(mask, side) {
  return ((mask & 1 ? 5 : 0) + [1, 2, 3, 4].filter(index => mask & (1 << index)).length) * (side === 'kiri' ? 10 : 1);
}

function fingerHint(mask, side, targetValue) {
  const value = valueForMask(mask, side);
  const unit = side === 'kiri' ? 10 : 1;
  const thumbAmount = side === 'kiri' ? 50 : 5;
  if (value === targetValue) return 'Sudah tepat. Tekan Periksa.';
  const names = ['ibu jari', 'telunjuk', 'jari tengah', 'jari manis', 'kelingking'];
  // Canonical jarimatika shape for the target: thumb = 5 (kanan) / 50 (kiri),
  // other fingers = 1 (kanan) / 10 (kiri) each. Compare the child's hand
  // against it instead of only counting up — a wrong finger that is already
  // open must be closed first, never walked around (e.g. target 5 with the
  // telunjuk open: close it, open the thumb — 2 moves, not 9).
  const targetMask = side === 'kiri' ? digitMask(targetValue / 10) : digitMask(targetValue);
  if (value === 0) {
    const firstTarget = [0, 1, 2, 3, 4].find(index => targetMask & (1 << index));
    return `Mulai dari ${names[firstTarget]} ${side}, nilainya ${firstTarget === 0 ? thumbAmount : unit}.`;
  }
  const wrongOpen = [0, 1, 2, 3, 4].filter(index => (mask & (1 << index)) && !(targetMask & (1 << index)));
  const missing = [0, 1, 2, 3, 4].filter(index => (targetMask & (1 << index)) && !(mask & (1 << index)));
  if (wrongOpen.length > 0) {
    const close = wrongOpen[0];
    const open = missing[0];
    return open !== undefined
      ? `Sudah ${value}. Tutup ${names[close]} ${side} dulu, lalu buka ${names[open]} ${side}.`
      : `Sudah ${value}. Tutup ${names[close]} ${side} untuk mengurangi ${close === 0 ? thumbAmount : unit}.`;
  }
  if (missing.length > 0) {
    const open = missing[0];
    return `Sudah ${value}. Buka ${names[open]} ${side} untuk menambah ${open === 0 ? thumbAmount : unit}.`;
  }
  return 'Sudah tepat. Tekan Periksa.';
}

function bentukHint(challenge) {
  const { left, right } = state.bentuk.masks;
  if (challenge.target < 10) return fingerHint(right, 'kanan', challenge.target);
  const leftTarget = Math.floor(challenge.target / 10) * 10;
  const rightTarget = challenge.target % 10;
  const leftValue = valueForMask(left, 'kiri');
  const rightValue = valueForMask(right, 'kanan');
  if (leftValue !== leftTarget) return fingerHint(left, 'kiri', leftTarget);
  if (rightValue !== rightTarget) return fingerHint(right, 'kanan', rightTarget);
  return 'Sudah tepat. Tekan Periksa.';
}

function renderBentuk() {
  const index = state.bentuk.index;
  const challenges = state.bentuk.challenges;
  if (index >= challenges.length) return renderBentukSummary();
  const challenge = challenges[index];
  const twoHands = challenge.target >= 10;
  const content = $('#bentuk-content');
  content.innerHTML = `<div class="bentuk-progress" aria-label="Tantangan ${index + 1} dari 3">${challenges.map((_, i) => `<span class="${i === index ? 'current' : i < index ? 'done' : ''}"></span>`).join('')}</div>
    <h1 id="bentuk-title">${challenge.title}</h1><p class="bentuk-prompt">${challenge.prompt}</p>
    <div class="bentuk-hands ${twoHands ? 'two-hands' : ''}">
      ${twoHands ? `<div class="bentuk-hand-column"><div id="bentuk-left-hand"></div><p id="bentuk-left-count" class="hand-count" aria-live="polite"></p></div>` : ''}
      <div class="bentuk-hand-column"><div id="bentuk-right-hand"></div><p id="bentuk-right-count" class="hand-count" aria-live="polite"></p></div>
    </div>
    <p id="bentuk-hint" class="bentuk-hint" role="status">${bentukHint(challenge)}</p>
    <div class="mascot-row"><span class="mascot-face" data-mood="happy" aria-hidden="true">${miniMascot('happy')}</span><p class="mascot-reaction" role="status" aria-live="polite"></p></div><p id="bentuk-feedback" class="feedback" role="status"></p>
    <button class="primary" id="check-bentuk">Periksa</button>
    <button class="secondary" id="bentuk-home">Ke beranda</button>`;
  const update = () => {
    $('#bentuk-right-count').textContent = countText(state.bentuk.masks.right, 'kanan');
    if (twoHands) $('#bentuk-left-count').textContent = countText(state.bentuk.masks.left, 'kiri');
    $('#bentuk-hint').textContent = bentukHint(challenge);
  };
  mountHand($('#bentuk-right-hand'), { mask: state.bentuk.masks.right, side: 'kanan', mirror: true, onChange: mask => { state.bentuk.masks.right = mask; update(); } });
  if (twoHands) mountHand($('#bentuk-left-hand'), { mask: state.bentuk.masks.left, side: 'kiri', mirror: false, onChange: mask => { state.bentuk.masks.left = mask; update(); } });
  update();
  $('#check-bentuk').addEventListener('click', checkBentuk);
  $('#bentuk-home').addEventListener('click', () => go('home'));
}

function checkBentuk() {
  const challenge = state.bentuk.challenges[state.bentuk.index];
  const right = valueForMask(state.bentuk.masks.right, 'kanan');
  const left = valueForMask(state.bentuk.masks.left, 'kiri');
  const leftTarget = Math.floor(challenge.target / 10) * 10;
  const rightTarget = challenge.target % 10;
  const correct = challenge.target >= 10 ? left === leftTarget && right === rightTarget : right === challenge.target;
  const feedback = $('#bentuk-feedback');
  if (!correct) {
    playWrong();
    speak(randomItem(['Coba lagi yuk', 'Sedikit lagi, kamu pasti bisa!']));
    state.bentuk.firstTry[state.bentuk.index] = false;
    state.bentuk.wrongMasks[state.bentuk.index] = { left, right };
    feedback.className = 'feedback try';
    feedback.textContent = `Belum tepat. ${bentukHint(challenge)}`;
    setMascotReaction(feedback.parentElement, randomItem(encouragementMessages), 'try');
    return;
  }
  playCorrect();
  speak(randomItem(['Hebat!', 'Pintar sekali!', 'Kamu bisa!', 'Luar biasa!']));
  feedback.className = 'feedback good';
  feedback.textContent = challenge.explanation;
  setMascotReaction(feedback.parentElement, randomItem(praiseMessages), 'good');
  if (state.bentuk.retry) state.bentuk.retryDone[state.bentuk.index] = true;
  const queue = state.bentuk.retry || [0, 1, 2];
  $('#check-bentuk').textContent = state.bentuk.queueIndex === queue.length - 1 ? 'Lihat ringkasan' : 'Lanjut';
  $('#check-bentuk').onclick = () => {
    state.bentuk.queueIndex += 1;
    if (state.bentuk.queueIndex >= queue.length) return renderBentukSummary();
    state.bentuk.index = queue[state.bentuk.queueIndex];
    state.bentuk.masks = { left: 0, right: 0 };
    renderBentuk();
  };
}

function renderBentukSummary() {
  const challenges = state.bentuk.challenges;
  const wrong = state.bentuk.firstTry.map((value, index) => value === false ? index : -1).filter(index => index >= 0);
  const retryable = wrong.filter(index => !state.bentuk.retryDone[index]);
  const concepts = wrong.map(index => `<li>${challenges[index].concept}${challenges[index].target === 7 && state.bentuk.wrongMasks[index]?.right === digitMask(6) ? ' (bedakan 4 dan 5)' : ''}</li>`).join('');
  $('#bentuk-content').innerHTML = `<h1 id="bentuk-title">Latihan selesai!</h1><div class="result-card"><h2>${challenges.length - wrong.length} benar pada percobaan pertama</h2><p>${wrong.length ? `Yang perlu diulang: ${wrong.map(index => challenges[index].title).join(', ')}.` : 'Semua tantangan benar sejak percobaan pertama.'}</p><h3>Ringkasan orang tua</h3>${wrong.length ? `<p>Bantu anak melatih konsep berikut.</p><ul class="concept-list">${concepts}</ul>` : '<p>Nilai ibu jari, gabungan satu tangan, dan gabungan dua tangan sudah dipakai dengan tepat.</p>'}</div>${retryable.length ? '<button class="primary" id="retry-bentuk">Coba lagi soal tadi</button>' : ''}<button class="secondary" id="bentuk-home">Ke beranda</button>`;
  launchConfetti();
  recordModeSession('bentuk', { stars: challenges.length - wrong.length, correct: challenges.length - wrong.length, total: challenges.length });
  $('#retry-bentuk')?.addEventListener('click', () => { state.bentuk.retry = retryable; state.bentuk.queueIndex = 0; state.bentuk.index = retryable[0]; state.bentuk.masks = { left: 0, right: 0 }; renderBentuk(); });
  $('#bentuk-home').addEventListener('click', () => go('home'));
  checkBadges();
}

function startBentuk() {
  recordPlayDate();
  const rotation = readProfileJson('jarimatika-bentuk-rotation', 0);
  const targets = BENTUK_SETS[rotation % BENTUK_SETS.length];
  writeProfileJson('jarimatika-bentuk-rotation', rotation + 1);
  state.bentuk = { index: 0, queueIndex: 0, masks: { left: 0, right: 0 }, firstTry: [true, true, true], wrongMasks: [], retryDone: [false, false, false], retry: null, challenges: targets.map(bentukChallengeFor) };
  renderBentuk();
}

function clearRaceTimer() {
  if (state.raceInterval) {
    clearInterval(state.raceInterval);
    state.raceInterval = 0;
  }
}

function raceQuestion() {
  const question = questionFor(state.level);
  state.race.question = question;
  const content = $('#race-content');
  content.innerHTML = `<div class="race-stats"><div class="race-time" id="race-time" aria-live="polite">${state.race.time}</div><div class="race-score"><span>Skor</span><strong>${state.race.score}</strong></div><div class="race-score"><span>Kombo</span><strong>x${state.race.combo}</strong></div></div>
    <article class="race-question"><h2>${question.factor} ${question.op || '×'} ${question.multiplier} = ?</h2><div class="answer-grid" role="group" aria-label="Pilihan jawaban">${answersFor(question.answer).map(value => `<button class="answer-button" data-race-answer="${value}">${value}</button>`).join('')}</div><div class="mascot-row"><span class="mascot-face" data-mood="happy" aria-hidden="true">${miniMascot('happy')}</span><p class="mascot-reaction" role="status" aria-live="polite"></p></div><p class="feedback" id="race-feedback" role="status"></p></article>`;
  all('[data-race-answer]', content).forEach(button => button.addEventListener('click', () => answerRace(Number(button.dataset.raceAnswer))));
}

function updateRaceStats() {
  const time = $('#race-time');
  if (time) time.textContent = state.race.time;
  const score = $('.race-score strong');
  if (score) score.textContent = state.race.score;
  const combo = all('.race-score strong')[1];
  if (combo) combo.textContent = `x${state.race.combo}`;
}

function answerRace(value) {
  if (!state.race || state.race.time <= 0) return;
  const buttons = all('[data-race-answer]');
  const feedback = $('#race-feedback');
  if (value !== state.race.question.answer) {
    state.race.combo = 0;
    const missed = questionText(state.race.question);
    if (!state.race.wrongList.includes(missed)) state.race.wrongList.push(missed);
    playWrong();
    speak(randomItem(['Coba lagi yuk', 'Belum tepat, teruskan!']));
    feedback.className = 'feedback try';
    feedback.textContent = 'Belum tepat. Kombo kembali ke 0.';
    setMascotReaction(feedback.parentElement, randomItem(encouragementMessages), 'try');
    updateRaceStats();
    return;
  }
  buttons.forEach(button => { button.disabled = true; });
  state.race.correct += 1;
  state.race.combo += 1;
  state.race.bestCombo = Math.max(state.race.bestCombo, state.race.combo);
  state.race.score += 1;
  let message = 'Hebat!';
  if (state.race.combo % 3 === 0) {
    state.race.stars += 1;
    state.race.score += 2;
    message = `Kombo x${state.race.combo}! Bintang bonus ⭐`;
  } else if (state.race.combo > 1) {
    message = `Kombo x${state.race.combo}!`;
  }
  playCorrect();
  speak(randomItem(['Hebat!', 'Pintar sekali!', 'Kamu bisa!']));
  feedback.className = 'feedback good';
  feedback.textContent = message;
  setMascotReaction(feedback.parentElement, randomItem(praiseMessages), 'good');
  updateRaceStats();
  window.setTimeout(() => { if (state.screen === 'race' && state.race.time > 0) raceQuestion(); }, 260);
}

function endRace() {
  clearRaceTimer();
  if (!state.race) return;
  state.race.time = 0;
  recordStars(state.race.stars);
  recordModeSession('race', { stars: state.race.stars, correct: state.race.correct, total: 0 });
  checkBadges();
  playFanfare();
  launchConfetti();
  $('#race-content').innerHTML = `<div class="result-card"><h2>Waktu habis!</h2><p>Skor ${state.race.score}</p><p>${state.race.correct} soal benar</p><p>Kombo terbaik x${state.race.bestCombo}</p><p>${state.race.stars} bintang ⭐</p>${state.race.wrongList.length ? `<p>Yang perlu diulang:</p><ul class="wrong-list">${state.race.wrongList.map(item => `<li>${item}</li>`).join('')}</ul>` : ''}<div class="tutorial-actions"><button class="primary" data-restart-race>Main lagi</button><button class="secondary" data-screen="home">Ke beranda</button></div></div>`;
}

// A5: layar "Siap?" — hitung mundur 60 detik baru jalan setelah anak menekan "Mulai".
function startRace() {
  clearRaceTimer();
  recordPlayDate();
  state.race = { time: 60, score: 0, correct: 0, combo: 0, bestCombo: 0, stars: 0, question: null, wrongList: [] };
  $('#race-content').innerHTML = `<div class="result-card"><h2>Siap lomba? 🏁</h2><p>Kamu punya <strong>60 detik</strong>. Jawab soal sebanyak-banyaknya!</p><div class="tutorial-actions"><button class="primary" data-begin-race>Mulai ▶</button><button class="secondary" data-screen="home">Ke beranda</button></div></div>`;
}

function beginRace() {
  clearRaceTimer();
  if (!state.race) return;
  state.race.time = 60;
  state.race.score = 0;
  state.race.correct = 0;
  state.race.combo = 0;
  state.race.bestCombo = 0;
  state.race.stars = 0;
  state.race.wrongList = [];
  raceQuestion();
  state.raceInterval = window.setInterval(() => {
    if (!state.race || state.race.time <= 0) return endRace();
    state.race.time -= 1;
    if (state.race.time <= 10 && state.race.time > 0) playTimerTick();
    updateRaceStats();
    if (state.race.time <= 0) endRace();
  }, 1000);
}

function startTebak() {
  recordPlayDate();
  state.tebak = { round: 1, stars: 0, answer: 0, wrongList: [] };
  renderTebak();
}

function renderTebak() {
  const game = state.tebak;
  if (game.round > 10) return renderTebakResult();
  const answer = game.round <= 5 ? Math.floor(Math.random() * 10) + 1 : Math.floor(Math.random() * 10) + 11;
  game.answer = answer;
  const leftValue = answer > 10 ? 10 : 0;
  const rightValue = answer > 10 ? answer - 10 : answer;
  const choices = [answer];
  while (choices.length < 4) {
    const candidate = game.round <= 5 ? Math.floor(Math.random() * 10) + 1 : Math.floor(Math.random() * 10) + 11;
    if (!choices.includes(candidate)) choices.push(candidate);
  }
  choices.sort(() => Math.random() - .5);
  $('#tebak-content').innerHTML = `<p class="stage-label">Ronde ${game.round} dari 10</p><p class="tebak-prompt">Angka berapa yang ditunjukkan?</p><div class="tebak-hands ${answer > 10 ? 'two-hands' : ''}">${answer > 10 ? `<div><div id="tebak-left-hand"></div><p class="hand-count">Puluhan</p></div>` : ''}<div><div id="tebak-right-hand"></div><p class="hand-count">Satuan</p></div></div><div class="answer-grid tebak-options" role="group" aria-label="Pilihan angka">${choices.map(value => `<button class="answer-button" data-tebak-answer="${value}">${value}</button>`).join('')}</div><div class="mascot-row"><span class="mascot-face" data-mood="happy" aria-hidden="true">${miniMascot('happy')}</span><p class="mascot-reaction" role="status" aria-live="polite"></p></div><p class="feedback" id="tebak-feedback" role="status"></p>`;
  if (answer > 10) mountHand($('#tebak-left-hand'), { mask: digitMask(leftValue), side: 'kiri', mirror: false, interactive: false, onChange: () => {} });
  mountHand($('#tebak-right-hand'), { mask: digitMask(rightValue), side: 'kanan', mirror: true, interactive: false, onChange: () => {} });
  all('[data-tebak-answer]').forEach(button => button.addEventListener('click', () => answerTebak(Number(button.dataset.tebakAnswer))));
}

function answerTebak(value) {
  const feedback = $('#tebak-feedback');
  const buttons = all('[data-tebak-answer]');
  if (value !== state.tebak.answer) {
    const missed = `Jari menunjukkan ${state.tebak.answer}`;
    if (!state.tebak.wrongList.includes(missed)) state.tebak.wrongList.push(missed);
    playWrong();
    speak('Coba lagi yuk');
    feedback.className = 'feedback try';
    feedback.textContent = 'Belum tepat. Lihat jari-jari lagi.';
    setMascotReaction(feedback.parentElement, randomItem(encouragementMessages), 'try');
    return;
  }
  buttons.forEach(button => { button.disabled = true; });
  state.tebak.stars += 1;
  playCorrect();
  speak(randomItem(['Hebat!', 'Pintar sekali!', 'Kamu bisa!']));
  feedback.className = 'feedback good';
  feedback.textContent = 'Benar! ⭐';
  setMascotReaction(feedback.parentElement, randomItem(praiseMessages), 'good');
  window.setTimeout(() => { if (state.screen === 'tebak') { state.tebak.round += 1; renderTebak(); } }, 420);
}

function renderTebakResult() {
  playFanfare();
  launchConfetti();
  recordStars(state.tebak.stars);
  recordModeSession('tebak', { stars: state.tebak.stars, correct: state.tebak.stars, total: 10 });
  checkBadges();
  $('#tebak-content').innerHTML = `<div class="result-card"><h2>Permainan selesai!</h2><p>Kamu benar ${state.tebak.stars} dari 10 ronde.</p><p class="tebak-stars">${'⭐'.repeat(state.tebak.stars)}${'☆'.repeat(10 - state.tebak.stars)}</p>${state.tebak.wrongList.length ? `<p>Yang perlu diulang:</p><ul class="wrong-list">${state.tebak.wrongList.map(item => `<li>${item}</li>`).join('')}</ul>` : ''}<div class="tutorial-actions"><button class="primary" data-restart-tebak>Main lagi</button><button class="secondary" data-screen="home">Ke beranda</button></div></div>`;
}

// B2: level Berhitung per profil — 0 = sampai 10, 1 = sampai 20 (bawaan), 2 = sampai 50.
const BERHITUNG_LEVELS = [10, 20, 50];
function getBerhitungLevel() {
  const stored = parseInt(localStorage.getItem(getProfileKey('jarimatika-berhitung-level')), 10);
  return [0, 1, 2].includes(stored) ? stored : 1;
}
function renderBerhitungLevels() {
  const current = getBerhitungLevel();
  all('#berhitung-levels .level-chip').forEach(chip => chip.classList.toggle('active', Number(chip.dataset.berhitungLevel) === current));
}
function setBerhitungLevel(index) {
  localStorage.setItem(getProfileKey('jarimatika-berhitung-level'), String(index));
  state.berhitung = { round: 1, stars: 0, question: null, wrongList: [] };
  renderBerhitungLevels();
  renderBerhitung();
}

function calculationQuestion(max = 20) {
  const operation = Math.random() < 0.5 ? '+' : '-';
  if (operation === '+') {
    const first = Math.floor(Math.random() * Math.min(10, max - 1)) + 1;
    const second = Math.floor(Math.random() * (max - first)) + 1;
    return { first, second, operation, answer: first + second };
  }
  const first = Math.floor(Math.random() * (max - 1)) + 2;
  const second = Math.floor(Math.random() * (first - 1)) + 1;
  return { first, second, operation, answer: first - second };
}

function calculationAnswers(answer, max = 20) {
  const options = [answer];
  const offsets = [-3, -2, -1, 1, 2, 3].sort(() => Math.random() - 0.5);
  offsets.forEach(offset => {
    const value = answer + offset;
    if (value >= 1 && value <= max && !options.includes(value) && options.length < 4) options.push(value);
  });
  for (let value = 1; options.length < 4; value += 1) {
    if (!options.includes(value)) options.push(value);
  }
  return options.sort(() => Math.random() - 0.5);
}

function renderCalculationHands(value, key) {
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  const two = value >= 10;
  return `<div class="calculation-hands ${two ? 'two-hands' : ''}">${two ? `<div><div id="${key}-left"></div><p class="hand-count">${tens * 10}</p></div>` : ''}<div><div id="${key}-right"></div><p class="hand-count">${two ? ones : value}</p></div></div>`;
}

function mountCalculationHands(value, key) {
  if (value >= 10) mountHand($(`#${key}-left`), { mask: digitMask(Math.floor(value / 10)), side: 'kiri', mirror: false, interactive: false, onChange: () => {} });
  mountHand($(`#${key}-right`), { mask: digitMask(value >= 10 ? value % 10 : value), side: 'kanan', mirror: true, interactive: false, onChange: () => {} });
}

function startBerhitung() {
  recordPlayDate();
  state.berhitung = { round: 1, stars: 0, question: null, wrongList: [] };
  renderBerhitungLevels();
  renderBerhitung();
}

function renderBerhitung() {
  const game = state.berhitung;
  if (game.round > 10) return renderBerhitungResult();
  const max = BERHITUNG_LEVELS[getBerhitungLevel()];
  const question = calculationQuestion(max);
  game.question = question;
  const { first, second, operation, answer } = question;
  $('#berhitung-content').innerHTML = `<p class="stage-label">Soal ${game.round} dari 10</p><div class="calculation-formula"><span>${first}</span><strong>${operation}</strong><span>${second}</span><strong>= ?</strong></div><div class="calculation-visuals"><div><p class="visual-label">${first}</p>${renderCalculationHands(first, 'calculation-first')}</div><div class="calculation-sign" aria-hidden="true">${operation}</div><div><p class="visual-label">${second}</p>${renderCalculationHands(second, 'calculation-second')}</div></div><div class="answer-grid calculation-options" role="group" aria-label="Pilihan jawaban">${calculationAnswers(answer, max).map(value => `<button class="answer-button" data-calculation-answer="${value}">${value}</button>`).join('')}</div><div class="mascot-row"><span class="mascot-face" data-mood="happy" aria-hidden="true">${miniMascot('happy')}</span><p class="mascot-reaction" role="status" aria-live="polite"></p></div><p class="feedback" id="berhitung-feedback" role="status"></p>`;
  mountCalculationHands(first, 'calculation-first');
  mountCalculationHands(second, 'calculation-second');
  all('[data-calculation-answer]').forEach(button => button.addEventListener('click', () => answerBerhitung(Number(button.dataset.calculationAnswer))));
  speak(`Soal ${first} ${operation === '+' ? 'tambah' : 'kurang'} ${second}. Berapa hasilnya?`);
}

function answerBerhitung(value) {
  const game = state.berhitung;
  if (!game?.question) return;
  const feedback = $('#berhitung-feedback');
  if (value !== game.question.answer) {
    const missed = `${game.question.first} ${game.question.operation} ${game.question.second} = ${game.question.answer}`;
    if (!game.wrongList.includes(missed)) game.wrongList.push(missed);
    playWrong();
    speak('Coba lagi yuk');
    feedback.className = 'feedback try';
    feedback.textContent = 'Belum tepat. Lihat jari-jari lagi.';
    setMascotReaction(feedback.parentElement, randomItem(encouragementMessages), 'try');
    return;
  }
  all('[data-calculation-answer]').forEach(button => { button.disabled = true; });
  game.stars += 1;
  playCorrect();
  speak(randomItem(['Hebat!', 'Pintar sekali!', 'Kamu bisa!']));
  feedback.className = 'feedback good';
  feedback.textContent = `Benar! ${game.question.first} ${game.question.operation} ${game.question.second} = ${game.question.answer}. ⭐`;
  setMascotReaction(feedback.parentElement, randomItem(praiseMessages), 'good');
  window.setTimeout(() => {
    if (state.screen !== 'berhitung') return;
    game.round += 1;
    renderBerhitung();
  }, 420);
}

function renderBerhitungResult() {
  playFanfare();
  const stars = state.berhitung.stars;
  const praise = stars === 10 ? 'Luar biasa!' : stars >= 7 ? 'Hebat sekali!' : 'Terus berlatih, kamu pasti bisa!';
  $('#berhitung-content').innerHTML = `<div class="result-card"><h2>${praise}</h2><p>Kamu mendapat ${stars} dari 10 bintang.</p><p class="tebak-stars">${'⭐'.repeat(stars)}${'☆'.repeat(10 - stars)}</p>${state.berhitung.wrongList.length ? `<p>Yang perlu diulang:</p><ul class="wrong-list">${state.berhitung.wrongList.map(item => `<li>${item}</li>`).join('')}</ul>` : ''}<div class="tutorial-actions"><button class="primary" data-restart-berhitung>Main lagi</button><button class="secondary" data-screen="home">Ke beranda</button></div></div>`;
  launchConfetti();
  recordStars(stars);
  recordModeSession('berhitung', { stars, correct: stars, total: 10 });
  checkBadges();
  speak(`${praise} Kamu mendapat ${stars} bintang.`);
}

function renderKoleksi() {
  const earned = readProfileJson('jarimatika-badges', []);
  $('#badge-grid').innerHTML = badgeDefinitions.map(badge => {
    const hasBadge = earned.includes(badge.id);
    return `<article class="badge-card ${hasBadge ? 'earned' : 'locked'}"><div class="badge-icon" aria-hidden="true">${hasBadge ? '🏅' : '🔒'}</div><h2>${badge.name}</h2><p>${hasBadge ? 'Lencana sudah didapat!' : badge.requirement}</p></article>`;
  }).join('');
}

function handSlot(key, intro = false) {
  const slot = `<div id="${key}-hand"></div>`;
  return `${intro ? `<div class="intro-hand">${use('rays', 'rays')}${slot}</div>` : slot}
    <p class="hand-count" id="${key}-count" aria-live="polite"></p>`;
}

function tutorialHand(key, mask, side, mirror) {
  mountHand($(`#${key}-hand`), {
    mask, side, mirror,
    onChange: value => { $(`#${key}-count`).textContent = countText(value, side); }
  });
}

function renderHeader(title, dot, compact = false) {
  const text = $('#header-title');
  text.textContent = title;
  text.classList.toggle('compact', compact);
  $('#back').hidden = state.screen === 'home';
  const dots = $('#progress-dots');
  dots.hidden = dot === undefined;
  if (!dots.hidden) {
    dots.innerHTML = [0, 1, 2].map(index => `<span class="${dot === index ? 'current' : ''}" aria-hidden="true"></span>`).join('');
    dots.setAttribute('aria-label', `Penanda progres ${dot + 1} dari 3`);
  }
}

function poseTools(content) {
  return `<details class="pose-tools"><summary>Coba dengan jari</summary>${content}</details>`;
}

function renderTutorial(moveFocus) {
  const screen = $('#tutorial');
  const step = steps[state.tutorial];
  const { kind, title, instruction, number } = step;
  renderHeader(step.header || (state.tutorial <= 4 ? title : 'Belajar Jarimatika'), step.dot ?? 1,
    Boolean(step.header) || state.tutorial > 10);
  screen.classList.toggle('finish', kind === 'finish');
  const instructionCard = instruction ? card(instruction, ['tens', 'pair', 'finish'].includes(kind)) : '';
  let content;

  switch (kind) {
    case 'intro':
      content = `<div class="intro-hands">
        <div class="intro-column">${handSlot('right', true)}${card('Tangan kanan untuk <strong>satuan.</strong>')}</div>
        <div class="intro-column">${handSlot('left', true)}${card('Tangan kiri untuk <strong>puluhan.</strong>')}</div>
      </div>`;
      break;
    case 'digit':
      content = art('<div id="digit-hand"></div>', 'digit-art') +
        '<p id="digit-count" class="hand-count" aria-live="polite"></p>' + instructionCard;
      break;
    case 'tens':
      content = art(`<div class="tiles">${Array(4).fill(tile(10)).join('')}</div>`) +
        instructionCard + poseTools(handSlot('tens'));
      break;
    case 'left':
      content = art(tile(number, true)) + instructionCard + poseTools(handSlot('tens'));
      break;
    case 'pair':
      content = art(`<div class="formula-stack">${formula(10, '+', 2)}${formula('=', 12)}</div>`) +
        instructionCard + poseTools(`<div class="intro-hands">
          <div>${handSlot('left')}</div><div>${handSlot('right')}</div>
        </div>`);
      break;
    case 'quiz':
      content = art(formula(5, '+', 2, '=', '?'), 'quiz-art') +
        `<div class="answer-grid quiz-options" role="group" aria-label="Pilihan jawaban">
          ${[6, 7, 8].map(value => `<button class="answer-button" aria-pressed="false" data-quiz="${value}">${value}</button>`).join('')}
        </div><p class="feedback try" id="quiz-feedback" role="status"></p>`;
      break;
    case 'finish':
      content = art(use('trophy', 'trophy'), 'trophy-art') + formula(5, '+', 2, '=', 7) + instructionCard;
      break;
  }

  const actions = kind === 'finish'
    ? '<div class="tutorial-actions"><button class="primary" data-screen="practice">Lanjut ke Belajar</button><button class="secondary" data-screen="tutorial">Ulangi tutorial</button><button class="secondary" data-screen="home">Ke beranda</button></div>'
    : kind === 'quiz' ? '<button class="primary" id="check-quiz">Periksa</button>' : nextButton();
  screen.innerHTML = (kind === 'intro' ? '' : badge(title)) + content + actions;
  if (kind === 'finish') checkBadges();

  if (kind === 'intro' || kind === 'pair') {
    tutorialHand('right', digitMask(kind === 'intro' ? 9 : 2), 'kanan', true);
    tutorialHand('left', digitMask(kind === 'intro' ? 9 : 1), 'kiri', false);
  }
  if (kind === 'digit') tutorialHand('digit', digitMask(number), 'kanan', number < 4);
  if (kind === 'tens' || kind === 'left') {
    tutorialHand('tens', digitMask(kind === 'tens' ? 4 : number / 10), 'kiri', true);
  }
  if (moveFocus) ($('#tutorial-title') || $('#header-title')).focus({ preventScroll: true });
}

function stepBy(amount) {
  state.tutorial += amount;
  renderTutorial(true);
  window.scrollTo(0, 0);
}

function checkQuiz() {
  const choice = $('[data-quiz][aria-pressed="true"]');
  if (choice?.dataset.quiz === '7') {
    playCorrect();
    stepBy(1);
  } else {
    playWrong();
    $('#quiz-feedback').textContent = choice ? 'Belum tepat. Coba lagi!' : 'Pilih jawaban dulu.';
  }
}

function renderLevels() {
  $('#level-list').innerHTML = levels.map((level, index) => {
    const locked = index > state.unlocked;
    const title = `Level ${index + 1}`;
    return `<button class="level-card" data-level="${index}" ${locked ? 'disabled' : ''}>
    <strong>${title} · ${level.label}</strong>
    <small>${level.description}${locked ? ' · Terkunci' : ''}</small>
    <span class="level-icon" aria-hidden="true">${locked ? '🔒' : index === state.level ? '✓' : ''}</span>
  </button>`;
  }).join('');
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function questionFor(index) {
  const level = levels[index];
  if (level.op === '+') {
    const a = 1 + Math.floor(Math.random() * 10);
    const b = 1 + Math.floor(Math.random() * 10);
    return { op: '+', factor: a, multiplier: b, answer: a + b };
  }
  if (level.op === '−') {
    const a = 2 + Math.floor(Math.random() * 19);
    const b = 1 + Math.floor(Math.random() * a);
    return { op: '−', factor: a, multiplier: b, answer: a - b };
  }
  const factor = randomItem(level.factors);
  const multiplier = randomItem(index === 6 ? [6, 7, 8, 9, 10] : index === 2 ? [2, 3, 4, 5] : [6, 7, 8, 9]);
  return { op: '×', factor, multiplier, answer: factor * multiplier };
}

const questionText = question => `${question.factor} ${question.op || '×'} ${question.multiplier} = ${question.answer}`;
const questionSpoken = question => `Soal ${question.factor} ${question.op === '+' ? 'tambah' : question.op === '−' ? 'kurang' : 'kali'} ${question.multiplier}. Berapa hasilnya?`;

function answersFor(answer) {
  const min = answer >= 36 ? 36 : 1;
  const nearby = [-4, -3, -2, -1, 1, 2, 3, 4].map(offset => answer + offset).filter(value => value >= min && value <= 100);
  const options = [answer];
  while (options.length < 4) options.push(nearby.splice(Math.floor(Math.random() * nearby.length), 1)[0]);
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

function renderQuestion(kind, question, onCorrect) {
  const { factor, multiplier, answer, op = '×' } = question;
  const card = $(`#${kind}-question`);
  card.innerHTML = `<h2>${factor} ${op} ${multiplier} = ?</h2>${handSlot(kind)}
    <div class="answer-grid" role="group" aria-label="Pilihan jawaban">
      ${answersFor(answer).map(value => `<button class="answer-button" data-answer="${value}">${value}</button>`).join('')}
    </div><div class="mascot-row"><span class="mascot-face" data-mood="happy" aria-hidden="true">${miniMascot('happy')}</span><p class="mascot-reaction" role="status" aria-live="polite"></p></div><p class="feedback" role="status"></p>`;
  mountHand(card.querySelector(`#${kind}-hand`), {
    // Tangan menunjukkan bilangan pertama (2–5 persis).
    mask: factor <= 5 ? digitMask(factor) : (1 << (factor - 5)) - 1,
    side: 'kanan',
    onChange: mask => {
      const value = (mask & 1 ? 5 : 0) + [1, 2, 3, 4].filter(index => mask & (1 << index)).length;
      card.querySelector('.hand-count').textContent = `Tanganmu menunjukkan ${value}`;
    }
  });

  const buttons = all('[data-answer]', card);
  const feedback = card.querySelector('.feedback');
  buttons.forEach(button => button.addEventListener('click', () => {
    if (Number(button.dataset.answer) !== answer) {
      if (kind === 'game' && state.game) {
        state.game.hadMistake = true;
        state.game.wrongAnswers += 1;
        state.game.streak = 0;
        const missed = questionText(question);
        if (!state.game.wrongList.includes(missed)) state.game.wrongList.push(missed);
      }
      playWrong();
      speak(randomItem(['Coba lagi yuk', 'Sedikit lagi, kamu pasti bisa!']));
      feedback.className = 'feedback try';
      feedback.textContent = 'Belum tepat. Coba lagi sambil lihat jarimu.';
      setMascotReaction(card, randomItem(encouragementMessages), 'try');
      return;
    }
    buttons.forEach(option => { option.disabled = true; });
    playCorrect();
    speak(randomItem(['Hebat!', 'Pintar sekali!', 'Kamu bisa!', 'Luar biasa!']));
    feedback.className = 'feedback good';
    setMascotReaction(card, randomItem(praiseMessages), 'good');
    const result = onCorrect();
    if (kind === 'game' && state.game?.question === 10) playFanfare();
    feedback.textContent = `Benar, ${questionText(question)}. ${result.message}`;
    const next = document.createElement('button');
    next.className = 'primary next-question';
    next.textContent = result.last ? 'Lihat hasil' : 'Soal berikutnya';
    next.addEventListener('click', result.next);
    card.append(next);
  }));
  if (kind === 'game') speak(questionSpoken(question));
}

function selectLevel(index) {
  state.level = index;
  localStorage.setItem(getProfileKey('jarimatika-level'), String(index));
}

function showGuidedExample() {
  const level = levels[state.level];
  let body;
  if (level.op === '+') {
    body = `<p>Untuk ${3} + ${4}, buka 3 jari dulu, lalu tambah 4 jari lagi. Hitung semua jarimu.</p>${formula(3, '+', 4, '=', 7)}`;
  } else if (level.op === '−') {
    body = `<p>Untuk ${9} − ${4}, buka 9 jari, lalu lipat 4 jari. Sisa jari yang terbuka adalah jawabannya.</p>${formula(9, '−', 4, '=', 5)}`;
  } else {
    body = `<p>Untuk ${7} × ${6}, gunakan kedua tangan. Tangan kiri membantu puluhan dan tangan kanan membantu satuan.</p>${formula(7, '×', 6, '=', 42)}`;
  }
  $('#practice-question').innerHTML = `<div class="guided-example"><h2>Contoh terpandu</h2>${body}<p class="feedback good">Sekarang coba soalmu sendiri.</p><button class="primary" data-start-practice>Mulai soal</button></div>`;
  const showExample = $('#show-example');
  if (showExample) showExample.hidden = true;
}

function startPractice() {
  if (!state.practiceStarted) recordPlayDate();
  $('#practice-level').textContent = `Level ${state.level + 1}`;
  // B1: contoh terpandu hanya sekali per profil; setelah itu langsung soal.
  const seen = localStorage.getItem(getProfileKey('jarimatika-guided-seen')) === 'true';
  if (!state.practiceStarted && !seen) {
    showGuidedExample();
    return;
  }
  const showExample = $('#show-example');
  if (showExample) showExample.hidden = false;
  renderQuestion('practice', questionFor(state.level), () => {
    const completedLevels = readProfileJson('jarimatika-completed-levels', []);
    if (!completedLevels.includes(state.level)) {
      completedLevels.push(state.level);
      writeProfileJson('jarimatika-completed-levels', completedLevels);
    }
    if (state.level === state.unlocked && state.unlocked < levels.length - 1) {
      state.unlocked += 1;
      localStorage.setItem(getProfileKey('jarimatika-unlocked'), String(state.unlocked));
      selectLevel(state.unlocked);
      launchConfetti();
    }
    checkBadges();
    return { message: 'Benar! Hebat, jarimu sudah menemukan polanya ⭐', next: startPractice };
  });
}

// B6: Latihan satuan & puluhan jadi latihan sungguhan — anak membentuk angka
// dengan jari, lalu menekan Periksa. Contoh lama (5+2=7) dihapus karena tangan
// kirinya menunjukkan 10 yang tidak ada hubungannya dengan soal.
function renderBasics() {
  startBasics();
}

function startBasics() {
  recordPlayDate();
  const targets = [3, 5, 7, 9, 12].sort(() => Math.random() - 0.5);
  state.basics = { targets, round: 0, stars: 0, masks: { left: 0, right: 0 }, wrongList: [], wrongThisRound: false };
  renderBasicsRound();
}

function renderBasicsRound() {
  const b = state.basics;
  if (b.round >= b.targets.length) return renderBasicsResult();
  const target = b.targets[b.round];
  const two = target >= 10;
  b.masks = { left: 0, right: 0 };
  b.wrongThisRound = false;
  $('#basics-content').innerHTML = `<h1 id="basics-title">Latihan satuan &amp; puluhan</h1>
    <p class="stage-label">Soal ${b.round + 1} dari ${b.targets.length}</p>
    <p class="bentuk-prompt">Tunjukkan angka ${target} dengan jari.</p>
    <div class="intro-hands">${two ? `<div>${handSlot('basic-left')}</div>` : ''}<div>${handSlot('basic-right')}</div></div>
    <div class="mascot-row"><span class="mascot-face" data-mood="happy" aria-hidden="true">${miniMascot('happy')}</span><p class="mascot-reaction" role="status" aria-live="polite"></p></div>
    <p id="basics-feedback" class="feedback" role="status"></p>
    <button class="primary" id="check-basics">Periksa</button>
    <button class="secondary" data-screen="practice">Belajar</button>`;
  const update = () => {
    $('#basic-right-count').textContent = countText(b.masks.right, 'kanan');
    if (two) $('#basic-left-count').textContent = countText(b.masks.left, 'kiri');
  };
  mountHand($('#basic-right-hand'), { mask: 0, side: 'kanan', mirror: true, onChange: mask => { b.masks.right = mask; update(); } });
  if (two) mountHand($('#basic-left-hand'), { mask: 0, side: 'kiri', mirror: false, onChange: mask => { b.masks.left = mask; update(); } });
  update();
  $('#check-basics').addEventListener('click', checkBasics);
}

function checkBasics() {
  const b = state.basics;
  const target = b.targets[b.round];
  const left = valueForMask(b.masks.left, 'kiri');
  const right = valueForMask(b.masks.right, 'kanan');
  const correct = target >= 10 ? left === Math.floor(target / 10) * 10 && right === target % 10 : right === target;
  const feedback = $('#basics-feedback');
  if (!correct) {
    if (!b.wrongThisRound) { b.wrongThisRound = true; b.wrongList.push(`Angka ${target}`); }
    playWrong();
    speak(randomItem(['Coba lagi yuk', 'Sedikit lagi, kamu pasti bisa!']));
    feedback.className = 'feedback try';
    feedback.textContent = 'Belum tepat. Lihat jari-jarimu lagi.';
    setMascotReaction(feedback.parentElement, randomItem(encouragementMessages), 'try');
    return;
  }
  $('#check-basics').disabled = true;
  b.stars += 1;
  playCorrect();
  speak(randomItem(['Hebat!', 'Pintar sekali!', 'Kamu bisa!']));
  feedback.className = 'feedback good';
  feedback.textContent = `Benar! Itu angka ${target}. ⭐`;
  setMascotReaction(feedback.parentElement, randomItem(praiseMessages), 'good');
  window.setTimeout(() => { if (state.screen === 'basics') { b.round += 1; renderBasicsRound(); } }, 650);
}

function renderBasicsResult() {
  const b = state.basics;
  $('#basics-content').innerHTML = `<h1 id="basics-title">Latihan selesai!</h1><div class="result-card"><h2>${b.stars} dari ${b.targets.length} benar ⭐</h2>${b.wrongList.length ? `<p>Yang perlu diulang:</p><ul class="wrong-list">${b.wrongList.map(item => `<li>${item}</li>`).join('')}</ul>` : '<p>Semua angka berhasil dibentuk dengan jari!</p>'}<div class="tutorial-actions"><button class="primary" id="retry-basics">Main lagi</button><button class="secondary" data-screen="home">Ke beranda</button></div></div>`;
  launchConfetti();
  $('#retry-basics').addEventListener('click', startBasics);
}

const quietMode = $('#quiet-mode');
quietMode.checked = localStorage.getItem('jarimatika-quiet') === 'true';
quietMode.addEventListener('change', () => {
  localStorage.setItem('jarimatika-quiet', String(quietMode.checked));
  if (state.game) {
    if (quietMode.checked) {
      state.game.scored = false;
      state.game.stars = 0;
    }
    renderGameStats();
  }
});

function startGame() {
  clearTimeout(state.timer);
  recordPlayDate();
  state.game = { question: 1, stars: 0, scored: !quietMode.checked, firstTry: 0, completed: 0, hadMistake: false, wrongAnswers: 0, streak: 0, bestStreak: 0, wrongList: [] };
  renderGame();
}

// C2: tombol "Mulai ulang" + mode belajar polos hanya ada saat menjawab soal.
function setGameControls(visible) {
  const reset = $('#reset-game');
  const quiet = $('#quiet-mode')?.closest('.toggle-row');
  if (reset) reset.hidden = !visible;
  if (quiet) quiet.hidden = !visible;
}

function renderGameStats() {
  const { question, stars, scored } = state.game;
  $('#game-stats').innerHTML = `<span>Soal ${question} dari 10</span>${scored ? `<span>${stars} ⭐</span>` : ''}`;
}

function renderGame() {
  setGameControls(true);
  renderGameStats();
  renderQuestion('game', questionFor(state.level), () => {
    const game = state.game;
    if (game.scored) game.stars += 1;
    game.streak += 1;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    game.completed += 1;
    if (!game.hadMistake) game.firstTry += 1;
    renderGameStats();
    if (game.question === 10) {
      if (game.scored) {
        recordStars(game.stars);
      }
      localStorage.setItem(getProfileKey('jarimatika-last-session'), JSON.stringify({ completed: game.completed, firstTry: game.firstTry, needsReview: 10 - game.firstTry, scored: game.scored }));
      return { message: game.scored ? `Selesai! Kamu dapat ${game.stars} bintang ⭐` : 'Selesai! Kamu menjawab 10 soal.', last: true, next: () => renderGameResult() };
    }
    const next = () => {
      game.question += 1;
      game.hadMistake = false;
      renderGame();
    };
    return { message: game.scored ? 'Benar! ⭐' : 'Benar!', next };
  });
}

function renderGameResult() {
  const game = state.game;
  const label = game.scored ? 'Kamu menyelesaikan 10 soal!' : 'Kamu menjawab 10 soal!';
  $('#game-question').innerHTML = `<div class="result-card"><h2>${label}</h2><p>${game.firstTry} benar pada percobaan pertama.</p><p>${10 - game.firstTry} soal perlu diulang.</p>${game.wrongList.length ? `<p>Yang perlu diulang:</p><ul class="wrong-list">${game.wrongList.map(item => `<li>${item}</li>`).join('')}</ul>` : ''}<div class="tutorial-actions"><button class="primary" data-restart-game>Main lagi</button><button class="secondary" data-screen="home">Ke beranda</button></div></div>`;
  launchConfetti();
  setGameControls(false);
  $('#game-stats').innerHTML = `<span>10 soal selesai</span>${game.scored ? `<span>${game.stars} ⭐</span>` : '<span>Tanpa skor</span>'}`;
  recordModeSession('game', { stars: game.stars, correct: game.firstTry, total: 10 });
  checkBadges();
}

function renderParent() {
  const profiles = readProfiles();
  const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  const readJsonForProfile = (profileId, key, fallback) => {
    try { return JSON.parse(localStorage.getItem(getProfileStorageKey(profileId, key))) || fallback; } catch { return fallback; }
  };
  const summary = profiles.map(profile => {
    const stars = Number(localStorage.getItem(getProfileStorageKey(profile.id, 'jarimatika-stars'))) || 0;
    const session = readJsonForProfile(profile.id, 'jarimatika-last-session', {});
    const earnedIds = readJsonForProfile(profile.id, 'jarimatika-badges', []);
    const earnedNames = badgeDefinitions.filter(badge => earnedIds.includes(badge.id)).map(badge => badge.name);
    const badgeText = earnedNames.length ? earnedNames.map(escapeHtml).join(', ') : 'Belum ada';
    // B3: streak + hasil per mode + tanggal main.
    const dates = readJsonForProfile(profile.id, 'jarimatika-play-dates', []);
    const streak = computeStreak(dates);
    const modeStats = readJsonForProfile(profile.id, 'jarimatika-mode-stats', {});
    const modeRows = Object.keys(MODE_LABELS).filter(mode => modeStats[mode]?.sessions > 0).map(mode => {
      const s = modeStats[mode];
      return `<p><strong>${MODE_LABELS[mode]}</strong><span>${s.sessions} sesi · ${s.stars} ⭐ · ${s.correct} benar${s.total ? ` dari ${s.total}` : ''}</span></p>`;
    }).join('');
    const lastDate = dates.length ? [...dates].sort().pop() : null;
    const formatDate = value => {
      const [y, m, d] = value.split('-').map(Number);
      return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    };
    return `<article class="parent-profile-card" data-profile-card="${escapeHtml(profile.id)}">
      <h2>${escapeHtml(profile.name)}</h2>
      <div class="parent-profile-stats">
        <p><strong>${stars} ⭐</strong><span>Rekor bintang</span></p>
        <p><strong>${Number(session.completed) || 0}</strong><span>Soal selesai</span></p>
        <p><strong>${Number(session.firstTry) || 0}</strong><span>Benar percobaan pertama</span></p>
        <p><strong>${Number(session.needsReview) || 0}</strong><span>Materi perlu diulang</span></p>
      </div>
      ${streak > 0 ? `<p class="parent-streak">🔥 ${streak} hari berturut-turut</p>` : ''}
      ${modeRows ? `<div class="parent-modes">${modeRows}</div>` : '<p class="parent-dates">Belum ada sesi permainan.</p>'}
      ${lastDate ? `<p class="parent-dates">Terakhir main: ${formatDate(lastDate)} · ${dates.length} hari tercatat</p>` : ''}
      <p class="parent-badges"><strong>Lencana (${earnedNames.length})</strong><span>${badgeText}</span></p>
    </article>`;
  }).join('');
  $('#parent-summary').innerHTML = summary;
  $('#profile-names').innerHTML = profiles.map(profile => `<div class="profile-name-row">
    <label for="profile-name-${escapeHtml(profile.id)}">Nama ${escapeHtml(profile.name)}</label>
    <div class="profile-name-controls"><input id="profile-name-${escapeHtml(profile.id)}" type="text" maxlength="24" value="${escapeHtml(profile.name)}" data-profile-name="${escapeHtml(profile.id)}"><button class="secondary save-profile-name" type="button" data-save-profile="${escapeHtml(profile.id)}">Simpan</button></div>
    <button class="reset-profile" type="button" data-reset-profile="${escapeHtml(profile.id)}">Reset progres ${escapeHtml(profile.name)}</button>
  </div>`).join('');
}

function renderProfiles() {
  const active = getActiveProfile();
  const stars = Number(localStorage.getItem(getProfileKey('jarimatika-stars'))) || 0;
  $('#active-profile-summary').innerHTML = `<strong>${active.name}</strong><span>${stars} ⭐</span>`;
  $('#profile-buttons').innerHTML = readProfiles().map(profile => `<button class="profile-button ${profile.id === active.id ? 'active' : ''}" type="button" data-profile-id="${profile.id}" aria-pressed="${profile.id === active.id}">${profile.name}</button>`).join('');
  renderDailyBlock();
}

// B4: target harian + streak di beranda.
function renderDailyBlock() {
  const block = $('#daily-block');
  if (!block) return;
  const dates = readProfileJson('jarimatika-play-dates', []);
  const streak = computeStreak(dates);
  const doneToday = dates.includes(todayString());
  block.innerHTML = `${streak >= 2 ? `<p class="daily-streak">🔥 ${streak} hari berturut-turut!</p>` : ''}<p class="${doneToday ? 'daily-goal-done' : ''}">🎯 Target hari ini: ${doneToday ? '✅ Sudah main!' : 'main 1 sesi yuk!'}</p>`;
}

function switchProfile(id) {
  if (!readProfiles().some(profile => profile.id === id)) return;
  localStorage.setItem('jarimatika-active-profile', id);
  state.unlocked = storedLevel('jarimatika-unlocked');
  state.level = storedLevel('jarimatika-level');
  renderProfiles();
}

function renameProfile(id, name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return renderParent();
  const profiles = readProfiles().map(profile => profile.id === id ? { ...profile, name: trimmed } : profile);
  localStorage.setItem('jarimatika-profiles', JSON.stringify(profiles));
  renderProfiles();
  renderParent();
}

function resetProfileProgress(id) {
  const profile = readProfiles().find(item => item.id === id);
  if (!profile || !window.confirm(`Reset progres ${profile.name}?`)) return;
  ['stars', 'level', 'unlocked', 'badges', 'play-dates', 'completed-levels', 'last-session', 'mode-stats', 'berhitung-level', 'guided-seen', 'bentuk-rotation'].forEach(suffix => {
    try { localStorage.removeItem(getProfileStorageKey(id, suffix)); } catch {}
  });
  if (id === getActiveProfile().id) {
    state.unlocked = 0;
    state.level = 0;
    state.game = null;
  }
  renderProfiles();
  renderParent();
}

// Backup: unduh semua data jarimatika-* sebagai JSON, lalu pulihkan dari file.
function exportBackup() {
  const status = $('#backup-status');
  try {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('jarimatika-')) data[key] = localStorage.getItem(key);
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jarimatika-cadangan-${todayString()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (status) status.textContent = `Cadangan tersimpan (${Object.keys(data).length} data).`;
  } catch {
    if (status) status.textContent = 'Cadangan gagal disimpan.';
  }
}

function importBackup(file) {
  const status = $('#backup-status');
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid');
      const keys = Object.keys(data).filter(key => key.startsWith('jarimatika-'));
      if (!keys.length) throw new Error('invalid');
      keys.forEach(key => localStorage.setItem(key, String(data[key])));
      // Cadangan lama (sebelum restruktur level v2) memakai indeks lama —
      // petakan ke indeks baru. Cadangan baru sudah membawa penanda v2.
      if (!('jarimatika-levels-v2' in data)) {
        readProfiles().forEach(profile => remapStoredLevelIndex(profile.id));
        try { localStorage.setItem('jarimatika-levels-v2', 'true'); } catch {}
      }
      state.unlocked = storedLevel('jarimatika-unlocked');
      state.level = storedLevel('jarimatika-level');
      renderProfiles();
      renderParent();
      if (status) status.textContent = `Cadangan dipulihkan (${keys.length} data).`;
    } catch {
      if (status) status.textContent = 'File cadangan tidak valid.';
    }
  };
  reader.onerror = () => { if (status) status.textContent = 'File cadangan tidak bisa dibaca.'; };
  reader.readAsText(file);
}

function go(screen, moveFocus = true) {
  clearTimeout(state.timer);
  if (state.screen === 'race' && screen !== 'race') clearRaceTimer();
  if (screen === 'levels') state.returnFromLevels = state.screen;
  state.screen = screen;
  updateNavActive(screen);
  setMenuSheet(false);
  all('.screen').forEach(section => { section.hidden = section.id !== screen; });
  window.scrollTo(0, 0);
  if (screen === 'tutorial') {
    state.tutorial = 0;
    renderTutorial(moveFocus);
    return;
  }
  renderHeader({ home: '', basics: 'Latihan satuan & puluhan', levels: 'Pilih level', practice: 'Belajar', game: 'Bermain', bentuk: 'Bentuk Angka', race: 'Lomba Waktu', tebak: 'Tebak Jari', berhitung: 'Berhitung', koleksi: 'Koleksiku', parent: 'Untuk orang tua' }[screen]);
  if (screen === 'levels') renderLevels();
  if (screen === 'basics') renderBasics();
  if (screen === 'practice') { state.practiceStarted = false; startPractice(); }
  if (screen === 'game') startGame();
  if (screen === 'parent') renderParent();
  if (screen === 'bentuk') startBentuk();
  if (screen === 'race') startRace();
  if (screen === 'tebak') startTebak();
  if (screen === 'berhitung') startBerhitung();
  if (screen === 'koleksi') { checkBadges(); renderKoleksi(); }
  if (screen === 'home') renderProfiles();
  const heading = $(`#${screen} h1`);
  if (moveFocus && heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  const { screen, level, quiz } = button.dataset;
  if (button.dataset.profileId) {
    switchProfile(button.dataset.profileId);
    return;
  }
  if (button.dataset.saveProfile) {
    const input = all('[data-profile-name]').find(item => item.dataset.profileName === button.dataset.saveProfile);
    if (input) renameProfile(button.dataset.saveProfile, input.value);
    return;
  }
  if (button.dataset.resetProfile) {
    resetProfileProgress(button.dataset.resetProfile);
    return;
  }
  if (screen) go(screen);
  if (level !== undefined) {
    selectLevel(Number(level));
    go(state.returnFromLevels === 'game' ? 'game' : 'practice');
  }
  if (button.hasAttribute('data-next')) stepBy(1);
  if (quiz !== undefined) {
    all('[data-quiz]').forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    $('#quiz-feedback').textContent = '';
  }
  if (button.id === 'check-quiz') checkQuiz();
  if (button.hasAttribute('data-start-practice')) {
    localStorage.setItem(getProfileKey('jarimatika-guided-seen'), 'true');
    state.practiceStarted = true;
    startPractice();
  }
  if (button.hasAttribute('data-begin-race')) beginRace();
  if (button.dataset.berhitungLevel !== undefined) setBerhitungLevel(Number(button.dataset.berhitungLevel));
  if (button.hasAttribute('data-restart-game')) startGame();
  if (button.hasAttribute('data-restart-race')) startRace();
  if (button.hasAttribute('data-restart-tebak')) startTebak();
  if (button.hasAttribute('data-restart-berhitung')) startBerhitung();
});

/* ===== Navbar pill + pop-up Semua menu (disetujui Sopian 5 Des 2026) ===== */
const NAV_TAB_FOR_SCREEN = { home: 'home', tutorial: 'practice', basics: 'practice', levels: 'practice', practice: 'practice', bentuk: 'practice', berhitung: 'practice', game: 'game', race: 'game', tebak: 'game', koleksi: 'koleksi' };
function updateNavActive(screen) {
  const tab = NAV_TAB_FOR_SCREEN[screen];
  if (!tab) return; // layar Orang Tua: biarkan tab sebelumnya tetap aktif
  all('.nav-item').forEach(item => {
    const active = item.dataset.screen === tab;
    item.classList.toggle('active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
}
function setMenuSheet(open) {
  const sheet = $('#menu-sheet');
  const backdrop = $('#sheet-backdrop');
  if (!sheet || !backdrop) return;
  sheet.hidden = !open;
  backdrop.hidden = !open;
}
$('#nav-center').addEventListener('click', () => setMenuSheet($('#menu-sheet').hidden));
$('#sheet-backdrop').addEventListener('click', () => setMenuSheet(false));

$('#back').addEventListener('click', () => {
  if (state.screen === 'tutorial' && state.tutorial > 0) stepBy(-1);
  else go(state.screen === 'levels' ? state.returnFromLevels : 'home');
});
$('#reset-game').addEventListener('click', startGame);
$('#show-example').addEventListener('click', showGuidedExample);
$('#export-backup').addEventListener('click', exportBackup);
$('#import-backup').addEventListener('click', () => $('#import-backup-file').click());
$('#import-backup-file').addEventListener('change', event => {
  importBackup(event.target.files?.[0]);
  event.target.value = '';
});
$('#mute-btn').addEventListener('click', () => {
  muted = !muted;
  try { localStorage.setItem('jarimatika-muted', String(muted)); } catch {}
  if (muted && 'speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
  updateMuteButton();
});
updateMuteButton();

$('#hero-art').innerHTML = heroArt();
$('#home-title').parentElement.insertAdjacentHTML('beforeend', rays());
go('home', false);
checkBadges();
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
