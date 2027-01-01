export type FrameworkBindingLevel =
  | 'Binding Statute'
  | 'Binding International Treaty'
  | 'Voluntary Standard & Sectoral Enforcement'
  | 'Administrative Regulation'
  | 'Multilateral Soft-Law Consensus';

export type FrameworkRelationType = 'harmonizes' | 'operationalizes' | 'diverges' | 'extends';

export interface AiRegulatoryFramework {
  id: string;
  shortName: string;
  officialCitation: string;
  jurisdiction: string;
  bindingLevel: FrameworkBindingLevel;
  enactedYear: number;
  triggerMechanism: string;
  enforcementAndPenalties: string;
  sourceUrl: string;
  keyProvisions: readonly string[];
  gaps: readonly string[];
}

export interface AiFrameworkRelation {
  id: string;
  fromId: string;
  toId: string;
  type: FrameworkRelationType;
  label: string;
  explanation: string;
}

export interface CitizenAiBlueprintPlank {
  id: string;
  title: string;
  problemSolved: string;
  mechanism: string;
  referenceFrameworkIds: readonly string[];
}

export const AI_FRAMEWORKS: readonly AiRegulatoryFramework[] = [
  {
    id: 'eu-ai-act',
    shortName: 'EU AI Act',
    officialCitation: 'Regulation (EU) 2024/1689',
    jurisdiction: 'European Union (27 Member States + Extraterritorial Market Access)',
    bindingLevel: 'Binding Statute',
    enactedYear: 2024,
    triggerMechanism:
      'Four-tier product-safety risk model plus General-Purpose AI (GPAI) systemic-risk threshold at 10^25 training FLOPs.',
    enforcementAndPenalties:
      'EU AI Office & national market-surveillance authorities; fines up to EUR 35M or 7% of global annual turnover.',
    sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
    keyProvisions: [
      'Bans manipulative cognitive behavioral distortion, untargeted facial scraping, and social scoring (Art. 5).',
      'Requires conformity assessments, data governance, human oversight, and logging for Annex III high-risk systems (credit, employment, critical infrastructure, law enforcement).',
      'Mandates model documentation, copyright training-data summaries, and adversarial red-teaming for systemic-risk GPAI models (Art. 53–55), with partial R&D exemptions for free/open-source non-systemic models.',
    ],
    gaps: [
      'Fixed 10^25 FLOPs threshold lags algorithmic efficiency gains where smaller distilled or reasoning models reach frontier capability.',
      'Compliance documentation overhead can favor large incumbents over smaller academic or startup deployers.',
    ],
  },
  {
    id: 'us-nist-sectoral',
    shortName: 'US Federal Sectoral & NIST AI RMF',
    officialCitation: 'NIST AI 100-1 / NIST AI 600-1 + FTC Act Sec. 5 & Agency Authorities',
    jurisdiction: 'United States (Federal)',
    bindingLevel: 'Voluntary Standard & Sectoral Enforcement',
    enactedYear: 2023,
    triggerMechanism:
      'Lifecycle risk management functions (Govern, Map, Measure, Manage) paired with existing civil-rights, consumer-protection, and medical-device statutes.',
    enforcementAndPenalties:
      'NIST frameworks are non-binding; FTC, DOJ Civil Rights Division, CFPB, EEOC, and FDA enforce statutory liability for deceptive, discriminatory, or unsafe deployments.',
    sourceUrl: 'https://www.nist.gov/itl/ai-risk-management-framework',
    keyProvisions: [
      'Establishes technical measurement profiles for generative AI provenance, confabulation, CBRN biosecurity, and cybersecurity testing (NIST AI 600-1).',
      'US AI Safety Institute (AISI) conducts pre-release frontier evaluations via cooperative agreements.',
      'Federal procurement rules require impact assessments, human appeal rights, and opt-outs for rights-impacting government AI.',
    ],
    gaps: [
      'No comprehensive federal omnibus statute; private-sector pre-deployment testing remains largely voluntary outside regulated verticals (FDA/CFPB).',
      'Fragmented state-by-state legislation creates overlapping compliance obligations without federal preemption clarity.',
    ],
  },
  {
    id: 'us-state-ai-acts',
    shortName: 'US State Statutes (CO SB 24-205 & CA SB 942 / AB 2013)',
    officialCitation: 'Colo. Rev. Stat. § 6-1-1701 et seq.; Cal. Bus. & Prof. Code § 22757 & Civ. Code § 3110',
    jurisdiction: 'United States (Colorado, California, and State AG Regimes)',
    bindingLevel: 'Binding Statute',
    enactedYear: 2024,
    triggerMechanism:
      'Consequential decisions affecting consumers (housing, lending, healthcare, employment, education) and public-facing generative AI distribution (>1M monthly users for CA SB 942).',
    enforcementAndPenalties:
      'Exclusive State Attorney General enforcement under unfair/deceptive trade practice statutes plus civil penalties per violation.',
    sourceUrl: 'https://leg.colorado.gov/bills/sb24-205',
    keyProvisions: [
      'Colorado SB 24-205 imposes a statutory duty of reasonable care to prevent algorithmic discrimination, with affirmative-defense safe harbor for NIST AI RMF / ISO 42001 compliance.',
      'California SB 942 mandates free public AI detection tools and latent/manifest provenance watermarks on large generative providers.',
      'California AB 2013 requires public disclosure of high-level training dataset provenance, licensing status, and synthetic data usage.',
    ],
    gaps: [
      'Patchwork definitions of "consequential decision" and varying effective dates create compliance uncertainty for open-source downstream fine-tuners.',
    ],
  },
  {
    id: 'coe-ai-convention',
    shortName: 'Council of Europe AI Convention',
    officialCitation: 'CETS No. 225 — Framework Convention on AI, Human Rights, Democracy and the Rule of Law',
    jurisdiction: 'International (EU, US, UK, Council of Europe & Observer Signatories)',
    bindingLevel: 'Binding International Treaty',
    enactedYear: 2024,
    triggerMechanism:
      'Public-authority AI activities and private-sector actors affecting human rights, democratic processes, and rule-of-law guarantees.',
    enforcementAndPenalties:
      'Signatory states must enact domestic legal remedies, independent oversight mechanisms, and procedural safeguards for affected individuals.',
    sourceUrl: 'https://www.coe.int/en/web/artificial-intelligence/the-framework-convention-on-artificial-intelligence',
    keyProvisions: [
      'First legally binding international treaty requiring notice when citizens interact with AI in public decision-making.',
      'Mandates preservation of democratic debate integrity, judicial independence, and effective contestability remedies.',
      'Allows signatories to fulfill private-sector obligations via either direct statute or equivalent risk-based regulatory measures.',
    ],
    gaps: [
      'National-security and defense AI activities are excluded from treaty scope, leaving autonomous military/surveillance gaps.',
    ],
  },
  {
    id: 'oecd-hiroshima-bletchley',
    shortName: 'OECD AI Principles & Bletchley-Seoul Frontier Consensus',
    officialCitation: 'OECD/LEGAL/0449 (Updated 2024) & G7 Hiroshima International Code of Conduct',
    jurisdiction: 'Multilateral (OECD 47 Adherents, G7, AI Safety Institute Network)',
    bindingLevel: 'Multilateral Soft-Law Consensus',
    enactedYear: 2024,
    triggerMechanism:
      'Shared definition of an "AI System" and voluntary frontier safety commitments (kill-switch thresholds, red-teaming, vulnerability sharing).',
    enforcementAndPenalties:
      'Non-binding diplomatic commitments; operationalized through domestic statutes and interconnected national AI Safety Institutes.',
    sourceUrl: 'https://oecd.ai/en/ai-principles',
    keyProvisions: [
      'Provides the canonical definition of "AI system" adopted almost verbatim into both the EU AI Act and US NIST frameworks.',
      'Coordinates cross-border frontier safety thresholds (autonomous replication, cyber-offense, CBRN uplift) across UK, US, EU, Japan, Singapore, and Canada safety institutes.',
    ],
    gaps: [
      'Voluntary commitments lack statutory audit powers or whistleblower protections when commercial release timelines conflict with safety evaluations.',
    ],
  },
  {
    id: 'china-cac-genai',
    shortName: 'China CAC Generative AI & Deep Synthesis Rules',
    officialCitation: 'Interim Measures for the Management of Generative AI Services (CAC Order No. 15)',
    jurisdiction: 'People’s Republic of China',
    bindingLevel: 'Administrative Regulation',
    enactedYear: 2023,
    triggerMechanism:
      'Public-facing generative AI services (text, image, audio, video, code) offered to users within mainland China; excludes internal enterprise/academic R&D.',
    enforcementAndPenalties:
      'Cyberspace Administration of China (CAC) algorithm registry filing, mandatory security assessments, service suspension, and administrative fines.',
    sourceUrl: 'https://www.cac.gov.cn/2023-07/13/c_1690898327029107.htm',
    keyProvisions: [
      'Mandates pre-launch algorithm filing Registry and mandatory synthetic-media labeling/watermarking under Deep Synthesis provisions.',
      'Imposes training-data legality, IP non-infringement, and personal-information protection duties alongside strict content controls.',
    ],
    gaps: [
      'Speech and content-alignment mandates conflict with open democratic expression norms, creating cross-border interoperability friction.',
    ],
  },
] as const;

