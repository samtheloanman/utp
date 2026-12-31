#!/usr/bin/env node
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';

const FFMPEG = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const FFPROBE = existsSync('/opt/homebrew/bin/ffprobe') ? '/opt/homebrew/bin/ffprobe' : 'ffprobe';
const YTDLP = existsSync('/opt/homebrew/bin/yt-dlp') ? '/opt/homebrew/bin/yt-dlp' : 'yt-dlp';
const SAY = existsSync('/usr/bin/say') ? '/usr/bin/say' : null;

const REELS = [
  {
    id: 'reel-01-how-it-works',
    chapter: '01 / PLATFORM WALKTHROUGH',
    badge: 'ORIGINAL UTP WALKTHROUGH · VERIFIABLE CIVIC RECORD',
    title: 'How Uniting the People Works',
    voiceName: 'Kore',
    anchorLabel: 'Elena Vance · UtP Civic Briefing Desk',
    narration:
      'Welcome to Uniting the People, the civic intelligence platform built for citizens who want primary evidence instead of partisan outrage. First, our independent news desk compares fifty-one nonprofit and regional outlets side by side, stripping away loaded spin. Second, our fact rigor gate separates verifiable legislative filings and treaty records from editorial commentary. Third, every priority ballot lets you vote and compare Global, In-Country, and Displaced Diaspora perspectives with verifiable on-chain tally anchors. Finally, step into the Two Thousand Minds arena to audit cited debates across history and modern experts, then make your voice heard.',
    beats: [
      {
        label: 'STEP 01 · MULTI-LENS NEWS',
        source: '51 Independent & Nonprofit Desks',
        detail: 'Firstpost · Breaking Points · UnHerd · ReasonTV · +972 · Meduza',
        metric: '0 Loaded Spin Terms',
        caption: 'Step 1: Compare independent outlets across every lens.',
        videoId: 'Ghu6Od2nCuA',
        clipSec: 120,
      },
      {
        label: 'STEP 02 · FACT RIGOR GATE',
        source: 'Jev + Kev + ClaimReview Matrix',
        detail: 'Separates verifiable primary filings from charter-cited editorial lens',
        metric: '100% Cited Anchors',
        caption: 'Step 2: Separate primary facts from editorial opinion.',
        videoId: 'qXaP3Y64IGI',
        clipSec: 45,
      },
      {
        label: 'STEP 03 · COHORT BALLOTS',
        source: '24 Priority Topics · 8 Regions',
        detail: 'Compare Global, In-Country, and Displaced Diaspora perspectives',
        metric: '3 Cohort Perspectives',
        caption: 'Step 3: Vote across Global, In-Country, and Diaspora cohorts.',
        videoId: 'Ghu6Od2nCuA',
        clipSec: 130,
      },
      {
        label: 'STEP 04 · 2,000 MINDS ARENA',
        source: '1,000 Historical + 1,000 Modern Experts',
        detail: 'Cited debates + 60-second painterly biography Shorts',
        metric: '2,000 Cited Profiles',
        caption: 'Step 4: Audit cited debates across 2,000 historical & modern minds.',
        videoId: 'Nm6s_3kwdZw',
        clipSec: 95,
      },
    ],
  },
  {
    id: 'reel-02-ai-compute-grid',
    chapter: '02 / AI COMPUTE & ELECTRIC GRID',
    badge: '17 U.S.C. § 107 FAIR-USE CIVIC COMMENTARY · TIMESTAMPED CLIPS',
    title: 'Gigawatt AI Clusters vs. Residential Power Tariffs',
    voiceName: 'Charon',
    anchorLabel: 'Marcus Sterling · UtP Energy & Tech Desk',
    narration:
      'Hyperscale artificial intelligence clusters are now requesting multi-gigawatt electrical grid interconnections, triggering the sharpest energy policy clash in decades. On Dwarkesh and Lex Fridman, mathematicians and AI engineers document how formal verification and reasoning scale are driving unprecedented compute demand. Meanwhile, utility commission filings and independent desks like Breaking Points and All-In debate whether residential ratepayers should subsidize transmission upgrades or whether hyperscalers must fund dedicated nuclear and geothermal baseload. Explore the primary FERC dockets and cast your cohort vote on who pays for the AI grid.',
    beats: [
      {
        label: 'DWARKESH PODCAST · TERENCE TAO',
        source: 'youtube.com/watch?v=Nm6s_3kwdZw (01:30)',
        detail: 'Formal proof assistants pair with frontier reasoning models on hard math',
        metric: 'Clip 01:30–01:58',
        caption: 'Hyperscale AI clusters now request multi-gigawatt grid interconnects.',
        videoId: 'Nm6s_3kwdZw',
        clipSec: 90,
      },
      {
        label: 'LEX FRIDMAN PODCAST #507',
        source: 'youtube.com/watch?v=Ghu6Od2nCuA (02:00)',
        detail: 'Autonomous coding & verification systems scale compute demand',
        metric: 'Clip 02:00–02:25',
        caption: 'Dwarkesh Patel, Terence Tao & Lex Fridman examine reasoning scale.',
        videoId: 'Ghu6Od2nCuA',
        clipSec: 120,
      },
      {
        label: 'ALL-IN PODCAST · ENERGY PANEL',
        source: 'youtube.com/watch?v=QPk9k1xeJcs (01:00)',
        detail: 'Capital expenditure shifts toward behind-the-meter nuclear & gas turbines',
        metric: 'Clip 01:00–01:28',
        caption: 'All-In & Breaking Points debate ratepayer tariffs vs. dedicated nuclear.',
        videoId: 'QPk9k1xeJcs',
        clipSec: 60,
      },
      {
        label: 'UTP PRIORITY BALLOT · USA-02',
        source: 'FERC Docket AD24-7 · Ratepayer Isolation',
        detail: 'Should hyperscale clusters fund 100% dedicated clean baseload?',
        metric: 'Vote By Cohort',
        caption: 'Cast your cohort vote on dedicated clean baseload mandates.',
        videoId: 'qXaP3Y64IGI',
        clipSec: 50,
      },
    ],
  },
  {
    id: 'reel-03-ukraine-russia-security',
    chapter: '03 / UKRAINE · RUSSIA SECURITY & ASSETS',
    badge: '17 U.S.C. § 107 FAIR-USE CIVIC COMMENTARY · MULTI-SIDE RECORD',
    title: 'Ceasefire Verification, Drone Attrition & $300B Reserves',
    voiceName: 'Kore',
    anchorLabel: 'Elena Vance · UtP Geopolitics Desk',
    narration:
      'Autonomous fiber-optic drones, winter power-grid defense, and three hundred billion dollars in immobilized sovereign reserves now sit at the center of European security talks. Longform battlefield briefings on Lex Fridman and CaspianReport map how drone attrition complicates any demilitarized buffer zone. At the same time, UnHerd economists warn that seizing Euroclear reserves carries global bond-clearing consequences, while reconstruction auditors push for transparent energy-grid financing. Compare In-Country, Global, and Displaced Diaspora perspectives on durable ceasefire verification.',
    beats: [
      {
        label: 'LEX FRIDMAN PODCAST #504',
        source: 'youtube.com/watch?v=2hJkprFnzhY (03:30)',
        detail: 'FPV fiber-optic drone production reshapes demilitarized buffer verification',
        metric: 'Clip 03:30–03:58',
        caption: 'Drone warfare and artillery logistics reshape ceasefire negotiations.',
        videoId: '2hJkprFnzhY',
        clipSec: 210,
      },
      {
        label: 'CASPIANREPORT · STRATEGIC POSTURE',
        source: 'youtube.com/watch?v=YyrA8VNj71I (00:50)',
        detail: 'Cross-theater force commitments and manpower rotation constraints',
        metric: 'Clip 00:50–01:18',
        caption: 'Lex Fridman #504 & CaspianReport map attrition and force posture.',
        videoId: 'YyrA8VNj71I',
        clipSec: 50,
      },
      {
        label: 'UNHERD · THE ECONOCLASTS',
        source: 'youtube.com/watch?v=eiaEoUdmWA0 (01:15)',
        detail: 'Euroclear sovereign reserve seizure vs. interest-only reconstruction bonds',
        metric: 'Clip 01:15–01:42',
        caption: 'UnHerd Econoclasts examine Euroclear sovereign reserve precedent.',
        videoId: 'eiaEoUdmWA0',
        clipSec: 75,
      },
      {
        label: 'UTP COHORT TALLY · UKR & RUS',
        source: 'In-Country vs. Displaced Diaspora Split',
        detail: 'Compare bilateral treaty guarantees against frozen-asset escrow models',
        metric: '6 Regional Ballots',
        caption: 'Compare In-Country, Global, and Displaced Diaspora ballot tallies.',
        videoId: '2hJkprFnzhY',
        clipSec: 220,
      },
    ],
  },
  {
    id: 'reel-04-middle-east-iaea',
    chapter: '04 / PALESTINE · ISRAEL · IRAN & IAEA',
    badge: '17 U.S.C. § 107 FAIR-USE CIVIC COMMENTARY · REGIONAL DESKS',
    title: 'Inspected Humanitarian Corridors & Nuclear Verification',
    voiceName: 'Charon',
    anchorLabel: 'Marcus Sterling · UtP Global Security Desk',
    narration:
      'Across the Middle East, lawmakers, diplomats, and independent regional journalists are tracking two urgent verification tests: monitored humanitarian corridors and continuous nuclear inspections. Congressional war-powers hearings covered by Firstpost examine deterrence strategy alongside back-channel diplomatic off-ramps. Meanwhile, independent Israeli, Palestinian, and Iranian desks audit aid delivery, hostage negotiations, and International Atomic Energy Agency centrifuge monitoring. Review the primary treaty records side by side and weigh in on verified regional peace frameworks.',
    beats: [
      {
        label: 'FIRSTPOST GLOBAL DESK · OVERSIGHT',
        source: 'youtube.com/watch?v=AEL50aJ5jVs (00:35)',
        detail: 'Senate war-powers questioning on US-Iran deterrence and diplomatic off-ramps',
        metric: 'Clip 00:35–01:03',
        caption: 'Oversight hearings and regional desks track deterrence vs. diplomacy.',
        videoId: 'AEL50aJ5jVs',
        clipSec: 35,
      },
      {
        label: 'FIRSTPOST DIPLOMATIC LIVE',
        source: 'youtube.com/watch?v=KuqYKyoXY60 (00:40)',
        detail: 'Back-channel regional diplomacy across South and West Asia',
        metric: 'Clip 00:40–01:08',
        caption: 'Firstpost covers Senate war-powers questioning and regional diplomacy.',
        videoId: 'KuqYKyoXY60',
        clipSec: 40,
      },
      {
        label: 'REGIONAL INDEPENDENT CORRELATION',
        source: '+972 Magazine · Jerusalem Post · Al-Monitor · Iran Intl',
        detail: 'Correlating hostage-ceasefire phases, border telemetry, and aid audits',
        metric: '9 Regional Ballots',
        caption: 'Independent Israeli, Palestinian & Iranian desks audit aid delivery.',
        videoId: 'AEL50aJ5jVs',
        clipSec: 48,
      },
      {
        label: 'IAEA SAFEGUARDS & TREATY VERIFICATION',
        source: 'INFCIRC/153 Continuous Telemetry',
        detail: 'Compare centrifuge cap inspections with phased sanctions escrow relief',
        metric: 'Primary Filing Linked',
        caption: 'Inspect verified treaty texts and vote on monitored ceasefire terms.',
        videoId: 'KuqYKyoXY60',
        clipSec: 52,
      },
    ],
  },
  {
    id: 'reel-05-multipolar-economy',
    chapter: '05 / COST OF LIVING, DEBT & TRADE',
    badge: '17 U.S.C. § 107 FAIR-USE CIVIC COMMENTARY · MACRO CORRELATION',
    title: 'Sovereign Debt Service, Tariffs & Household Purchasing Power',
    voiceName: 'Kore',
    anchorLabel: 'Elena Vance · UtP Economics Desk',
    narration:
      'Rising sovereign debt service, industrial tariffs, and critical-mineral supply chains are directly reshaping household living costs across the United States, China, India, and Europe. On UnHerd, macroeconomists debate automation and industrial investment gaps, while All-In and ReasonTV clash over antitrust enforcement versus municipal deregulation. CaspianReport maps how Pacific maritime corridors and BRICS settlement rails are redrawing global trade. Review the primary budget filings and compare competing economic remedies on Uniting the People.',
    beats: [
      {
        label: 'UNHERD · VAROUFAKIS & MUNCHAU',
        source: 'youtube.com/watch?v=k8gPSUDZPVA (01:35)',
        detail: 'AI automation, capital investment gaps, and European industrial stagnation',
        metric: 'Clip 01:35–02:02',
        caption: 'Sovereign debt service and industrial tariffs reshape household prices.',
        videoId: 'k8gPSUDZPVA',
        clipSec: 95,
      },
      {
        label: 'ALL-IN PODCAST · MARKET STRUCTURE',
        source: 'youtube.com/watch?v=jvAgmpuIq24 (00:55)',
        detail: 'Antitrust enforcement, municipal rules, and consumer delivery costs',
        metric: 'Clip 00:55–01:22',
        caption: 'UnHerd, All-In & ReasonTV debate market concentration vs. regulation.',
        videoId: 'jvAgmpuIq24',
        clipSec: 55,
      },
      {
        label: 'CASPIANREPORT · PACIFIC CORRIDORS',
        source: 'youtube.com/watch?v=JSLF-tfypsc (01:05)',
        detail: 'Institutional restructuring and Pacific maritime trade lane resilience',
        metric: 'Clip 01:05–01:32',
        caption: 'CaspianReport tracks Pacific & Eurasian supply-chain realignments.',
        videoId: 'JSLF-tfypsc',
        clipSec: 65,
      },
      {
        label: 'UTP ECONOMIC BALLOTS · 8 REGIONS',
        source: 'USA · China · India · Europe Primary Filings',
        detail: 'Debate Keynes, Hayek, and contemporary macroeconomists in /minds',
        metric: 'Open Cited Debate',
        caption: 'Review primary budget filings and compare policy trade-offs.',
        videoId: 'k8gPSUDZPVA',
        clipSec: 108,
      },
    ],
  },
];

