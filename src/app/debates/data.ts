export type DebateSide = 'for' | 'against' | 'synthesis';

export interface CuratedTalk {
  id: string;
  topic: 'AI Governance' | 'Cost of Living' | 'Global Conflicts';
  side: DebateSide;
  sideLabel: string;
  title: string;
  speaker: string;
  affiliation: string;
  venue: string;
  duration: string;
  summary: string;
  watchUrl: string;
  explainerHref: string;
  ballotHref: string;
  ballotLabel: string;
}

export const CURATED_TALKS: readonly CuratedTalk[] = [
  {
    id: 'ai-mandatory-audits',
    topic: 'AI Governance',
    side: 'for',
    sideLabel: 'For · Mandatory Safety Audits',
    title: 'Why Frontier AI Needs Independent Pre-Deployment Evaluation',
    speaker: 'Yoshua Bengio',
    affiliation: 'Mila — Quebec AI Institute',
    venue: 'Public Policy Forum',
    duration: '18 min',
    summary:
      'Makes the case for binding third-party safety evaluations and international compute governance before releasing frontier-scale models.',
    watchUrl: 'https://www.youtube.com/results?search_query=Yoshua+Bengio+AI+safety+governance+talk',
    explainerHref: '/learn/ai',
    ballotHref: '/',
    ballotLabel: 'Vote on AI Governance ballots',
  },
  {
    id: 'ai-open-innovation',
    topic: 'AI Governance',
    side: 'against',
    sideLabel: 'Against · Restrictive Licensing',
    title: 'Open-Weight AI and the Risk of Regulatory Capture',
    speaker: 'Yann LeCun',
    affiliation: 'NYU & Open Research Community',
    venue: 'University Lecture',
    duration: '22 min',
    summary:
      'Argues that heavy pre-release licensing entrenches a handful of labs and slows transparent, peer-reviewed scientific progress.',
    watchUrl: 'https://www.youtube.com/results?search_query=Yann+LeCun+open+source+AI+regulation+talk',
    explainerHref: '/learn/ai',
    ballotHref: '/',
    ballotLabel: 'Vote on AI Governance ballots',
  },
  {
    id: 'housing-supply-reform',
    topic: 'Cost of Living',
    side: 'for',
    sideLabel: 'For · Supply & Zoning Reform',
    title: 'How Allowing More Homes Lowers Rents Across Income Tiers',
    speaker: 'Jenny Schuetz',
    affiliation: 'Brookings Metro',
    venue: 'Civic Policy Briefing',
    duration: '16 min',
    summary:
      'Reviews empirical evidence from cities that legalized multifamily housing near transit and streamlined permitting.',
    watchUrl: 'https://www.youtube.com/results?search_query=Jenny+Schuetz+housing+supply+zoning+reform',
    explainerHref: '/learn/cost-of-living',
    ballotHref: '/',
    ballotLabel: 'Vote on Cost of Living ballots',
  },
  {
    id: 'housing-tenant-protections',
    topic: 'Cost of Living',
    side: 'against',
    sideLabel: 'For · Immediate Tenant Guardrails',
    title: 'Why Market Supply Alone Takes Too Long for Working Families',
    speaker: 'Matthew Desmond',
    affiliation: 'Princeton Eviction Lab',
    venue: 'Public Lecture',
    duration: '20 min',
    summary:
      'Examines how eviction, rent spikes, and concentrated poverty require direct tenant protections alongside long-term construction.',
    watchUrl: 'https://www.youtube.com/results?search_query=Matthew+Desmond+housing+affordability+lecture',
    explainerHref: '/learn/cost-of-living',
    ballotHref: '/',
    ballotLabel: 'Vote on Cost of Living ballots',
  },
  {
    id: 'conflicts-deterrence',
    topic: 'Global Conflicts',
    side: 'for',
    sideLabel: 'For · Deterrence & Alliances',
    title: 'Credible Deterrence and Upholding the UN Charter',
    speaker: 'Fiona Hill',
    affiliation: 'Brookings Institution',
    venue: 'Foreign Policy Forum',
    duration: '24 min',
    summary:
      'Explains why collective security commitments and accountability for border violations matter for preventing wider regional war.',
    watchUrl: 'https://www.youtube.com/results?search_query=Fiona+Hill+deterrence+international+order+talk',
    explainerHref: '/learn/wars',
    ballotHref: '/',
    ballotLabel: 'Vote on Peace & Security ballots',
  },
  {
    id: 'conflicts-diplomacy',
    topic: 'Global Conflicts',
    side: 'against',
    sideLabel: 'For · Diplomatic Off-Ramps',
    title: 'Negotiating Ceasefires and Humanitarian Corridors Under Fire',
    speaker: 'Jeffrey Sachs',
    affiliation: 'Columbia University',
    venue: 'International Peace Symposium',
    duration: '19 min',
    summary:
      'Argues for sustained diplomatic channels, ceasefire verification, and multilateral mediation to halt civilian casualties.',
    watchUrl: 'https://www.youtube.com/results?search_query=multilateral+diplomacy+ceasefire+mediation+talk',
    explainerHref: '/learn/wars',
    ballotHref: '/',
    ballotLabel: 'Vote on Peace & Security ballots',
  },
] as const;
