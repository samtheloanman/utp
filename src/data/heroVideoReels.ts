export type ReelId =
  | 'reel-01-how-it-works'
  | 'reel-02-ai-compute-grid'
  | 'reel-03-ukraine-russia-security'
  | 'reel-04-middle-east-iaea'
  | 'reel-05-multipolar-economy';

export interface FairUseSourceClip {
  outlet: string;
  showOrHost: string;
  outletKind: 'podcaster' | 'independent_news' | 'public_record';
  videoId: string;
  title: string;
  publishedDate: string;
  startSec: number;
  endSec: number;
  claimSummary: string;
}

export interface HeroReelSpec {
  id: ReelId;
  chapterNumber: string;
  shortTab: string;
  eyebrow: string;
  headline: string;
  deck: string;
  videoSrc: string;
  posterSrc: string;
  durationSec: number;
  hostName: string;
  hostRole: string;
  fairUseNotice: string;
  topicHref: string;
  topicCtaLabel: string;
  captions: Array<{ startSec: number; endSec: number; text: string }>;
  sourceClips: FairUseSourceClip[];
}

export const HERO_VIDEO_REELS: readonly HeroReelSpec[] = [
  {
    id: 'reel-01-how-it-works',
    chapterNumber: '01',
    shortTab: 'How UtP Works',
    eyebrow: 'Platform Walkthrough · Zero-Spin Civic Briefing',
    headline: 'Compare all independent sides, verify primary records, and vote by cohort',
    deck: 'Every topic pairs opposing independent reporting with primary legislative filings, three voter perspectives, and verifiable tally receipts.',
    videoSrc: '/videos/reels/reel-01-how-it-works.mp4',
    posterSrc: '/videos/posters/reel-01-how-it-works.jpg',
    durationSec: 15,
    hostName: 'Elena Vance',
    hostRole: 'UtP Civic Briefing Host (AI Studio)',
    fairUseNotice: 'Original UtP Platform Walkthrough · Public Legislative & Civic Record Synthesis',
    topicHref: '/news',
    topicCtaLabel: 'Explore Independent News Desk',
    captions: [
      { startSec: 0, endSec: 3.7, text: 'Step 1: Compare independent outlets across every lens.' },
      { startSec: 3.7, endSec: 7.5, text: 'Step 2: Separate primary facts from editorial opinion.' },
      { startSec: 7.5, endSec: 11.2, text: 'Step 3: Vote across Global, In-Country, and Diaspora cohorts.' },
      { startSec: 11.2, endSec: 15, text: 'Step 4: Audit cited debates across 2,000 historical & modern minds.' },
    ],
    sourceClips: [
      {
        outlet: 'Lex Fridman Podcast',
        showOrHost: 'Lex Fridman #507',
        outletKind: 'podcaster',
        videoId: 'Ghu6Od2nCuA',
        title: 'AI Agents, Verification & the Future of Open Systems',
        publishedDate: '2026-12-20',
        startSec: 120,
        endSec: 145,
        claimSummary: 'Examines how transparent verification replaces black-box algorithmic feeds.',
      },
      {
        outlet: 'Breaking Points',
        showOrHost: 'Krystal & Saagar',
        outletKind: 'independent_news',
        videoId: 'qXaP3Y64IGI',
        title: 'Independent Media Audit on AI & Institutional Trust',
        publishedDate: '2026-12-23',
        startSec: 45,
        endSec: 72,
        claimSummary: 'Contrasts populist labor concerns against rapid frontier deployment.',
      },
    ],
  },
  {
    id: 'reel-02-ai-compute-grid',
    chapterNumber: '02',
    shortTab: 'AI & Power Grid',
    eyebrow: 'Last 30 Days · Frontier Compute vs. Baseload Power',
    headline: 'Who pays when gigawatt AI data centers compete for residential electricity?',
    deck: 'Comparing frontier AI researchers, open-source builders, and utility ratepayer audits on nuclear baseload and grid interconnection.',
    videoSrc: '/videos/reels/reel-02-ai-compute-grid.mp4',
    posterSrc: '/videos/posters/reel-02-ai-compute-grid.jpg',
    durationSec: 15,
    hostName: 'Elena Vance',
    hostRole: 'UtP Civic Briefing Host (AI Studio)',
    fairUseNotice: '17 U.S.C. § 107 Fair-Use Transformative Civic Commentary · Timestamped Primary Attribution',
    topicHref: '/minds?topic=ai-grid',
    topicCtaLabel: 'Simulate Tesla vs. Modern Grid Experts',
    captions: [
      { startSec: 0, endSec: 3.8, text: 'Hyperscale AI clusters now request multi-gigawatt grid interconnects.' },
      { startSec: 3.8, endSec: 7.6, text: 'Dwarkesh Patel, Terence Tao & Lex Fridman examine reasoning scale.' },
      { startSec: 7.6, endSec: 11.4, text: 'All-In & Breaking Points debate ratepayer tariffs vs. behind-the-meter nuclear.' },
      { startSec: 11.4, endSec: 15, text: 'Cast your cohort vote on dedicated clean baseload mandates.' },
    ],
    sourceClips: [
      {
        outlet: 'Dwarkesh Podcast',
        showOrHost: 'Dwarkesh Patel w/ Terence Tao',
        outletKind: 'podcaster',
        videoId: 'Nm6s_3kwdZw',
        title: 'How AI Solved 50 Hard Math Problems — Terence Tao',
        publishedDate: '2026-12-23',
        startSec: 90,
        endSec: 118,
        claimSummary: 'Verifies where formal proof assistants pair with frontier reasoning models.',
      },
      {
        outlet: 'All-In Podcast',
        showOrHost: 'Chamath, Jason, Sacks & Friedberg',
        outletKind: 'podcaster',
        videoId: 'QPk9k1xeJcs',
        title: 'Why Compute & Energy Bottlenecks Define the Next Decade of AI',
        publishedDate: '2026-12-19',
        startSec: 60,
        endSec: 88,
        claimSummary: 'Tracks capital expenditure, open-weight competition, and power generation.',
      },
      {
        outlet: 'Lex Fridman Podcast',
        showOrHost: 'Lex Fridman #506',
        outletKind: 'podcaster',
        videoId: '69lmLakvDdE',
        title: 'Superintelligent AI Safety & Civilization Governance',
        publishedDate: '2026-12-01',
        startSec: 180,
        endSec: 206,
        claimSummary: 'Weighs catastrophic risk guardrails against open scientific verification.',
      },
    ],
  },
  {
    id: 'reel-03-ukraine-russia-security',
    chapterNumber: '03',
    shortTab: 'Ukraine · Russia',
    eyebrow: 'Last 30 Days · Ceasefire Lines & Frozen-Asset Audits',
    headline: 'Security guarantees, drone attrition, and $300B sovereign asset rules',
    deck: 'Correlating longform battlefield analysis, European bond-clearing risk warnings, and displaced diaspora reconstruction priorities.',
    videoSrc: '/videos/reels/reel-03-ukraine-russia-security.mp4',
    posterSrc: '/videos/posters/reel-03-ukraine-russia-security.jpg',
    durationSec: 15,
    hostName: 'Elena Vance',
    hostRole: 'UtP Civic Briefing Host (AI Studio)',
    fairUseNotice: '17 U.S.C. § 107 Fair-Use Transformative Civic Commentary · Multi-Region Attribution',
    topicHref: '/minds?topic=ceasefire-architecture',
    topicCtaLabel: 'Open Multi-Side Security Brief',
    captions: [
      { startSec: 0, endSec: 3.8, text: 'Drone warfare and artillery logistics reshape ceasefire negotiations.' },
      { startSec: 3.8, endSec: 7.6, text: 'Lex Fridman #504 & CaspianReport map attrition and force posture.' },
      { startSec: 7.6, endSec: 11.4, text: 'UnHerd Econoclasts examine Euroclear sovereign reserve precedent.' },
      { startSec: 11.4, endSec: 15, text: 'Compare In-Country, Global, and Displaced Diaspora ballot tallies.' },
    ],
    sourceClips: [
      {
        outlet: 'Lex Fridman Podcast',
        showOrHost: 'Lex Fridman #504',
        outletKind: 'podcaster',
        videoId: '2hJkprFnzhY',
        title: 'Russia-Ukraine War: Drones, Diplomacy & Future of Warfare',
        publishedDate: '2026-11-10',
        startSec: 210,
        endSec: 238,
        claimSummary: 'Reviews autonomous FPV drone production and ceasefire verification lines.',
      },
      {
        outlet: 'UnHerd',
        showOrHost: 'The Econoclasts (Varoufakis & Munchau)',
        outletKind: 'independent_news',
        videoId: 'eiaEoUdmWA0',
        title: 'European Sovereign Clearing & War Financing Architecture',
        publishedDate: '2026-12-16',
        startSec: 75,
        endSec: 102,
        claimSummary: 'Analyzes Eurozone fiscal strain and frozen reserve legal mechanics.',
      },
      {
        outlet: 'CaspianReport',
        showOrHost: 'Shirvan Neftchi',
        outletKind: 'independent_news',
        videoId: 'YyrA8VNj71I',
        title: 'Strategic Force Commitments & Cross-Theater Geopolitics',
        publishedDate: '2026-12-16',
        startSec: 50,
        endSec: 78,
        claimSummary: 'Maps how external theater deployments connect to frontline manpower.',
      },
    ],
  },
  {
    id: 'reel-04-middle-east-iaea',
    chapterNumber: '04',
    shortTab: 'Middle East · IAEA',
    eyebrow: 'Last 30 Days · Ceasefire Monitoring, Aid Audits & Nuclear Inspections',
    headline: 'Palestine, Israel, and Iran: inspected corridors vs. escalation risks',
    deck: 'Side-by-side factual claims from regional independent outlets, congressional oversight hearings, and IAEA inspection protocols.',
    videoSrc: '/videos/reels/reel-04-middle-east-iaea.mp4',
    posterSrc: '/videos/posters/reel-04-middle-east-iaea.jpg',
    durationSec: 15,
    hostName: 'Elena Vance',
    hostRole: 'UtP Civic Briefing Host (AI Studio)',
    fairUseNotice: '17 U.S.C. § 107 Fair-Use Transformative Civic Commentary · Cross-Spectrum Regional Sources',
    topicHref: '/minds?topic=nonviolent-verification',
    topicCtaLabel: 'Compare Regional Peace Frameworks',
    captions: [
      { startSec: 0, endSec: 3.8, text: 'Oversight hearings and regional desks track deterrence vs. diplomacy.' },
      { startSec: 3.8, endSec: 7.6, text: 'Firstpost covers Senate war-powers questioning and South Asia diplomacy.' },
      { startSec: 7.6, endSec: 11.4, text: 'Independent Israeli, Palestinian & Iranian desks audit humanitarian delivery.' },
      { startSec: 11.4, endSec: 15, text: 'Inspect verified treaty texts and vote on monitored ceasefire terms.' },
    ],
    sourceClips: [
      {
        outlet: 'Firstpost',
        showOrHost: 'Firstpost Global Desk',
        outletKind: 'independent_news',
        videoId: 'AEL50aJ5jVs',
        title: 'Congressional Oversight Hearing on US-Iran Deterrence Strategy',
        publishedDate: '2026-12-26',
        startSec: 35,
        endSec: 63,
        claimSummary: 'Documents legislative questioning over military authorization and diplomacy.',
      },
      {
        outlet: 'Firstpost',
        showOrHost: 'Firstpost Diplomatic Live',
        outletKind: 'independent_news',
        videoId: 'KuqYKyoXY60',
        title: 'Back-Channel Regional Diplomacy & De-escalation Talks',
        publishedDate: '2026-12-26',
        startSec: 40,
        endSec: 68,
        claimSummary: 'Tracks bilateral back-channel negotiations across South and West Asia.',
      },
    ],
  },
  {
    id: 'reel-05-multipolar-economy',
    chapterNumber: '05',
    shortTab: 'Debt & Trade',
    eyebrow: 'Last 30 Days · Cost of Living, Sovereign Debt & Multipolar Trade',
    headline: 'Tariffs, industrial competition, and household purchasing power',
    deck: 'Correlating macroeconomic debates across USA, China, India, and Europe on debt service, supply chains, and antitrust enforcement.',
    videoSrc: '/videos/reels/reel-05-multipolar-economy.mp4',
    posterSrc: '/videos/posters/reel-05-multipolar-economy.jpg',
    durationSec: 15,
    hostName: 'Elena Vance',
    hostRole: 'UtP Civic Briefing Host (AI Studio)',
    fairUseNotice: '17 U.S.C. § 107 Fair-Use Transformative Civic Commentary · Multi-Lateral Economic Data',
    topicHref: '/minds?topic=sovereign-debt-trade',
    topicCtaLabel: 'Debate Keynes, Hayek & Modern Economists',
    captions: [
      { startSec: 0, endSec: 3.8, text: 'Sovereign debt service and industrial tariffs reshape household prices.' },
      { startSec: 3.8, endSec: 7.6, text: 'UnHerd, All-In & ReasonTV debate market concentration vs. regulation.' },
      { startSec: 7.6, endSec: 11.4, text: 'CaspianReport tracks Pacific & Eurasian supply-chain realignments.' },
      { startSec: 11.4, endSec: 15, text: 'Review primary budget filings and compare policy trade-offs.' },
    ],
    sourceClips: [
      {
        outlet: 'UnHerd',
        showOrHost: 'The Econoclasts',
        outletKind: 'independent_news',
        videoId: 'k8gPSUDZPVA',
        title: 'Automation, Labor Productivity & Sovereign Fiscal Policy',
        publishedDate: '2026-12-22',
        startSec: 95,
        endSec: 122,
        claimSummary: 'Evaluates productivity distribution and industrial investment deficits.',
      },
      {
        outlet: 'All-In Podcast',
        showOrHost: 'All-In Economic Panel',
        outletKind: 'podcaster',
        videoId: 'jvAgmpuIq24',
        title: 'Market Concentration, Regulatory Capture & Consumer Costs',
        publishedDate: '2026-12-20',
        startSec: 55,
        endSec: 82,
        claimSummary: 'Debates antitrust competition versus municipal delivery regulation.',
      },
      {
        outlet: 'CaspianReport',
        showOrHost: 'Shirvan Neftchi',
        outletKind: 'independent_news',
        videoId: 'JSLF-tfypsc',
        title: 'China Institutional Restructuring & Pacific Strategic Posture',
        publishedDate: '2026-12-25',
        startSec: 65,
        endSec: 92,
        claimSummary: 'Examines command restructuring and Pacific maritime supply corridors.',
      },
    ],
  },
] as const;

export function buildPrivacyEnhancedEmbedUrl(clip: FairUseSourceClip): string {
  const start = Math.max(0, Math.floor(clip.startSec));
  const end = Math.max(start + 5, Math.floor(clip.endSec));
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(clip.videoId)}?start=${start}&end=${end}&rel=0&modestbranding=1`;
}