function runChecked(bin, args) {
  const res = spawnSync(bin, args, { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`${bin} failed (${res.status}): ${(res.stderr || res.stdout || '').slice(-1200)}`);
  }
  return res;
}

async function ensureFairUseMedia(cacheDir, videoId, startSec) {
  await mkdir(cacheDir, { recursive: true });
  const stillPath = join(cacheDir, `${videoId}-still.jpg`);
  const excerptFrameDir = join(cacheDir, `${videoId}-frames`);

  if (!existsSync(stillPath)) {
    for (const variant of ['maxresdefault.jpg', 'hqdefault.jpg']) {
      try {
        const res = await fetch(`https://i.ytimg.com/vi/${videoId}/${variant}`, {
          signal: AbortSignal.timeout(7000),
          headers: { 'User-Agent': 'UTP-FairUse-Civic-Commentary/1.0' },
        });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.byteLength > 4000) {
            await writeFile(stillPath, buf);
            break;
          }
        }
      } catch {
        // graceful fallback below
      }
    }
  }

  // Attempt brief 4s fair-use excerpt via yt-dlp without bypassing any challenge
  const clipMp4 = join(cacheDir, `${videoId}-${startSec}.mp4`);
  if (!existsSync(excerptFrameDir)) {
    await mkdir(excerptFrameDir, { recursive: true });
    if (!existsSync(clipMp4)) {
      const dl = spawnSync(
        YTDLP,
        [
          '--no-playlist',
          '--download-sections',
          `*${startSec}-${startSec + 4}`,
          '-f',
          '18/worst[ext=mp4]/mp4',
          '-o',
          clipMp4,
          `https://www.youtube.com/watch?v=${videoId}`,
        ],
        { encoding: 'utf8', timeout: 18000 },
      );
      if (dl.status === 0 && existsSync(clipMp4)) {
        spawnSync(
          FFMPEG,
          [
            '-y',
            '-v',
            'error',
            '-i',
            clipMp4,
            '-vf',
            'fps=12,scale=640:360:force_original_aspect_ratio=increase,crop=640:360',
            '-frames:v',
            '36',
            '-q:v',
            '5',
            join(excerptFrameDir, 'f-%02d.jpg'),
          ],
          { encoding: 'utf8', timeout: 12000 },
        );
      }
    }
  }

  const frames = [];
  for (let idx = 1; idx <= 36; idx += 1) {
    const fp = join(excerptFrameDir, `f-${String(idx).padStart(2, '0')}.jpg`);
    if (existsSync(fp)) {
      frames.push(`/cache/${videoId}-frames/f-${String(idx).padStart(2, '0')}.jpg`);
    }
  }

  return {
    stillUrl: existsSync(stillPath) ? `/cache/${videoId}-still.jpg` : '/videos/posters/civic-host-anchor.jpg',
    frames,
  };
}