export const AI_FRAMEWORK_RELATIONS: readonly AiFrameworkRelation[] = [
  {
    id: 'rel-oecd-eu',
    fromId: 'oecd-hiroshima-bletchley',
    toId: 'eu-ai-act',
    type: 'harmonizes',
    label: 'Canonical AI System Definition & GPAI Code Alignment',
    explanation:
      'Article 3(1) of the EU AI Act adopts the updated OECD AI system definition to prevent jurisdictional arbitrage, while EU GPAI Codes of Practice align with G7 Hiroshima / Seoul frontier safety commitments.',
  },
  {
    id: 'rel-nist-us-states',
    fromId: 'us-nist-sectoral',
    toId: 'us-state-ai-acts',
    type: 'operationalizes',
    label: 'Statutory Safe-Harbor Compliance Standard',
    explanation:
      'Colorado SB 24-205 explicitly grants deployers and developers a rebuttable affirmative defense if they implement NIST AI RMF 1.0 (or ISO/IEC 42001) risk-management controls.',
  },
  {
    id: 'rel-nist-eu',
    fromId: 'us-nist-sectoral',
    toId: 'eu-ai-act',
    type: 'operationalizes',
    label: 'Crosswalked Lifecycle Risk & Red-Team Controls',
    explanation:
      'NIST AI RMF Govern/Map/Measure/Manage functions map directly onto EU AI Act Articles 9–15 (risk management, data quality, technical documentation, accuracy, and cybersecurity), though EU requires formal conformity assessment.',
  },
  {
    id: 'rel-eu-us-diverge',
    fromId: 'eu-ai-act',
    toId: 'us-nist-sectoral',
    type: 'diverges',
    label: 'Ex-Ante Horizontal Licensing vs. Ex-Post Sectoral Liability',
    explanation:
      'The EU enforces horizontal pre-market conformity assessments and compute-based GPAI obligations with 7% global revenue fines, whereas US federal governance relies on voluntary NIST standards plus ex-post FTC/DOJ/agency enforcement.',
  },
  {
    id: 'rel-coe-eu-us',
    fromId: 'coe-ai-convention',
    toId: 'eu-ai-act',
    type: 'extends',
    label: 'Binding Transatlantic Democratic & Human-Rights Floor',
    explanation:
      'CETS No. 225 binds both EU and non-EU signatories (including the US and UK) to public-sector AI transparency, contestability, and rule-of-law remedies while permitting flexible private-sector implementation.',
  },
  {
    id: 'rel-china-eu-diverge',
    fromId: 'china-cac-genai',
    toId: 'eu-ai-act',
    type: 'diverges',
    label: 'Algorithm Registry & Speech Controls vs. Fundamental-Rights Risk Tiers',
    explanation:
      'Both regimes mandate synthetic-media watermarking (aligning with CA SB 942), but China CAC requires centralized pre-launch algorithm registration and ideological content filtering rather than fundamental-rights impact tiers.',
  },
  {
    id: 'rel-ca-eu-extend',
    fromId: 'us-state-ai-acts',
    toId: 'eu-ai-act',
    type: 'extends',
    label: 'Convergent Watermarking & Training-Data Provenance',
    explanation:
      'California AB 2013 and SB 942 mirror EU AI Act Art. 50 & Art. 53(1)(d) on training-data summaries and machine-readable synthetic-content provenance, creating a de facto transatlantic transparency baseline.',
  },
] as const;

