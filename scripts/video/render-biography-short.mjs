#!/usr/bin/env node
/**
 * 1-Minute (60.0s, 9:16 vertical 720x1280) Painterly Chiaroscuro Biography Shorts Renderer.
 *
 * Aesthetic reference: https://youtube.com/shorts/FFwbv8xdfZQ (deep indigo twilight + warm
 * golden-hour chiaroscuro oil/ink storybook panels, slow Ken-Burns camera drift, procedural
 * hand-drawn celestial/geometric diagrams, floating lantern embers, meditative piano/drone
 * score + narration mastered to -14 LUFS, and clean single-sentence lower-third captions).
 *
 * Usage:
 *   node scripts/video/render-biography-short.mjs                  # renders flagship 3 (Tesla, Gandhi, Mandela)
 *   node scripts/video/render-biography-short.mjs --slug aristotle # renders ANY of the 1,000 historical minds
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';

const FFMPEG = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const FFPROBE = existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';
const SAY = existsSync('/usr/bin/say') ? '/usr/bin/say' : null;

const FLAGSHIP_STORYBOARDS = {
  'nikola-tesla': {
    slug: 'nikola-tesla',
    name: 'Nikola Tesla',
    years: '1856 – 1943',
    domain: 'Alternating Current & Resonant Fields',
    posterUrl: '/videos/posters/bio-nikola-tesla.jpg',
    motif: 'coil',
    palette: { shadow: '#061523', mid: '#0D2E42', gold: '#E3A84B', glow: '#6FD9EC' },
    citedWork: 'A New System of Alternating Current Motors and Transformers (1888)',
    chapters: [
      {
        heading: 'I · THE LIGHTNING CRADLE (1856)',
        caption: 'Born during a midnight electrical storm in Smiljan, Nikola Tesla pictured machines entirely inside his mind.',
      },
      {
        heading: 'II · THE ROTATING MAGNETIC FIELD (1882)',
        caption: 'Walking through a Budapest park at sunset, he sketched a rotating magnetic field in the sand—eliminating sparking commutators.',
      },
      {
        heading: 'III · THE WAR OF THE CURRENTS (1888)',
        caption: 'His polyphase alternating-current induction motor stepped voltage up across hundreds of miles without copper heat loss.',
      },
      {
        heading: 'IV · ILLUMINATING THE WORLD FAIR (1893)',
        caption: 'At the Chicago Columbian Exposition, Tesla and Westinghouse lit over one hundred thousand lamps with clean polyphase power.',
      },
      {
        heading: 'V · HARNESSING NIAGARA FALLS (1895)',
        caption: 'Nine massive AC generators at Niagara Falls carried hydroelectric power twenty-two miles to Buffalo, birthing the modern grid.',
      },
      {
        heading: 'VI · COLORADO SPRINGS RESONANCE (1899)',
        caption: 'High in the Rockies, his copper magnifying transmitter proved tuned electromagnetic resonance and wireless remote control.',
      },
      {
        heading: 'VII · THE UNFINISHED TOWER',
        caption: 'Though Wardenclyffe ran out of capital, his patents laid mathematical bedrock for radio tuning, radar, and power grids.',
      },
      {
        heading: 'VIII · THE ENDURING LESSON',
        caption: 'True infrastructure serves all humanity when physics, open patents, and patient imagination outlast short-term monopoly.',
      },
    ],
  },
  'mahatma-gandhi': {
    slug: 'mahatma-gandhi',
    name: 'Mahatma Gandhi',
    years: '1869 – 1948',
    domain: 'Satyagraha & Nonviolent Civil Accountability',
    posterUrl: '/videos/posters/bio-mahatma-gandhi.jpg',
    motif: 'wheel',
    palette: { shadow: '#0A1926', mid: '#18364A', gold: '#E8A74E', glow: '#F7EDD6' },
    citedWork: 'Hind Swaraj & The Story of My Experiments with Truth (1927)',
    chapters: [
      {
        heading: 'I · THE TRAIN AT PIETERMARITZBURG (1893)',
        caption: 'Thrown off a first-class train compartment in South Africa, a young barrister chose disciplined conscience over submission.',
      },
      {
        heading: 'II · BIRTH OF SATYAGRAHA (1906)',
        caption: 'He coined Satyagraha—truth-force—proving that peaceful refusal to cooperate exposes unjust laws without hatred.',
      },
      {
        heading: 'III · RETURN IN HANDSPUN KHADI (1915)',
        caption: 'Travelling third-class across India farms and villages, he adopted the spinning wheel as daily economic self-reliance.',
      },
      {
        heading: 'IV · NON-COOPERATION & SELF-RESTRAINT',
        caption: 'When crowds turned violent at Chauri Chaura in 1922, Gandhi halted his own mass campaign—insisting means determine ends.',
      },
      {
        heading: 'V · THE 240-MILE SALT MARCH (1930)',
        caption: 'At sixty-one, he walked twenty-four days from Sabarmati to the Dandi tidal flats to challenge the imperial salt monopoly.',
      },
      {
        heading: 'VI · A HANDFUL OF SEA SALT',
        caption: 'Lifting natural salt from Arabian Sea mud, he sparked millions of peaceful civic acts documented across world newspapers.',
      },
      {
        heading: 'VII · WALKING THROUGH NOAKHALI (1946)',
        caption: 'While partition riots burned, he walked barefoot village to village fasting to restore neighborly peace across faiths.',
      },
      {
        heading: 'VIII · THE ENDURING LESSON',
        caption: 'Lasting reform never requires dehumanizing an opponent—moral courage and transparent sacrifice can move entire empires.',
      },
    ],
  },
  'nelson-mandela': {
    slug: 'nelson-mandela',
    name: 'Nelson Mandela',
    years: '1918 – 1994 – 2013',
    domain: 'Constitutional Reconciliation & Equal Franchise',
    posterUrl: '/videos/posters/bio-nelson-mandela.jpg',
    motif: 'horizon',
    palette: { shadow: '#081A24', mid: '#103B4C', gold: '#E2A444', glow: '#9ADCE8' },
    citedWork: 'Long Walk to Freedom & Rivonia Trial Statement (1964)',
    chapters: [
      {
        heading: 'I · COUNSEL IN JOHANNESBURG (1952)',
        caption: 'Raised in the Eastern Cape hills of Qunu, Nelson Mandela co-founded South Africa first Black legal partnership defending evicted families.',
      },
      {
        heading: 'II · THE FREEDOM CHARTER (1955)',
        caption: 'At Kliptown, delegates of every background declared that South Africa belongs to all who live in it, under equal law.',
      },
      {
        heading: 'III · THE RIVONIA DOCK (1964)',
        caption: 'Facing a life sentence, he spoke four hours affirming an ideal of a free and democratic society with equal opportunity.',
      },
      {
        heading: 'IV · ROBBEN ISLAND LIMESTONE QUARRY',
        caption: 'Across eighteen years in a seven-foot stone cell, prisoners turned harsh lime-quarry labor into an underground university.',
      },
      {
        heading: 'V · LEARNING THE OPPONENT LANGUAGE',
        caption: 'Rather than nursing vengeance, Mandela studied Afrikaans history and constitutional law to negotiate future peace from strength.',
      },
      {
        heading: 'VI · THROUGH THE PRISON GATE (1990)',
        caption: 'After twenty-seven years behind bars, he stepped into Table Bay sunlight calling for multiparty constitutional talks, not retaliation.',
      },
      {
        heading: 'VII · ONE PERSON, ONE VOTE (1994)',
        caption: 'Millions queued peacefully for days to enact an independent Constitutional Court and Truth and Reconciliation Commission.',
      },
      {
        heading: 'VIII · STEPPING DOWN AFTER ONE TERM',
        caption: 'By voluntarily leaving office in 1999, Mandela proved constitutional institutions grow strongest when no leader stands above them.',
      },
    ],
  },
};

function runChecked(bin, args) {
  const res = spawnSync(bin, args, { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`${bin} failed (${res.status}): ${(res.stderr || res.stdout || '').slice(-1200)}`);
  }
  return res;
}

/** Rejects slugs that could leave the output folder or alter the roster lookup pattern. */
function assertSafeSlug(slug, outDir) {
  if (!/^[a-z0-9-]+$/.test(slug) || !resolve(outDir, `${slug}-60s.mp4`).startsWith(resolve(outDir) + sep)) {
    throw new Error('--slug may contain only lowercase letters, digits and hyphens');
  }
}

