import {
  getMindBySlug,
  MANDATORY_SIMULATION_DISCLOSURE,
  MindProfile,
} from './catalog';

export interface DebateTopicPreset {
  id: string;
  title: string;
  question: string;
  primaryRecordAnchor: string;
  suggestedSlugs: readonly string[];
}

export const DEBATE_TOPICS: readonly DebateTopicPreset[] = [
  {
    id: 'ai-grid',
    title: 'AI Compute vs. Clean Baseload Electricity',
    question:
      'How should gigawatt-scale AI compute expansion be governed so scientific breakthroughs accelerate without shifting grid upgrade tariffs onto residential households?',
    primaryRecordAnchor: 'FERC Docket AD24-7 · IEA Electricity Grids Report · Open Formal Verification Benchmarks',
    suggestedSlugs: ['nikola-tesla', 'terence-tao', 'vaclav-smil', 'daron-acemoglu'],
  },
  {
    id: 'ceasefire-architecture',
    title: 'Ceasefire Verification & Sovereign Reserve Law',
    question:
      'What institutional safeguards make armistice lines durable while preserving international treaty and sovereign-clearing predictability?',
    primaryRecordAnchor: 'Geneva Conventions · UN Charter Art. 33 · Euroclear Depository Legal Filings',
    suggestedSlugs: ['nelson-mandela', 'thomas-schelling', 'fiona-hill', 'yanis-varoufakis'],
  },
  {
    id: 'nonviolent-verification',
    title: 'Humanitarian Corridors, Civil Dignity & Nuclear Safeguards',
    question:
      'How can verifiable technical inspections and audited civilian protection replace escalatory retaliation cycles?',
    primaryRecordAnchor: 'IAEA INFCIRC/153 Safeguards · Fourth Geneva Convention · Truth Commission Archives',
    suggestedSlugs: ['mahatma-gandhi', 'andrei-sakharov', 'elinor-ostrom', 'amartya-sen'],
  },
  {
    id: 'sovereign-debt-trade',
    title: 'Sovereign Debt Service, Tariffs & Purchasing Power',
    question:
      'When public debt interest and strategic industrial tariffs rise simultaneously, which fiscal and monetary rules best protect household living standards?',
    primaryRecordAnchor: 'IMF Fiscal Monitor · BIS Annual Economic Report · WTO Tariff Pass-Through Series',
    suggestedSlugs: ['john-maynard-keynes', 'friedrich-hayek', 'ibn-khaldun', 'claudia-goldin'],
  },
  {
    id: 'open-science-bio',
    title: 'Open Scientific Verification vs. Dual-Use Safety Guardrails',
    question:
      'Where should societies draw the boundary between open-weight scientific reproducibility and safety screening for frontier AI and biotechnology?',
    primaryRecordAnchor: '1975 Asilomar Recombinant DNA Summary · Bermuda Principles · NIST AI Risk Framework',
    suggestedSlugs: ['marie-curie', 'alan-turing', 'jennifer-doudna', 'yoshua-bengio'],
  },
] as const;

export interface DebateTurn {
  mindSlug: string;
  mindName: string;
  eraLabel: string;
  domain: string;
  citedWork: string;
  argument: string;
}

export interface DebateRound {
  roundNumber: number;
  roundTitle: string;
  turns: DebateTurn[];
}

export interface SimulatedDebateResult {
  topic: DebateTopicPreset;
  customPrompt?: string;
  participants: MindProfile[];
  disclosure: string;
  rounds: DebateRound[];
  correlatedCommonGround: string;
}

/**
 * No sourced quotations are stored, and the roster does not record who is living.
 * So nobody is given an argument: each turn names their published work and says no position is on file.
 */
function unavailablePosition(mind: MindProfile): string {
  return `No sourced position from ${mind.name} on this question is on file. Published work on record: ${mind.publishedAnchor}.`;
}

export function simulateCitedDebate(input: {
  topicId?: string;
  customQuestion?: string;
  mindSlugs: string[];
}): SimulatedDebateResult {
  const preset =
    DEBATE_TOPICS.find((t) => t.id === input.topicId) ?? DEBATE_TOPICS[0];

  const uniqueSlugs = Array.from(new Set(input.mindSlugs.map((s) => s.trim()).filter(Boolean)));
  const resolved: MindProfile[] = [];
  for (const slug of uniqueSlugs.slice(0, 4)) {
    const found = getMindBySlug(slug);
    if (found) resolved.push(found);
  }

  if (resolved.length < 2) {
    for (const fallbackSlug of preset.suggestedSlugs) {
      if (resolved.length >= 2) break;
      const found = getMindBySlug(fallbackSlug);
      if (found && !resolved.some((m) => m.slug === found.slug)) {
        resolved.push(found);
      }
    }
  }

  const effectiveQuestion = input.customQuestion?.trim()
    ? input.customQuestion.trim()
    : preset.question;

  const turns: DebateTurn[] = resolved.map((mind) => ({
    mindSlug: mind.slug,
    mindName: mind.name,
    eraLabel: mind.era === 'historical_1000' ? 'Historical 1,000' : 'Contemporary 1,000',
    domain: mind.domain,
    citedWork: mind.publishedAnchor,
    argument: unavailablePosition(mind),
  }));

  return {
    topic: {
      ...preset,
      question: effectiveQuestion,
    },
    customPrompt: input.customQuestion?.trim() || undefined,
    participants: resolved,
    disclosure: MANDATORY_SIMULATION_DISCLOSURE,
    rounds: [{ roundNumber: 1, roundTitle: 'Round 1 · Published Work on Record', turns }],
    correlatedCommonGround: 'None stated. No sourced positions are on file to compare.',
  };
}