async function synthesizeBroadcastVoice(workDir, reel) {
  const voiceRawPcm = join(workDir, `${reel.id}-voice.pcm`);
  const voiceWav = join(workDir, `${reel.id}-voice.wav`);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';

  if (apiKey) {
    const voiceName = reel.voiceName || 'Kore';
    const prompt = `Read aloud as a seasoned, natural, authoritative broadcast news reporter in a studio newsroom — warm conversational cadence, crisp diction, clear pauses between points, zero robotic monotone: ${reel.narration}`;
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini TTS failed (${res.status}): ${errText.slice(0, 300)}`);
    }
    const data = await res.json();
    const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!b64) {
      throw new Error('Gemini TTS returned no inlineData audio payload');
    }
    await writeFile(voiceRawPcm, Buffer.from(b64, 'base64'));
    runChecked(FFMPEG, [
      '-y',
      '-v',
      'error',
      '-f',
      's16le',
      '-ar',
      '24000',
      '-ac',
      '1',
      '-i',
      voiceRawPcm,
      '-af',
      'highpass=f=85,equalizer=f=2800:t=q:w=1.2:g=2.5,equalizer=f=180:t=q:w=1.0:g=1.4,acompressor=threshold=-18dB:ratio=2.8:attack=8:release=120:makeup=2,adelay=1100|1100',
      '-ar',
      '48000',
      '-ac',
      '2',
      voiceWav,
    ]);
    const probe = JSON.parse(
      runChecked(FFPROBE, ['-v', 'error', '-show_format', '-of', 'json', voiceWav]).stdout,
    );
    return { voiceWav, voiceDur: Number(probe.format.duration) };
  }

  if (SAY) {
    const voiceAiff = join(workDir, `${reel.id}-voice.aiff`);
    const sayRes = spawnSync(SAY, ['-r', '172', '-o', voiceAiff, reel.narration], {
      encoding: 'utf8',
      timeout: 25000,
    });
    if (sayRes.status === 0 && existsSync(voiceAiff)) {
      runChecked(FFMPEG, [
        '-y',
        '-v',
        'error',
        '-i',
        voiceAiff,
        '-af',
        'highpass=f=85,adelay=1100|1100',
        '-ar',
        '48000',
        '-ac',
        '2',
        voiceWav,
      ]);
      const probe = JSON.parse(
        runChecked(FFPROBE, ['-v', 'error', '-show_format', '-of', 'json', voiceWav]).stdout,
      );
      return { voiceWav, voiceDur: Number(probe.format.duration) };
    }
  }
  return { voiceWav: null, voiceDur: 36 };
}

async function buildScoreAndVoice(workDir, reel) {
  const { voiceWav, voiceDur } = await synthesizeBroadcastVoice(workDir, reel);
  if (!Number.isFinite(voiceDur) || voiceDur <= 0) {
    throw new Error(`Voice duration must be a positive number, got ${voiceDur}`);
  }
  const durationSec = Math.max(32, Math.min(48, Math.ceil(voiceDur + 2.2)));
  const scoreWav = join(workDir, `${reel.id}-score.wav`);
  const mixedWav = join(workDir, `${reel.id}-mixed.wav`);

  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error(`Audio duration must be a positive number, got ${durationSec}`);
  }
  const py = `
import math, sys, wave, array
SR = 48000
dur = float(sys.argv[1])
n = int(SR * dur)
out = array.array('h')
chords = [
  (130.81, 196.00, 246.94, 293.66, 392.00),
  (110.00, 164.81, 220.00, 261.63, 329.63),
  (146.83, 220.00, 261.63, 329.63, 440.00),
  (98.00,  146.83, 196.00, 246.94, 329.63),
]
beat_sec = 0.5
chap_sec = dur / 4.0
for i in range(n):
  t = i / SR
  c = chords[int(t / 4.0) % len(chords)]
  pad_l = sum(0.036 * math.sin(2 * math.pi * f * t + 0.15 * math.sin(2 * math.pi * 0.22 * t + k)) for k, f in enumerate(c))
  pad_r = sum(0.036 * math.sin(2 * math.pi * (f * 1.0018) * t + 0.25 * math.cos(2 * math.pi * 0.19 * t + k)) for k, f in enumerate(c))
  bass = 0.085 * math.sin(2 * math.pi * (c[0] * 0.5) * t) * (0.7 + 0.3 * math.sin(2 * math.pi * 0.25 * t))
  b_idx = int(t / beat_sec)
  bt = t - b_idx * beat_sec
  arp_f = c[b_idx % 4] * 2.0
  arp = (0.042 * math.sin(2 * math.pi * arp_f * t) + 0.015 * math.sin(2 * math.pi * arp_f * 2.0 * t)) * math.exp(-bt * 5.2) * min(1.0, bt / 0.012)
  pan = 0.5 + 0.28 * math.sin(b_idx * 1.3)
  pulse = 0.065 * math.sin(2 * math.pi * (56 * bt + 1.1 * (1 - math.exp(-bt / 0.025)))) * math.exp(-bt * 14.0) if b_idx % 2 == 0 else 0.0
  ct = t % chap_sec
  chime = 0.055 * math.sin(2 * math.pi * 587.33 * t) * math.exp(-ct * 3.8) * min(1.0, ct / 0.015) if ct < 1.2 else 0.0
  env = min(1.0, t / 0.6, (dur - t) / 1.4)
  l = max(-0.92, min(0.92, (pad_l + bass + arp * (1.0 - pan) + pulse + chime) * env))
  r = max(-0.92, min(0.92, (pad_r + bass + arp * pan + pulse + chime) * env))
  out.append(int(l * 32767))
  out.append(int(r * 32767))
with wave.open(sys.argv[2], 'wb') as w:
  w.setnchannels(2)
  w.setsampwidth(2)
  w.setframerate(SR)
  w.writeframes(out.tobytes())
`;
  runChecked('python3', ['-c', py, String(durationSec), scoreWav]);

  if (voiceWav && existsSync(voiceWav)) {
    runChecked(FFMPEG, [
      '-y',
      '-v',
      'error',
      '-i',
      scoreWav,
      '-i',
      voiceWav,
      '-filter_complex',
      `[0:a]lowpass=f=6500,volume=0.48[bed];[1:a]apad,atrim=0:${durationSec},asplit=2[v_sc][v_mix];[bed][v_sc]sidechaincompress=threshold=0.025:ratio=5:attack=25:release=320:makeup=1[ducked];[ducked][v_mix]amix=inputs=2:normalize=0:duration=first,afade=t=out:st=${durationSec - 1.2}:d=1.1,loudnorm=I=-16:TP=-1.5:LRA=9[out]`,
      '-map',
      '[out]',
      '-t',
      String(durationSec),
      '-ar',
      '48000',
      '-ac',
      '2',
      mixedWav,
    ]);
  } else {
    runChecked(FFMPEG, [
      '-y',
      '-v',
      'error',
      '-i',
      scoreWav,
      '-af',
      'loudnorm=I=-16:TP=-1.5:LRA=9',
      '-t',
      String(durationSec),
      '-ar',
      '48000',
      '-ac',
      '2',
      mixedWav,
    ]);
  }
  return { mixedWav, durationSec };
}

function buildHtml(reel, durationSec) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; background: #06252E; overflow: hidden; }
  canvas { display: block; width: 1280px; height: 720px; }
</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
const REEL = ${JSON.stringify(reel)};
const TOTAL_DUR = ${Number(durationSec)};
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

function drawCover(img, x, y, w, h, zoom = 1, panX = 0, panY = 0) {
  if (!img) return;
  ctx.save();
  roundRect(x, y, w, h, 16);
  ctx.clip();
  const ir = img.width / img.height;
  const br = w / h;
  let dw = w * zoom;
  let dh = h * zoom;
  if (ir > br) {
    dh = h * zoom;
    dw = dh * ir;
  } else {
    dw = w * zoom;
    dh = dw / ir;
  }
  const dx = x + (w - dw) / 2 + panX;
  const dy = y + (h - dh) / 2 + panY;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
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

const assets = { host: null, beats: [] };

window.ready = (async () => {
  assets.host = await loadImg('/videos/posters/civic-host-anchor.jpg');
  for (const b of REEL.beats) {
    const still = await loadImg(b.media.stillUrl);
    const seq = [];
    for (const f of b.media.frames) {
      const im = await loadImg(f);
      if (im) seq.push(im);
    }
    assets.beats.push({ still, seq });
  }
})();

window.seek = (t) => {
  const W = 1280, H = 720;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#062630');
  bg.addColorStop(0.55, '#093B4A');
  bg.addColorStop(1, '#0D5C72');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(111, 217, 236, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < W; gx += 64) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
  }
  for (let gy = 40; gy < H; gy += 64) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
  }

  // Top broadcast header bar (non-overlapping)
  roundRect(28, 20, W - 56, 48, 12);
  ctx.fillStyle = 'rgba(8, 42, 51, 0.84)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(111, 217, 236, 0.24)';
  ctx.stroke();

  ctx.fillStyle = '#6FD9EC';
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText('UNITING THE PEOPLE · ' + REEL.chapter, 46, 49);

  ctx.fillStyle = '#F7EDD6';
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  const bw = ctx.measureText(REEL.badge).width;
  ctx.fillText(REEL.badge, W - 46 - bw, 49);

  // Left Pane: Human Civic Host Avatar (40% width)
  const lx = 28, ly = 84, lw = 472, lh = 516;
  const hostZoom = 1.03 + 0.04 * Math.sin(t * 0.35);
  const hostPanX = Math.sin(t * 0.5) * 6;
  drawCover(assets.host, lx, ly, lw, lh, hostZoom, hostPanX, 0);

  // Bottom gradient inside host frame for name badge only
  ctx.save();
  roundRect(lx, ly, lw, lh, 16);
  ctx.clip();
  const hg = ctx.createLinearGradient(0, ly + lh - 135, 0, ly + lh);
  hg.addColorStop(0, 'rgba(6, 32, 40, 0)');
  hg.addColorStop(1, 'rgba(6, 32, 40, 0.92)');
  ctx.fillStyle = hg;
  ctx.fillRect(lx, ly + lh - 135, lw, 135);
  ctx.restore();

  roundRect(lx, ly, lw, lh, 16);
  ctx.strokeStyle = 'rgba(111, 217, 236, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Live audio waveform bars beside host badge
  for (let bar = 0; bar < 18; bar++) {
    const amp = 6 + 16 * Math.abs(Math.sin(t * 8.4 + bar * 0.65)) * (0.55 + 0.45 * Math.cos(t * 3.1 - bar));
    const bx = lx + 22 + bar * 8;
    const by = ly + lh - 72 - amp / 2;
    ctx.fillStyle = bar % 3 === 0 ? '#6FD9EC' : '#17A6C8';
    roundRect(bx, by, 4.5, amp, 2);
    ctx.fill();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText(REEL.anchorLabel || 'Elena Vance · UtP Civic Briefing Desk', lx + 22, ly + lh - 38);
  ctx.fillStyle = '#BFEAF3';
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText('Neutral multi-source synthesis · Zero partisan spin', lx + 22, ly + lh - 18);

  // Right Pane: Split-Screen Fair-Use Clip & Primary Evidence Stage (58% width)
  const rx = 518, ry = 84, rw = 734, rh = 516;
  roundRect(rx, ry, rw, rh, 16);
  ctx.fillStyle = 'rgba(8, 36, 45, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(111, 217, 236, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const beatDur = TOTAL_DUR / REEL.beats.length;
  const bIdx = Math.min(REEL.beats.length - 1, Math.floor(t / beatDur));
  const localT = t - bIdx * beatDur;
  const beat = REEL.beats[bIdx];
  const media = assets.beats[bIdx] || { still: null, seq: [] };

  // Fair-use video excerpt window (top-right inside right stage)
  const vx = rx + 22, vy = ry + 20, vw = rw - 44, vh = 306;
  let frameImg = media.still;
  if (media.seq && media.seq.length > 0) {
    const fIdx = Math.floor(localT * 10) % media.seq.length;
    frameImg = media.seq[fIdx];
  }
  const clipZoom = media.seq && media.seq.length > 0 ? 1.01 : 1.04 + (localT / beatDur) * 0.06;
  drawCover(frameImg, vx, vy, vw, vh, clipZoom, (localT - 1.8) * 5, 0);

  roundRect(vx, vy, vw, vh, 16);
  ctx.strokeStyle = 'rgba(201, 149, 47, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Attribution pill on top-left of clip window
  roundRect(vx + 14, vy + 14, 340, 30, 15);
  ctx.fillStyle = 'rgba(6, 30, 38, 0.86)';
  ctx.fill();
  ctx.fillStyle = '#F7EDD6';
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText(beat.label, vx + 26, vy + 33);

  // Timestamp badge top-right of clip window
  const mw = ctx.measureText(beat.metric).width + 24;
  roundRect(vx + vw - mw - 14, vy + 14, mw, 30, 15);
  ctx.fillStyle = 'rgba(23, 166, 200, 0.92)';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(beat.metric, vx + vw - mw - 2, vy + 33);

  // Structured Evidence Card below clip (clean spatial separation — zero overlap!)
  const cx = rx + 22, cy = vy + vh + 16, cw = rw - 44, ch = 152;
  roundRect(cx, cy, cw, ch, 14);
  ctx.fillStyle = 'rgba(244, 248, 249, 0.97)';
  ctx.fill();

  ctx.fillStyle = '#0E7C96';
  ctx.font = '700 12px "SF Mono", Menlo, monospace';
  ctx.fillText('SOURCE RECORD · ' + beat.source, cx + 20, cy + 28);

  ctx.fillStyle = '#082A33';
  ctx.font = '800 21px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  const titleLines = wrapLines(REEL.title, cw - 40).slice(0, 1);
  ctx.fillText(titleLines[0] || REEL.title, cx + 20, cy + 58);

  ctx.fillStyle = '#2A4750';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  const detailLines = wrapLines(beat.detail, cw - 40).slice(0, 2);
  detailLines.forEach((ln, idx) => {
    ctx.fillText(ln, cx + 20, cy + 88 + idx * 22);
  });

  // 4-step beat progress pills inside evidence card footer
  for (let s = 0; s < REEL.beats.length; s++) {
    const px = cx + 20 + s * 164;
    const py = cy + ch - 18;
    roundRect(px, py, 152, 6, 3);
    ctx.fillStyle = s < bIdx ? '#17A6C8' : s === bIdx ? '#C9952F' : '#CCDADD';
    ctx.fill();
  }

  // Dedicated Bottom Kinetic Caption Bar (y=616..696, zero overlap with panes)
  roundRect(28, 616, W - 56, 78, 14);
  ctx.fillStyle = 'rgba(6, 28, 35, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(111, 217, 236, 0.26)';
  ctx.stroke();

  ctx.fillStyle = '#C9952F';
  ctx.font = '700 12px "SF Mono", Menlo, monospace';
  ctx.fillText('CAPTION ' + String(bIdx + 1).padStart(2, '0') + '/04', 48, 646);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
  ctx.fillText(beat.caption, 48, 676);

  // Global timeline progress bar at bottom of caption bar
  roundRect(48, 686, (W - 96) * Math.min(1, t / TOTAL_DUR), 3, 1.5);
  ctx.fillStyle = '#6FD9EC';
  ctx.fill();
};
</script>
</body>
</html>`;
}

async function main() {
  const repoRoot = process.cwd();
  const publicDir = join(repoRoot, 'public');
  const reelsOutDir = join(publicDir, 'videos', 'reels');
  const postersOutDir = join(publicDir, 'videos', 'posters');
  const workDir = join(tmpdir(), 'utp-hero-reels-build');
  const cacheDir = join(workDir, 'cache');
  await mkdir(reelsOutDir, { recursive: true });
  await mkdir(postersOutDir, { recursive: true });
  await mkdir(cacheDir, { recursive: true });

  const onlyId = process.argv.includes('--only')
    ? process.argv[process.argv.indexOf('--only') + 1]
    : null;
  const targets = onlyId ? REELS.filter((r) => r.id === onlyId) : REELS;
  if (targets.length === 0) {
    throw new Error(`No matching reel for --only ${onlyId}`);
  }

  for (const reel of targets) {
    for (const beat of reel.beats) {
      beat.media = await ensureFairUseMedia(cacheDir, beat.videoId, beat.clipSec);
    }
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
      const baseRoot = urlPath.startsWith('/cache/') ? workDir : publicDir;
      const target = resolve(baseRoot, '.' + urlPath);
      if (target !== baseRoot && !target.startsWith(baseRoot + sep)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const types = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
      };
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

    for (const reel of targets) {
      const { mixedWav: audioWav, durationSec } = await buildScoreAndVoice(workDir, reel);
      const frameCount = fps * durationSec;
      console.log(`Rendering ${reel.id} (${durationSec}s · ${frameCount} frames @ ${fps}fps)...`);
      activeHtml = buildHtml(reel, durationSec);
      const silentMp4 = join(workDir, `${reel.id}-silent.mp4`);
      const finalMp4 = join(reelsOutDir, `${reel.id}.mp4`);
      const posterJpg = join(postersOutDir, `${reel.id}.jpg`);

      const page = await browser.newPage({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      });
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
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
          '24',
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
          throw new Error(`Page error in ${reel.id}: ${pageErrors.join('; ')}`);
        }
        const jpgBuf = await page.screenshot({ type: 'jpeg', quality: 88 });
        if (i === 24) {
          await writeFile(posterJpg, jpgBuf);
        }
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
        '160k',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-t',
        String(durationSec),
        '-movflags',
        '+faststart',
        finalMp4,
      ]);

      const probeRaw = runChecked(FFPROBE, [
        '-v',
        'error',
        '-show_streams',
        '-show_format',
        '-of',
        'json',
        finalMp4,
      ]).stdout;
      const meta = JSON.parse(probeRaw);
      const vStream = meta.streams.find((s) => s.codec_type === 'video');
      const aStream = meta.streams.find((s) => s.codec_type === 'audio');
      const fileStat = await stat(finalMp4);
      console.log(
        `Verified ${reel.id}: ${vStream.width}x${vStream.height}, dur=${Number(meta.format.duration).toFixed(2)}s, audio=${Boolean(aStream)}, size=${(fileStat.size / 1024).toFixed(0)}KB`,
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