async function loadStoryboardForSlug(repoRoot, slug) {
  if (FLAGSHIP_STORYBOARDS[slug]) {
    return FLAGSHIP_STORYBOARDS[slug];
  }
  const rosterText = await readFile(join(repoRoot, 'src/data/mindsRosterData.ts'), 'utf8');
  const match = rosterText.match(
    new RegExp(`\\[\\s*"${slug}"\\s*,\\s*"([^"]+)"\\s*,\\s*(\\d+)\\s*,\\s*"([^"]+)"\\s*,\\s*"([^"]+)"\\s*\\]`),
  );
  if (!match) {
    throw new Error(`Slug "${slug}" not found in Historical 1,000 roster.`);
  }
  const [, name, , contextAndFramework, publishedAnchor] = match;
  const [yearsOrEra, framework = contextAndFramework] = contextAndFramework.split('·').map((s) => s.trim());

  return {
    slug,
    name,
    years: yearsOrEra,
    domain: framework,
    posterUrl: '/videos/posters/bio-nikola-tesla.jpg',
    motif: 'horizon',
    palette: { shadow: '#071824', mid: '#0F3748', gold: '#DF9F3F', glow: '#6FD9EC' },
    citedWork: publishedAnchor,
    chapters: [
      {
        heading: `I · HISTORICAL CONTEXT (${yearsOrEra})`,
        caption: `${name} emerged in ${yearsOrEra}, confronting the deepest unanswered questions of ${framework}.`,
      },
      {
        heading: 'II · QUESTIONING ACCEPTED ORTHODOXY',
        caption: `Rather than repeating inherited dogma, ${name} tested every assumption against direct observation and primary logic.`,
      },
      {
        heading: 'III · CORE BREAKTHROUGH',
        caption: `Through disciplined inquiry, ${name} formulated ${framework} as a reproducible foundation.`,
      },
      {
        heading: 'IV · PRIMARY PUBLISHED ANCHOR',
        caption: `This work crystallized in ${publishedAnchor}, giving future generations a verifiable record to build upon.`,
      },
      {
        heading: 'V · TRIALS & INSTITUTIONAL RESISTANCE',
        caption: `Every paradigm shift meets skepticism; ${name} answered critics with clearer proofs and documented evidence.`,
      },
      {
        heading: 'VI · CROSS-CIVILIZATIONAL TRANSMISSION',
        caption: `Scholars and practitioners across continents adapted ${framework} to solve concrete human problems.`,
      },
      {
        heading: 'VII · MODERN CIVIC RELEVANCE',
        caption: `Today, ${name}'s method reminds citizens to separate measurable facts from partisan speculation.`,
      },
      {
        heading: 'VIII · THE ENDURING LESSON',
        caption: `Explore ${name} alongside two thousand minds in cited multi-perspective debates on Uniting the People.`,
      },
    ],
  };
}