export const CITIZEN_AI_BLUEPRINT: readonly CitizenAiBlueprintPlank[] = [
  {
    id: 'plank-use-case-liability',
    title: '1. Regulate High-Stakes Applications & Harm, Not Math or Open Research',
    problemSolved: 'Prevents regulatory capture that locks out academic, civic, and open-weight innovators.',
    mechanism:
      'Preserve a statutory open-weight research safe harbor while enforcing strict auditing, human appeal rights, and non-discrimination liability on consequential deployments (credit, healthcare, policing, hiring, critical infrastructure).',
    referenceFrameworkIds: ['eu-ai-act', 'us-state-ai-acts', 'us-nist-sectoral'],
  },
  {
    id: 'plank-frontier-evals',
    title: '2. Independent Pre-Release Red-Teaming for CBRN, Cyber & Autonomous Risks',
    problemSolved: 'Eliminates self-graded safety benchmarks on catastrophic cross-border risks.',
    mechanism:
      'Require accredited third-party & AI Safety Institute capability evaluations and whistleblower protections when models cross capability + compute thresholds, rather than relying on FLOPs alone.',
    referenceFrameworkIds: ['oecd-hiroshima-bletchley', 'us-nist-sectoral', 'eu-ai-act'],
  },
  {
    id: 'plank-provenance-rights',
    title: '3. Cryptographic Content Provenance & Citizens’ Right to Contest AI Decisions',
    problemSolved: 'Protects elections, courts, and public services from deepfake fraud and opaque automated denials.',
    mechanism:
      'Mandate open-standard cryptographic provenance (C2PA / latent watermarks) on synthetic media at scale and guarantee notice + human review whenever government agencies use AI.',
    referenceFrameworkIds: ['coe-ai-convention', 'us-state-ai-acts'],
  },
  {
    id: 'plank-compute-antitrust',
    title: '4. Public Research Cloud, Dataset Transparency & Anti-Monopoly Interoperability',
    problemSolved: 'Prevents 3–4 hyperscalers from monopolizing civic intelligence infrastructure.',
    mechanism:
      'Combine high-level training-data provenance disclosures with public-interest compute grants and data-portability rules.',
    referenceFrameworkIds: ['us-state-ai-acts', 'oecd-hiroshima-bletchley'],
  },
] as const;

export function filterFrameworkRelations(
  frameworkId: string,
  relationType: FrameworkRelationType | 'all',
): AiFrameworkRelation[] {
  return AI_FRAMEWORK_RELATIONS.filter((rel) => {
    const matchesFramework =
      !frameworkId ||
      frameworkId === 'all' ||
      rel.fromId === frameworkId ||
      rel.toId === frameworkId;
    const matchesType = !relationType || relationType === 'all' || rel.type === relationType;
    return matchesFramework && matchesType;
  });
}
