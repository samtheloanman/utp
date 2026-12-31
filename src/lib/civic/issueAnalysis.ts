import type { Issue } from '@/lib/data';

export interface IssueSourceLink {
  name: string;
  meta: string;
  url: string;
  ico?: string;
  health?: string;
}

export interface BiasCheck {
  framing: string;
  neutralSummary: string;
  watchouts: string[];
}

export interface IssueAnalysisArg {
  t: string;
  cite: string;
  url?: string;
}

export interface IssueAnalysis {
  summary: string;
  keyPoints: string[];
  biasCheck: BiasCheck;
  argsFor: IssueAnalysisArg[];
  argsAgainst: IssueAnalysisArg[];
  sources: IssueSourceLink[];
  confidence: number;
  generatedAt?: string;
  isSeeded?: boolean;
}

interface SeededExtension {
  summary: string;
  keyPoints: string[];
  biasCheck: BiasCheck;
  sources: IssueSourceLink[];
}

export const SEEDED_ISSUE_ANALYSIS: Record<string, SeededExtension> = {
  'global-plastics': {
    summary:
      'UN member states are negotiating the first legally binding international treaty on plastic pollution. The central fault line is whether the treaty imposes upstream caps on virgin plastic polymer production or focuses strictly on downstream waste collection, recycling, and product design.',
    keyPoints: [
      'A 40% reduction in new plastic production by 2035 would require binding national supply-side targets.',
      'Global mechanical recycling rates remain near 9% despite decades of voluntary industry pledges.',
      'Exemptions for medical, sterile food-safety, and essential infrastructure plastics are under active negotiation.',
    ],
    biasCheck: {
      framing: 'Policy trade-off framing (environmental precaution vs. supply-chain cost)',
      neutralSummary:
        'The question specifies a concrete 40% target by 2035, which reflects the High Ambition Coalition proposal rather than waste-only alternatives.',
      watchouts: [
        'Pro-cap framing often emphasizes microplastic health risks without quantifying packaging cost pass-through.',
        'Anti-cap framing often highlights recycling potential while omitting historical 9% recovery ceilings.',
      ],
    },
    sources: [
      {
        name: 'UN Environment Programme — INC Plastics Treaty',
        meta: 'Treaty drafts · Public domain',
        url: 'https://www.unep.org/inc-plastic-pollution',
        ico: 'globe',
        health: 'Healthy',
      },
      {
        name: 'OECD Global Plastics Outlook',
        meta: 'Dataset · CC BY 4.0',
        url: 'https://www.oecd.org/en/topics/plastics.html',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'global-ai-body': {
    summary:
      'Proposals modeled on the IAEA or ICAO would establish an international oversight body capable of auditing frontier AI training runs, setting compute thresholds, and coordinating incident response across borders.',
    keyPoints: [
      'Binding authority requires sovereign states to cede partial regulatory jurisdiction over domestic AI labs.',
      'Verification relies on tracking specialized semiconductor supply chains and large-scale data center compute.',
      'Open-weight model developers warn that licensing regimes could entrench a small number of incumbent labs.',
    ],
    biasCheck: {
      framing: 'Institutional governance framing (global safety vs. innovation sovereignty)',
      neutralSummary:
        'Using the phrase "binding authority" distinguishes this proposal from voluntary summits like Bletchley or Seoul.',
      watchouts: [
        'Safety-first arguments may overstate near-term catastrophic risk to justify strict compute controls.',
        'Competitiveness arguments may understate cross-border biosecurity and cyber-offense spillovers.',
      ],
    },
    sources: [
      {
        name: 'UN AI Advisory Body — Governing AI for Humanity',
        meta: 'Final Report · Public domain',
        url: 'https://www.un.org/en/ai-advisory-body',
        ico: 'globe',
        health: 'Healthy',
      },
      {
        name: 'OECD AI Policy Observatory',
        meta: 'Policy tracker · CC BY 4.0',
        url: 'https://oecd.ai/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'global-water': {
    summary:
      'While the UN General Assembly recognized clean water and sanitation as a human right in 2010, it lacks binding enforcement. Elevating it to an enforceable right would create legal remedies and financing obligations for underserved populations.',
    keyPoints: [
      'Over 2 billion people currently lack safely managed drinking water services worldwide.',
      'Enforceability raises questions about municipal privatization, agricultural water rights, and sovereign debt.',
      'International tribunals would need clear minimum-flow and affordability standards.',
    ],
    biasCheck: {
      framing: 'Rights-based framing (universal entitlement vs. fiscal/legal feasibility)',
      neutralSummary:
        'The word "enforceable" shifts the debate from moral consensus to concrete legal and budgetary obligations.',
      watchouts: [
        'Advocacy summaries sometimes treat legal recognition as equivalent to immediate infrastructure funding.',
        'Fiscal critiques may overlook long-term public health savings from reduced waterborne disease.',
      ],
    },
    sources: [
      {
        name: 'UN-Water — Human Right to Water and Sanitation',
        meta: 'UN Resolution 64/292 · Public domain',
        url: 'https://www.unwater.org/water-facts/human-rights-water-and-sanitation',
        ico: 'globe',
        health: 'Healthy',
      },
      {
        name: 'WHO/UNICEF Joint Monitoring Programme',
        meta: 'Global WASH data · Public domain',
        url: 'https://washdata.org/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'natl-insulin': {
    summary:
      'Federal legislation would extend the $35 monthly out-of-pocket insulin cap—currently enacted for Medicare beneficiaries under the Inflation Reduction Act—to patients with commercial insurance and the uninsured.',
    keyPoints: [
      'Roughly 8.4 million Americans rely on insulin; rationing due to cost leads to preventable hospitalizations.',
      'Out-of-pocket caps shift costs from patients to insurers and employers unless list prices also fall.',
      'Major manufacturers have voluntarily lowered some list prices, but coverage gaps remain for newer formulations.',
    ],
    biasCheck: {
      framing: 'Consumer affordability framing (patient access vs. premium/R&D spillover)',
      neutralSummary:
        'Citing the $35 cap mirrors existing Medicare law and focuses on patient out-of-pocket cost rather than manufacturer list price.',
      watchouts: [
        'Pro-cap messaging may imply total healthcare spending drops automatically rather than shifting to premiums.',
        'Opposition messaging may overstate R&D impact on older, off-patent insulin molecules.',
      ],
    },
    sources: [
      {
        name: 'Congress.gov — Insulin Pricing Legislation',
        meta: 'Federal legislative archive · Public domain',
        url: 'https://www.congress.gov/search?q=%7B%22source%22%3A%22legislation%22%2C%22search%22%3A%22insulin+35%22%7D',
        ico: 'doc',
        health: 'Healthy',
      },
      {
        name: 'KFF — Insulin Out-of-Pocket Costs Analysis',
        meta: 'Health policy research · Independent',
        url: 'https://www.kff.org/medicare/issue-brief/insulin-out-of-pocket-costs-in-medicare-part-d/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'natl-fourday': {
    summary:
      'Lowering the statutory standard work week from 40 to 32 hours without reducing weekly pay would require overtime pay after 32 hours for non-exempt workers, reshaping labor costs and scheduling across sectors.',
    keyPoints: [
      'Pilot programs in the UK and Iceland reported lower burnout and steady output in knowledge-work firms.',
      'Continuous-coverage sectors (hospitals, transit, manufacturing, retail) face direct headcount cost increases.',
      'Transition proposals typically phase the threshold down over 3–5 years with small-business exemptions.',
    ],
    biasCheck: {
      framing: 'Labor-standard framing (worker well-being vs. sector-wide labor cost)',
      neutralSummary:
        'Specifying "with no loss of pay" clarifies the core economic trade-off: a 25% hourly wage increase unless productivity rises proportionally.',
      watchouts: [
        'Pilot studies often self-select white-collar companies and may not generalize to shift-based industries.',
        'Cost critiques sometimes ignore retention and absenteeism savings.',
      ],
    },
    sources: [
      {
        name: 'U.S. Bureau of Labor Statistics — Hours & Earnings',
        meta: 'Federal labor statistics · Public domain',
        url: 'https://www.bls.gov/ces/',
        ico: 'chart',
        health: 'Healthy',
      },
      {
        name: '4 Day Week Global — UK Pilot Evaluation',
        meta: 'Field study · Research report',
        url: 'https://www.4dayweek.com/uk-pilot-results',
        ico: 'doc',
        health: 'Healthy',
      },
    ],
  },
  'natl-eafc': {
    summary:
      'The East African Community (EAC) Monetary Union Protocol aims to introduce a single regional currency across member states by 2030, conditional on macroeconomic convergence criteria for inflation, deficits, and reserves.',
    keyPoints: [
      'A single currency lowers cross-border trade friction and FX conversion costs across East Africa.',
      'Member states surrender independent monetary policy and exchange-rate adjustment during asymmetric shocks.',
      'Most EAC members have struggled to meet the fiscal deficit and inflation convergence benchmarks simultaneously.',
    ],
    biasCheck: {
      framing: 'Regional integration framing (trade efficiency vs. monetary sovereignty)',
      neutralSummary:
        'Frames the decision around Kenya’s ratification of the 2030 roadmap, highlighting sovereign economic alignment.',
      watchouts: [
        'Integration advocates may compare to the Eurozone without addressing fiscal-transfer gaps.',
        'Skeptics may focus solely on short-term deficit misses rather than long-term intra-African trade growth.',
      ],
    },
    sources: [
      {
        name: 'East African Community — Monetary Union',
        meta: 'Official treaty portal · Public',
        url: 'https://www.eac.int/monetary-union',
        ico: 'globe',
        health: 'Healthy',
      },
      {
        name: 'Central Bank of Kenya — Monetary Policy',
        meta: 'Central bank publications · Public',
        url: 'https://www.centralbank.go.ke/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'reg-plastics-eu': {
    summary:
      'Under the EU Packaging and Packaging Waste Regulation (PPWR), single-use plastic packaging for unprocessed fresh fruit and vegetables under 1.5 kg faces a block-wide phase-out by 2028–2030, with limited exemptions.',
    keyPoints: [
      'France and Spain already enforce national produce-packaging bans with exemptions for delicate berries.',
      'Retailers must redesign supply chains for loose produce, paper, or reusable crates.',
      'Debate centers on whether reduced plastic waste outweighs potential increases in produce spoilage.',
    ],
    biasCheck: {
      framing: 'Regulatory mandate framing (waste reduction vs. food spoilage/cost)',
      neutralSummary:
        'Directly mirrors the EU PPWR legislative scope for fresh produce packaging.',
      watchouts: [
        'Environmental briefs may omit shelf-life data for specific moisture-sensitive crops.',
        'Industry briefs may overstate spoilage rates where misting and bulk-handling systems exist.',
      ],
    },
    sources: [
      {
        name: 'European Commission — Packaging Waste (PPWR)',
        meta: 'EU legislative text · Public domain',
        url: 'https://environment.ec.europa.eu/topics/waste-and-recycling/packaging-waste_en',
        ico: 'globe',
        health: 'Healthy',
      },
      {
        name: 'European Environment Agency — Waste & Plastics',
        meta: 'Environmental data · CC BY 4.0',
        url: 'https://www.eea.europa.eu/en/topics/in-depth/plastics',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'reg-transit': {
    summary:
      'A unified regional transit fare would replace fragmented municipal zone fares across 39 local jurisdictions with a single capped pass, funded through a shared regional revenue pool.',
    keyPoints: [
      'Eliminates transfer penalties for lower-income commuters crossing municipal boundaries.',
      'Requires an equitable revenue-sharing formula between high-ridership core cities and suburban operators.',
      'Integrated fare systems in Germany and Vienna drove measurable ridership gains but required ongoing subsidies.',
    ],
    biasCheck: {
      framing: 'Regional equity framing (commuter convenience vs. municipal tax subsidy)',
      neutralSummary:
        'Highlights the 39-municipality coordination challenge alongside the unified fare benefit.',
      watchouts: [
        'Proponents may cite ridership surges without specifying the funding source for lost farebox revenue.',
        'Opponents may focus on suburban tax outflows without accounting for reduced highway congestion.',
      ],
    },
    sources: [
      {
        name: 'UITP — Integrated Ticketing & Fare Policy',
        meta: 'Transit research · Industry association',
        url: 'https://www.uitp.org/',
        ico: 'doc',
        health: 'Healthy',
      },
      {
        name: 'ITF/OECD — Urban Mobility & Public Transport',
        meta: 'Policy analysis · CC BY 4.0',
        url: 'https://www.itf-oecd.org/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'local-mainst': {
    summary:
      'Converting six downtown blocks into a permanent pedestrian-only plaza removes private vehicle through-traffic while retaining timed commercial delivery windows and emergency vehicle access.',
    keyPoints: [
      'Pedestrianization studies in comparable mid-sized cities show higher foot traffic and retail sales after 12 months.',
      'Adjacent side streets require traffic-calming and loading-zone redesign to prevent spillover congestion.',
      'ADA accessibility, curb-to-door paratransit drop-offs, and winter maintenance must be funded upfront.',
    ],
    biasCheck: {
      framing: 'Urban land-use framing (walkability/commerce vs. parking/access)',
      neutralSummary:
        'Clearly states the six-block permanent scope so residents can weigh trial vs. permanent trade-offs.',
      watchouts: [
        'Business surveys taken before conversion often overestimate car-driven customer share.',
        'Advocacy renderings rarely show off-peak delivery logistics or accessibility drop-off zones.',
      ],
    },
    sources: [
      {
        name: 'NACTO — Urban Street Design Guide',
        meta: 'Design standards · Public reference',
        url: 'https://nacto.org/publication/urban-street-design-guide/',
        ico: 'doc',
        health: 'Healthy',
      },
      {
        name: 'FHWA — Pedestrian Safety & Plazas',
        meta: 'Federal transportation data · Public domain',
        url: 'https://highways.dot.gov/safety/pedestrian-bicyclist',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'local-budget': {
    summary:
      'Participatory budgeting (PB) dedicates 5% of discretionary municipal capital funds to neighborhood projects proposed, vetted for feasibility, and voted on directly by residents.',
    keyPoints: [
      'Cities like Paris, New York, and Porto Alegre use PB to fund parks, crosswalks, and school upgrades.',
      'Administrative outreach and engineering feasibility reviews typically consume 5–10% of the PB allocation.',
      'Without targeted outreach, voting can skew toward higher-income or more organized neighborhoods.',
    ],
    biasCheck: {
      framing: 'Direct-democracy framing (resident empowerment vs. citywide planning)',
      neutralSummary:
        'Specifies a concrete 5% cap, keeping core municipal services (fire, water, debt service) outside the PB pool.',
      watchouts: [
        'Supporters may understate the staff time required to cost-estimate hundreds of resident ideas.',
        'Critics may assume PB replaces long-term infrastructure maintenance rather than supplementing it.',
      ],
    },
    sources: [
      {
        name: 'Participatory Budgeting Project — Research & Impact',
        meta: 'Civic governance · Nonprofit',
        url: 'https://www.participatorybudgeting.org/',
        ico: 'doc',
        health: 'Healthy',
      },
      {
        name: 'OECD — Innovative Citizen Participation',
        meta: 'Comparative report · CC BY 4.0',
        url: 'https://www.oecd.org/en/topics/citizen-participation.html',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'local-transit-free': {
    summary:
      'Making municipal buses and light rail permanently fare-free removes boarding friction and lowers household transport costs, requiring permanent replacement of farebox revenue through local taxes or parking fees.',
    keyPoints: [
      'Fare-free pilots in Kansas City, Olympia, and Luxembourg boosted ridership by 20–40%.',
      'Critics note that replacing fares reduces capital available for higher bus frequency and new routes.',
      'Means-tested low-income passes are an alternative that preserves farebox revenue from higher-income riders.',
    ],
    biasCheck: {
      framing: 'Public-service framing (universal free access vs. service frequency)',
      neutralSummary:
        'Focuses on making free transit permanent, which requires a dedicated long-term revenue source.',
      watchouts: [
        'Pro-free-transit arguments may omit whether service frequency is more important to riders than $2 fares.',
        'Anti-free-transit arguments may overstate security incidents compared to broader citywide trends.',
      ],
    },
    sources: [
      {
        name: 'TransitCenter — Fare-Free Transit Evidence',
        meta: 'Urban transit research · Nonprofit',
        url: 'https://transitcenter.org/',
        ico: 'doc',
        health: 'Healthy',
      },
      {
        name: 'APTA — Public Transportation Fact Book',
        meta: 'Ridership & funding data · Public',
        url: 'https://www.apta.com/research-technical-resources/transit-statistics/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
  'natl-vote16': {
    summary:
      'Lowering the federal voting age from 18 to 16 follows precedents in Austria, Scotland, and several US municipalities, aiming to build lifelong voting habits while students are still in civics classrooms.',
    keyPoints: [
      'In Austria, 16- and 17-year-olds turned out at higher rates than 18-to-20-year-olds in their first eligible election.',
      'Federal change in the US would require either a constitutional amendment or state-by-state local adoption first.',
      'Debate centers on civic maturity, tax-paying youth representation, and alignment with other legal age thresholds.',
    ],
    biasCheck: {
      framing: 'Suffrage expansion framing (habit formation vs. civic maturity)',
      neutralSummary:
        'Specifies federal elections, which carries a higher constitutional bar than local school-board voting.',
      watchouts: [
        'Proponents often cite Austrian turnout without noting Austria’s automatic voter registration.',
        'Opponents often cite low 18–24 turnout as evidence against 16–17 turnout, despite empirical differences.',
      ],
    },
    sources: [
      {
        name: 'ACE Electoral Knowledge Network — Voting Age',
        meta: 'Comparative electoral data · Public',
        url: 'https://aceproject.org/',
        ico: 'globe',
        health: 'Healthy',
      },
      {
        name: 'CIRCLE (Tufts University) — Youth Voting Research',
        meta: 'Academic research · Nonpartisan',
        url: 'https://circle.tufts.edu/',
        ico: 'chart',
        health: 'Healthy',
      },
    ],
  },
};

export function getSeededIssueAnalysis(issue: Issue): IssueAnalysis {
  const ext = SEEDED_ISSUE_ANALYSIS[issue.id];
  if (ext) {
    return {
      summary: ext.summary,
      keyPoints: ext.keyPoints,
      biasCheck: ext.biasCheck,
      argsFor: issue.argsFor.map((a) => ({ t: a.t, cite: a.cite })),
      argsAgainst: issue.argsAgainst.map((a) => ({ t: a.t, cite: a.cite })),
      sources: ext.sources,
      confidence: issue.confidence,
      isSeeded: true,
    };
  }

  return {
    summary: issue.tldr,
    keyPoints: [issue.tldr],
    biasCheck: {
      framing: 'Standard civic ballot framing',
      neutralSummary: 'Review both supporting and opposing arguments alongside primary sources before voting.',
      watchouts: ['Verify primary source dates and jurisdiction scope.'],
    },
    argsFor: issue.argsFor.map((a) => ({ t: a.t, cite: a.cite })),
    argsAgainst: issue.argsAgainst.map((a) => ({ t: a.t, cite: a.cite })),
    sources: issue.sources.map((s) => ({
      name: s.name,
      meta: s.meta,
      url: 'https://www.congress.gov/',
      ico: s.ico,
      health: s.health,
    })),
    confidence: issue.confidence,
    isSeeded: true,
  };
}

export function buildFallbackBallotAnalysis(
  title: string,
  description?: string | null,
  sourceUrl?: string | null,
): IssueAnalysis {
  const cleanDesc = (description ?? '').trim();
  return {
    summary:
      cleanDesc ||
      `Civic ballot: ${title}. Use the refresh button to generate an AI-assisted key-points and framing check, or ask the Civic Chat below.`,
    keyPoints: cleanDesc
      ? [cleanDesc]
      : ['Review the ballot options and community perspectives before casting your vote.'],
    biasCheck: {
      framing: 'Community / priority ballot',
      neutralSummary:
        'Check whether the ballot title assumes a preferred outcome and compare multiple perspectives in the comments.',
      watchouts: [
        'Automated AI analysis has not been refreshed for this proposal yet.',
        'Always verify claims against primary legislative or institutional sources.',
      ],
    },
    argsFor: [],
    argsAgainst: [],
    sources: sourceUrl
      ? [{ name: 'Primary Reference', meta: 'Submitted source link', url: sourceUrl, ico: 'doc', health: 'Healthy' }]
      : [],
    confidence: 0.5,
    isSeeded: true,
  };
}