function buildBiographyAudio(workDir, story, durationSec) {
  const scoreWav = join(workDir, `${story.slug}-score.wav`);
  const voiceAiff = join(workDir, `${story.slug}-voice.aiff`);
  const voiceWav = join(workDir, `${story.slug}-voice.wav`);
  const finalWav = join(workDir, `${story.slug}-60s.wav`);

  // Warm meditative piano + cello/indigo drone score (60.0s, YogaPal chiaroscuro mood)
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error(`Audio duration must be a positive number, got ${durationSec}`);
  }
  const py = `
import math, sys, wave, array
SR = 48000
dur = float(sys.argv[1])
n = int(SR * dur)
buf = [0.0] * n
progressions = [
  (110.00, 164.81, 220.00, 261.63, 329.63),  # Am7
  (87.31,  130.81, 174.61, 220.00, 261.63),  # Fmaj7
  (130.81, 196.00, 261.63, 329.63, 392.00),  # Cmaj7
  (98.00,  146.83, 196.00, 246.94, 293.66),  # G6
]
note_step = 1.25
for i in range(n):
  t = i / SR
  chord = progressions[int(t / 7.5) % len(progressions)]
  # Warm cello & indigo harmonic drone
  drone = (
    0.095 * math.sin(2 * math.pi * chord[0] * t) +
    0.055 * math.sin(2 * math.pi * chord[1] * t + 0.3 * math.sin(2 * math.pi * 0.18 * t)) +
    0.035 * math.sin(2 * math.pi * (chord[0] * 0.5) * t)
  )
  # Gentle felt-piano arpeggio bell notes
  k = int(t / note_step)
  nt = t - k * note_step
  pf = chord[(k % 3) + 2]
  piano = (
    0.11 * math.sin(2 * math.pi * pf * t) * math.exp(-nt * 2.4) +
    0.035 * math.sin(2 * math.pi * pf * 2.0 * t) * math.exp(-nt * 4.8)
  ) * min(1.0, nt / 0.014)
  # Soft chapter chime every 7.5s
  ct = t % 7.5
  chime = 0.05 * math.sin(2 * math.pi * (chord[4] * 2.0) * t) * math.exp(-ct * 3.1) * min(1.0, ct / 0.01)
  env = min(1.0, t / 1.2, (dur - t) / 1.8)
  buf[i] = max(-0.95, min(0.95, (drone + piano + chime) * env))
pcm = array.array('h', (int(x * 32767) for x in buf))
with wave.open(sys.argv[2], 'wb') as w:
  w.setnchannels(1)
  w.setsampwidth(2)
  w.setframerate(SR)
  w.writeframes(pcm.tobytes())
`;
  runChecked('python3', ['-c', py, String(durationSec), scoreWav]);

  const fullNarration =
    `${story.name}. ${story.chapters.map((c) => c.caption).join(' ')} ` +
    `Primary source: ${story.citedWork}.`;

  let hasVoice = false;
  if (SAY) {
    const sayRes = spawnSync(SAY, ['-r', '156', '-o', voiceAiff, fullNarration], {
      encoding: 'utf8',
      timeout: 30000,
    });
    if (sayRes.status === 0 && existsSync(voiceAiff)) {
      const conv = spawnSync(
        FFMPEG,
        [
          '-y',
          '-v',
          'error',
          '-i',
          voiceAiff,
          '-af',
          `adelay=650|650,apad,atrim=0:${durationSec - 0.3},afade=t=out:st=${durationSec - 1.4}:d=1.1`,
          '-ar',
          '48000',
          '-ac',
          '1',
          voiceWav,
        ],
        { encoding: 'utf8' },
      );
      hasVoice = conv.status === 0 && existsSync(voiceWav);
    }
  }

  if (hasVoice) {
    runChecked(FFMPEG, [
      '-y',
      '-v',
      'error',
      '-i',
      scoreWav,
      '-i',
      voiceWav,
      '-filter_complex',
      `[0:a]volume=0.40[s];[1:a]volume=1.12[v];[s][v]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.0:LRA=7[out]`,
      '-map',
      '[out]',
      '-t',
      String(durationSec),
      '-ar',
      '48000',
      finalWav,
    ]);
  } else {
    runChecked(FFMPEG, [
      '-y',
      '-v',
      'error',
      '-i',
      scoreWav,
      '-af',
      'loudnorm=I=-14:TP=-1.0:LRA=7',
      '-t',
      String(durationSec),
      '-ar',
      '48000',
      finalWav,
    ]);
  }
  return finalWav;
}

function buildShortHtml(story) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: #061523; overflow: hidden; }
  canvas { display: block; width: 720px; height: 1280px; }
</style>
</head>
<body>
<canvas id="c" width="720" height="1280"></canvas>
<script>
const STORY = ${JSON.stringify(story)};
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { willReadFrequently: true });

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Deterministic Chapter Camera Crop Table (8 distinct painterly compositions across the 9:16 canvas)
const CAMERAS = [
  { zoom: 1.06, fx: 0.0,   fy: -0.05, dx: 0.02,  dy: 0.02 },
  { zoom: 1.24, fx: -0.08, fy: -0.10, dx: 0.05,  dy: 0.01 },
  { zoom: 1.32, fx: 0.08,  fy: 0.04,  dx: -0.04, dy: -0.03 },
  { zoom: 1.18, fx: 0.0,   fy: 0.12,  dx: 0.02,  dy: -0.05 },
  { zoom: 1.36, fx: -0.06, fy: 0.02,  dx: 0.05,  dy: 0.03 },
  { zoom: 1.22, fx: 0.06,  fy: -0.08, dx: -0.03, dy: 0.04 },
  { zoom: 1.28, fx: 0.0,   fy: -0.02, dx: 0.0,   dy: -0.04 },
  { zoom: 1.05, fx: 0.0,   fy: 0.0,   dx: 0.0,   dy: -0.02 },
];

function drawHandDrawnMotif(motif, cx, cy, radius, t, chIdx, palette) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = palette.gold;
  ctx.globalAlpha = 0.28 + 0.10 * Math.sin(t * 1.4);
  ctx.lineWidth = 1.6;

  // Outer celestial compass circle with hand-drawn double-stroke feel
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let a = 0; a <= 64; a++) {
      const ang = (a / 64) * Math.PI * 2;
      const wobble = 1.8 * Math.sin(ang * 5 + pass * 2.1 + chIdx);
      const r = radius + pass * 3 + wobble;
      const px = Math.cos(ang + t * 0.08) * r;
      const py = Math.sin(ang + t * 0.08) * r;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  if (motif === 'coil') {
    // Rotating magnetic field & resonant arcs
    ctx.strokeStyle = palette.glow;
    ctx.globalAlpha = 0.36;
    for (let k = 0; k < 6; k++) {
      const baseA = (k / 6) * Math.PI * 2 + t * 0.55;
      ctx.beginPath();
      for (let s = 0; s <= 24; s++) {
        const u = s / 24;
        const rr = u * radius * 0.92;
        const jitter = Math.sin(u * 14 + t * 6 + k) * 5 * u;
        const px = Math.cos(baseA + u * 0.5) * rr + jitter;
        const py = Math.sin(baseA + u * 0.5) * rr - jitter;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (motif === 'wheel') {
    // 24-spoke hand-drawn Ashoka / Charkha spinning wheel
    const rot = t * 0.28;
    for (let sp = 0; sp < 24; sp++) {
      const a = (sp / 24) * Math.PI * 2 + rot;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * (radius * 0.92), Math.sin(a) * (radius * 0.92));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Rising constitutional dawn rays & concentric meridian arcs
    for (let ray = 0; ray < 16; ray++) {
      const a = -Math.PI + (ray / 15) * Math.PI;
      const pulse = 0.72 + 0.22 * Math.sin(t * 1.2 + ray);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24 + 26);
      ctx.lineTo(Math.cos(a) * radius * pulse, Math.sin(a) * radius * pulse + 26);
      ctx.stroke();
    }
  }
  ctx.restore();
}

let bgImg = null;
window.ready = (async () => {
  bgImg = await loadImg(STORY.posterUrl);
})();

window.seek = (t) => {
  const W = 720, H = 1280;
  const chDur = 60 / STORY.chapters.length; // 7.5s per chapter
  const chIdx = Math.min(STORY.chapters.length - 1, Math.floor(t / chDur));
  const u = (t - chIdx * chDur) / chDur; // 0..1 within chapter
  const cam = CAMERAS[chIdx % CAMERAS.length];
  const chapter = STORY.chapters[chIdx];

  ctx.fillStyle = STORY.palette.shadow;
  ctx.fillRect(0, 0, W, H);

  // 1. Painterly Chiaroscuro Base Illustration with smooth chapter camera drift
  if (bgImg) {
    const zoom = cam.zoom + u * 0.06;
    const ir = bgImg.width / bgImg.height;
    const br = W / H;
    let dw = W * zoom;
    let dh = H * zoom;
    if (ir > br) {
      dh = H * zoom;
      dw = dh * ir;
    } else {
      dw = W * zoom;
      dh = dw / ir;
    }
    const panX = (cam.fx + cam.dx * u) * W;
    const panY = (cam.fy + cam.dy * u) * H;
    const dx = (W - dw) / 2 + panX;
    const dy = (H - dh) / 2 + panY;
    ctx.drawImage(bgImg, dx, dy, dw, dh);
  }

  // 2. Chiaroscuro Vignette + Golden-Hour Atmospheric Rim Wash (YogaPal palette)
  const vig = ctx.createLinearGradient(0, 0, 0, H);
  vig.addColorStop(0.0, 'rgba(6, 20, 32, 0.80)');
  vig.addColorStop(0.22, 'rgba(6, 20, 32, 0.16)');
  vig.addColorStop(0.60, 'rgba(10, 28, 42, 0.24)');
  vig.addColorStop(0.78, 'rgba(6, 18, 28, 0.88)');
  vig.addColorStop(1.0, 'rgba(4, 14, 22, 0.97)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Soft warm lantern light bloom
  const bloomX = W * (0.5 + 0.12 * Math.sin(t * 0.22));
  const bloomY = H * 0.42;
  const rad = ctx.createRadialGradient(bloomX, bloomY, 20, bloomX, bloomY, 390);
  rad.addColorStop(0, 'rgba(227, 168, 75, 0.18)');
  rad.addColorStop(1, 'rgba(227, 168, 75, 0.0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  // 3. Hand-Drawn Celestial / Mechanical / Civic Motif Overlay in upper sky zone
  drawHandDrawnMotif(STORY.motif, W / 2, 310, 145, t, chIdx, STORY.palette);

  // 4. Deterministic Floating Golden Dust & Lantern Embers (42 seeded particles)
  for (let p = 0; p < 42; p++) {
    const seedA = Math.sin(p * 12.9898) * 43758.5453;
    const fracA = seedA - Math.floor(seedA);
    const seedB = Math.sin(p * 78.233) * 19341.123;
    const fracB = seedB - Math.floor(seedB);

    const px = ((fracA * W + Math.sin(t * 0.45 + p) * 34) % W + W) % W;
    const py = ((fracB * H - t * (16 + (p % 5) * 4)) % H + H) % H;
    const pr = 1.4 + (p % 3) * 1.1;
    const alpha = 0.22 + 0.38 * Math.abs(Math.sin(t * 1.6 + p));
    ctx.fillStyle = p % 4 === 0 ? STORY.palette.glow : STORY.palette.gold;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Gentle cross-chapter veil transition in first 0.35s of each chapter
  if (u < 0.05) {
    ctx.fillStyle = 'rgba(6, 18, 28, ' + ((1 - u / 0.05) * 0.32).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }

  // 5. Top Archival Series Header (cleanly anchored in top safe zone y=54..152)
  roundRect(38, 52, W - 76, 94, 18);
  ctx.fillStyle = 'rgba(6, 22, 33, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(227, 168, 75, 0.38)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = STORY.palette.gold;
  ctx.font = '700 13px "SF Mono", Menlo, monospace';
  ctx.fillText('HISTORICAL 1,000 · 60S BIOGRAPHY SHORT', 60, 82);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText(STORY.name + ' (' + STORY.years + ')', 60, 115);

  ctx.fillStyle = '#BFEAF3';
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText(STORY.domain, 60, 136);

  // 6. Dedicated Lower-Third Storybook Caption Card (YogaPal clean centered typography, y=915..1185)
  const cardX = 38, cardY = 916, cardW = W - 76, cardH = 266;
  roundRect(cardX, cardY, cardW, cardH, 22);
  ctx.fillStyle = 'rgba(6, 20, 30, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(227, 168, 75, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Chapter heading pill
  ctx.fillStyle = STORY.palette.gold;
  ctx.font = '700 14px "SF Mono", Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(chapter.heading, W / 2, cardY + 38);

  // Thin ornamental divider line
  ctx.strokeStyle = 'rgba(227, 168, 75, 0.30)';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 90, cardY + 52);
  ctx.lineTo(W / 2 + 90, cardY + 52);
  ctx.stroke();

  // Centered high-contrast storybook sentence lines
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  const lines = wrapLines(chapter.caption, cardW - 68).slice(0, 4);
  const startY = cardY + 94;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, W / 2, startY + idx * 34);
  });

  // Cited primary work footer inside card
  ctx.fillStyle = '#9ADCE8';
  ctx.font = '500 12px "SF Mono", Menlo, monospace';
  const citeLines = wrapLines('Source: ' + STORY.citedWork, cardW - 56);
  ctx.fillText(citeLines[0] || '', W / 2, cardY + cardH - 34);

  // 8-chapter progress dots + continuous 60s progress bar
  for (let c = 0; c < STORY.chapters.length; c++) {
    const segW = (cardW - 88) / STORY.chapters.length;
    const sx = cardX + 44 + c * segW;
    roundRect(sx + 2, cardY + cardH - 18, segW - 4, 5, 2.5);
    ctx.fillStyle = c < chIdx ? STORY.palette.glow : c === chIdx ? STORY.palette.gold : 'rgba(255,255,255,0.18)';
    ctx.fill();
  }
  ctx.textAlign = 'left';

  // Bottom attribution line (y=1222)
  ctx.fillStyle = 'rgba(247, 237, 214, 0.72)';
  ctx.font = '600 13px "SF Mono", Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('UNITING THE PEOPLE · /MINDS ARCHIVE · ' + Math.min(60, Math.floor(t) + 1) + 'S / 60S', W / 2, 1226);
  ctx.textAlign = 'left';
};
</script>
</body>
</html>`;
}

async function main() {
  const repoRoot = process.cwd();
  const publicDir = join(repoRoot, 'public');
  const shortsOutDir = join(publicDir, 'videos', 'shorts');
  const workDir = join(tmpdir(), 'utp-bio-shorts-build');
  await mkdir(shortsOutDir, { recursive: true });
  await mkdir(workDir, { recursive: true });

  const slugArgIdx = process.argv.indexOf('--slug');
  const requestedSlugs =
    slugArgIdx !== -1 && process.argv[slugArgIdx + 1]
      ? [process.argv[slugArgIdx + 1]]
      : ['nikola-tesla', 'mahatma-gandhi', 'nelson-mandela'];

  const stories = [];
  for (const s of requestedSlugs) {
    assertSafeSlug(s, shortsOutDir);
    stories.push(await loadStoryboardForSlug(repoRoot, s));
  }

  let activeHtml = '';
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
      if (urlPath === '/' || urlPath === '/index.html') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(activeHtml);
        return;
      }
      const target = resolve(publicDir, '.' + urlPath);
      if (target !== publicDir && !target.startsWith(publicDir + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
      res.setHeader('Content-Type', types[extname(target)] || 'application/octet-stream');
      res.end(await readFile(target));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const browser = await chromium.launch();

  try {
    const fps = 24;
    const durationSec = 60;
    const frameCount = fps * durationSec; // 1,440 frames per 60s short

    for (const story of stories) {
      console.log(`Rendering 60s 9:16 Biography Short: ${story.slug} (${frameCount} frames @ ${fps}fps)...`);
      activeHtml = buildShortHtml(story);
      const audioWav = buildBiographyAudio(workDir, story, durationSec);
      const silentMp4 = join(workDir, `${story.slug}-silent.mp4`);
      const finalMp4 = join(shortsOutDir, `${story.slug}-60s.mp4`);

      const page = await browser.newPage({
        viewport: { width: 720, height: 1280 },
        deviceScaleFactor: 1,
      });
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.evaluate(async () => {
        await window.ready;
      });

      const ff = spawn(
        FFMPEG,
        [
          '-y',
          '-v',
          'error',
          '-f',
          'image2pipe',
          '-vcodec',
          'mjpeg',
          '-framerate',
          String(fps),
          '-i',
          'pipe:0',
          '-frames:v',
          String(frameCount),
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '25',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          silentMp4,
        ],
        { stdio: ['pipe', 'inherit', 'inherit'] },
      );

      const closed = new Promise((res, rej) => {
        ff.on('error', rej);
        ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}`))));
      });

      for (let i = 0; i < frameCount; i += 1) {
        const t = i / fps;
        await page.evaluate((sec) => window.seek(sec), t);
        if (pageErrors.length > 0) {
          throw new Error(`Page error in ${story.slug}: ${pageErrors.join('; ')}`);
        }
        const jpgBuf = await page.screenshot({ type: 'jpeg', quality: 86 });
        await new Promise((res, rej) => ff.stdin.write(jpgBuf, (e) => (e ? rej(e) : res())));
      }
      ff.stdin.end();
      await closed;
      await page.close();

      runChecked(FFMPEG, [
        '-y',
        '-v',
        'error',
        '-i',
        silentMp4,
        '-i',
        audioWav,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-ar',
        '48000',
        '-t',
        String(durationSec),
        '-movflags',
        '+faststart',
        finalMp4,
      ]);

      const meta = JSON.parse(
        runChecked(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', finalMp4]).stdout,
      );
      const vStream = meta.streams.find((s) => s.codec_type === 'video');
      const aStream = meta.streams.find((s) => s.codec_type === 'audio');
      const fileStat = await stat(finalMp4);
      console.log(
        `Verified ${story.slug}-60s.mp4: ${vStream.width}x${vStream.height}, dur=${Number(meta.format.duration).toFixed(2)}s, audio=${Boolean(aStream)}, size=${(fileStat.size / (1024 * 1024)).toFixed(2)}MB`,
      );
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
