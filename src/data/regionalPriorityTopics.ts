export type TargetRegionKey =
  | 'usa'
  | 'china'
  | 'ukraine'
  | 'russia'
  | 'india'
  | 'iran'
  | 'palestine'
  | 'israel';

export interface TargetRegionMeta {
  key: TargetRegionKey;
  label: string;
  isoCode: string;
  summary: string;
}

export const EIGHT_TARGET_REGIONS: readonly TargetRegionMeta[] = [
  { key: 'usa', label: 'USA', isoCode: 'US', summary: 'Federal fiscal oversight, electric grid capacity, and competition policy' },
  { key: 'china', label: 'China', isoCode: 'CN', summary: 'Technology supply chains, maritime crisis prevention, and municipal debt rebalancing' },
  { key: 'ukraine', label: 'Ukraine', isoCode: 'UA', summary: 'Security guarantees, reconstruction audits, and wartime institutional accountability' },
  { key: 'russia', label: 'Russia', isoCode: 'RU', summary: 'Strategic arms control, dual-use vs civilian sanctions, and Arctic/energy corridors' },
  { key: 'india', label: 'India', isoCode: 'IN', summary: 'Multipolar trade settlement, digital public infrastructure privacy, and manufacturing jobs' },
  { key: 'iran', label: 'Iran', isoCode: 'IR', summary: 'IAEA nuclear verification & sanctions diplomacy, water/grid resilience, and civic due process' },
  { key: 'palestine', label: 'Palestine', isoCode: 'PS', summary: 'Gaza humanitarian governance & rebuilding, West Bank economic viability, and electoral renewal' },
  { key: 'israel', label: 'Israel', isoCode: 'IL', summary: 'Hostage & border security diplomacy, Basic Laws constitutional balance, and fiscal recovery' },
];

export interface RegionalTopicOption {
  id: string;
  optionKey: string;
  optionText: string;
  sortOrder: number;
}

export interface RegionalPriorityTopic {
  id: string;
  slug: string;
  regionKey: TargetRegionKey;
  regionLabel: string;
  category: 'Economy' | 'Governance' | 'Technology' | 'Wars & Peace' | 'Rights';
  title: string;
  description: string;
  primaryReferences: readonly string[];
  regionalSourceIds: readonly string[];
  keywords: readonly string[];
  options: readonly RegionalTopicOption[];
}

function makeTopicId(num: number): string {
  return `c8010000-0000-4000-8000-${String(num).padStart(12, '0')}`;
}

function makeOptId(topicNum: number, optIndex: number): string {
  const suffix = topicNum * 100 + (optIndex + 1);
  return `c8020000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
}

function buildOptions(
  topicNum: number,
  defs: ReadonlyArray<[string, string]>,
): readonly RegionalTopicOption[] {
  return defs.map(([optionKey, optionText], idx) => ({
    id: makeOptId(topicNum, idx),
    optionKey,
    optionText,
    sortOrder: idx,
  }));
}

export const REGIONAL_PRIORITY_TOPICS: readonly RegionalPriorityTopic[] = [
  // ── 1. USA (Topics 1–3) ─────────────────────────────────────────────────────
  {
    id: makeTopicId(1),
    slug: 'usa-grid-datacenter-tariffs',
    regionKey: 'usa',
    regionLabel: 'USA',
    category: 'Economy',
    title: 'USA: How should regulators allocate electric grid upgrade costs driven by hyperscale AI data centers?',
    description:
      'FERC interconnection dockets and state utility commission filings record multi-gigawatt load growth alongside rising residential transmission charges and baseload plant retirements.',
    primaryReferences: ['FERC Order 1920 Transmission Planning Docket', 'PJM Interconnection Capacity Auction Filings'],
    regionalSourceIds: ['the-lever', 'american-conservative', 'inside-climate-news', 'propublica'],
    keywords: ['grid', 'utility', 'data center', 'transmission', 'ferc', 'electricity', 'power'],
    options: buildOptions(1, [
      ['dedicated_industrial_tariff', 'Mandate ring-fenced industrial tariff classes so large loads self-fund transmission upgrades'],
      ['expedite_baseload_nuclear_gas', 'Fast-track nuclear, geothermal, and gas baseload permitting alongside co-located private generation'],
      ['public_grid_bond_buildout', 'Finance interstate high-voltage transmission corridors via federal public-infrastructure bonds'],
      ['market_nodal_pricing_only', 'Rely on regional wholesale nodal pricing and bilateral power-purchase contracts without new mandates'],
    ]),
  },
  {
    id: makeTopicId(2),
    slug: 'usa-fiscal-debt-procurement-audits',
    regionKey: 'usa',
    regionLabel: 'USA',
    category: 'Governance',
    title: 'USA: What statutory rule should Congress adopt to address federal debt service and agency audit failures?',
    description:
      'Congressional Budget Office baselines show net interest exceeding annual defense outlays while Government Accountability Office reports document recurring financial-audit disclaimers at major agencies.',
    primaryReferences: ['CBO Long-Term Budget Outlook', 'GAO High-Risk Series & Federal Financial Statement Audits'],
    regionalSourceIds: ['propublica', 'reason', 'realclearinvestigations', 'breaking-points-yt'],
    keywords: ['congress', 'budget', 'debt', 'treasury', 'pentagon', 'audit', 'deficit', 'procurement'],
    options: buildOptions(2, [
      ['audit_conditioned_appropriations', 'Freeze discretionary growth at any federal department that fails two consecutive independent financial audits'],
      ['bipartisan_fiscal_commission', 'Enact a statutory debt-to-GDP stabilization rule combining entitlement solvency and tax-expenditure reform'],
      ['competitive_procurement_mandate', 'Require multi-vendor open bidding and cost-plus caps across defense and federal IT contracting'],
      ['growth_investment_priority', 'Prioritize productive domestic R&D and infrastructure investment over mechanical spending caps'],
    ]),
  },
  {
    id: makeTopicId(3),
    slug: 'usa-antitrust-housing-healthcare-supply',
    regionKey: 'usa',
    regionLabel: 'USA',
    category: 'Economy',
    title: 'USA: Which policy lever should lead efforts to lower household housing and healthcare costs?',
    description:
      'Federal Trade Commission dockets highlight pharmacy-benefit and hospital consolidation, while municipal zoning studies emphasize construction permitting bottlenecks in high-demand metros.',
    primaryReferences: ['FTC Section 6(b) PBM Interim Staff Report', 'US Census New Residential Construction Series'],
    regionalSourceIds: ['matt-stoller-big', 'city-journal', 'american-prospect', 'reasontv-yt'],
    keywords: ['housing', 'healthcare', 'antitrust', 'ftc', 'zoning', 'rent', 'hospital', 'monopoly'],
    options: buildOptions(3, [
      ['antitrust_unbundling', 'Enforce structural separation of vertically integrated PBMs, insurers, and institutional housing roll-ups'],
      ['by_right_zoning_supply', 'Condition federal transit and infrastructure grants on by-right multifamily zoning and 60-day permit clocks'],
      ['public_option_reference_pricing', 'Establish Medicare-indexed reference pricing for hospitals and revolving public housing construction loans'],
      ['hsa_interstate_deregulation', 'Expand tax-free health accounts, interstate licensing reciprocity, and certificate-of-need repeal'],
    ]),
  },

  // ── 2. China (Topics 4–6) ───────────────────────────────────────────────────
  {
    id: makeTopicId(4),
    slug: 'china-semiconductor-clean-tech-trade',
    regionKey: 'china',
    regionLabel: 'China',
    category: 'Technology',
    title: 'China: What governance framework should regulate cross-border semiconductor, EV, and critical-mineral supply chains?',
    description:
      'Customs filings and WTO dispute dockets reflect escalating tariff barriers, semiconductor lithography export controls, and rare-earth processing licensing between China, the US, and the EU.',
    primaryReferences: ['WTO Dispute Settlement Filings on EVs & Chips', 'UNCTAD Critical Minerals Trade Statistics'],
    regionalSourceIds: ['scmp-china', 'sixth-tone-china', 'rest-of-world', 'firstpost-yt'],
    keywords: ['china', 'semiconductor', 'tariff', 'ev', 'rare earth', 'export', 'supply chain', 'beijing'],
    options: buildOptions(4, [
      ['narrow_military_dual_use', 'Limit export controls strictly to verified military dual-use items while keeping civilian green-tech trade open'],
      ['reciprocal_joint_venture_tariffs', 'Tie market access to reciprocal local-manufacturing joint ventures and transparent subsidy disclosures'],
      ['wto_multilateral_arbitration', 'Restore binding WTO appellate arbitration over industrial subsidies and mineral export quotas'],
      ['full_friendshoring_decoupling', 'Pursue full supply-chain decoupling across strategic compute, battery, and telecommunications sectors'],
    ]),
  },
  {
    id: makeTopicId(5),
    slug: 'china-taiwan-strait-maritime-stability',
    regionKey: 'china',
    regionLabel: 'China',
    category: 'Wars & Peace',
    title: 'China: Which diplomatic and maritime mechanism best reduces military escalation risk in the Taiwan Strait and South China Sea?',
    description:
      'Naval and air patrols across the Taiwan Strait and South China Sea reefs operate in close proximity amid competing legal interpretations of UNCLOS and bilateral communiques.',
    primaryReferences: ['1982 UN Convention on the Law of the Sea (UNCLOS)', 'ASEAN-China Code of Conduct Negotiation Drafts'],
    regionalSourceIds: ['scmp-china', 'responsible-statecraft', 'caspianreport-yt', 'firstpost-yt'],
    keywords: ['taiwan', 'south china sea', 'maritime', 'strait', 'asean', 'pla', 'naval'],
    options: buildOptions(5, [
      ['binding_maritime_hotlines', 'Enact a binding incident-at-sea code with continuous military-to-military crisis hotlines and no-provocation pledges'],
      ['status_quo_economic_ties', 'Preserve diplomatic status-quo frameworks paired with cross-Strait civilian trade and cultural exchanges'],
      ['asean_unclos_tribunal', 'Anchor disputed maritime zones in ASEAN-mediated resource sharing and UNCLOS arbitral standards'],
      ['explicit_allied_deterrence', 'Expand forward allied naval deterrence and asymmetric coastal defense stockpiles'],
    ]),
  },
  {
    id: makeTopicId(6),
    slug: 'china-municipal-debt-household-consumption',
    regionKey: 'china',
    regionLabel: 'China',
    category: 'Economy',
    title: 'China: Which structural reform should lead rebalancing from municipal LGFV debt toward household consumption?',
    description:
      'Ministry of Finance debt-swap announcements and National Bureau of Statistics surveys track local-government financing vehicle (LGFV) obligations alongside high precautionary household savings.',
    primaryReferences: ['IMF Article IV Consultation Data on LGFV Debt', 'National Bureau of Statistics of China Household Survey'],
    regionalSourceIds: ['sixth-tone-china', 'china-digital-times', 'scmp-china', 'naked-capitalism'],
    keywords: ['china', 'lgfv', 'property', 'consumption', 'pension', 'hukou', 'yuan'],
    options: buildOptions(6, [
      ['hukou_pension_portability', 'Fund nationwide portable rural-migrant pensions and healthcare to lower precautionary household saving'],
      ['central_bond_debt_swap', 'Swap off-balance-sheet municipal LGFV liabilities into transparent central-government sovereign bonds'],
      ['private_sme_credit_reform', 'Enforce equal bank-credit access and regulatory predictability for private small and medium enterprises'],
      ['advanced_manufacturing_exports', 'Maintain state-directed credit toward advanced manufacturing, robotics, and grid infrastructure'],
    ]),
  },

  // ── 3. Ukraine (Topics 7–9) ─────────────────────────────────────────────────
  {
    id: makeTopicId(7),
    slug: 'ukraine-security-guarantees-war-termination',
    regionKey: 'ukraine',
    regionLabel: 'Ukraine',
    category: 'Wars & Peace',
    title: 'Ukraine: What security and diplomatic architecture offers the most durable path to end active hostilities?',
    description:
      'Diplomatic proposals weigh territorial sovereignty under the UN Charter against ceasefire monitoring, bilateral defense treaties, EU accession, and long-term deterrence.',
    primaryReferences: ['UN General Assembly Resolutions on Ukrainian Sovereignty', 'EU Accession Negotiation Framework for Ukraine'],
    regionalSourceIds: ['euromaidan-press', 'ukrainska-pravda', 'kyiv-post', 'responsible-statecraft'],
    keywords: ['ukraine', 'kyiv', 'ceasefire', 'nato', 'donbas', 'security guarantee', 'frontline'],
    options: buildOptions(7, [
      ['nato_eu_full_integration', 'Full NATO collective-defense pathway paired with accelerated EU single-market accession'],
      ['armed_treaty_guarantees', 'Multi-power bilateral defense and air-defense supply treaties without formal NATO membership'],
      ['monitored_armistice_dmz', 'UN-mandated ceasefire and monitored demilitarized buffer zone while deferring final territorial arbitration'],
      ['multilateral_european_compact', 'Comprehensive European security treaty tying sanctions relief to verified troop withdrawals and force caps'],
    ]),
  },
  {
    id: makeTopicId(8),
    slug: 'ukraine-reconstruction-energy-audit',
    regionKey: 'ukraine',
    regionLabel: 'Ukraine',
    category: 'Economy',
    title: 'Ukraine: How should energy-grid survival and postwar reconstruction funds be financed and audited?',
    description:
      'World Bank Rapid Damage and Needs Assessments estimate hundreds of billions in housing, demining, and distributed power-grid needs alongside G7 immobilized sovereign-asset debates.',
    primaryReferences: ['World Bank / UN / EU Ukraine RDNA Assessment', 'Ukraine DREAM Public Reconstruction Ledger'],
    regionalSourceIds: ['euromaidan-press', 'ukrainska-pravda', 'icij', 'bellingcat'],
    keywords: ['ukraine', 'reconstruction', 'frozen assets', 'energy grid', 'demining', 'aid'],
    options: buildOptions(8, [
      ['open_ledger_municipal_grants', 'Route funds directly to municipalities via Ukraine open-data procurement portals with independent NGO audits'],
      ['immobilized_asset_windfall_bonds', 'Securitize investment-income windfalls from immobilized Russian central-bank reserves for grid & housing'],
      ['full_principal_confiscation', 'Transfer full immobilized sovereign principal into an international war-reparations claims tribunal'],
      ['private_war_risk_insurance', 'Prioritize MIGA/DFC war-risk insurance to mobilize private foreign direct investment and decentralized solar/gas'],
    ]),
  },
  {
    id: makeTopicId(9),
    slug: 'ukraine-wartime-oversight-diaspora-civic-voice',
    regionKey: 'ukraine',
    regionLabel: 'Ukraine',
    category: 'Governance',
    title: 'Ukraine: How should wartime governance balance national defense with anti-corruption oversight and displaced-citizen representation?',
    description:
      'Under martial law, national elections are constitutionally suspended while millions of Ukrainians reside abroad or as internally displaced persons and anti-corruption agencies audit defense contracts.',
    primaryReferences: ['Constitution of Ukraine Art. 83 (Martial Law)', 'NABU & SAPO Anti-Corruption Docket Reports'],
    regionalSourceIds: ['ukrainska-pravda', 'euromaidan-press', 'kyiv-post', 'opendemocracy'],
    keywords: ['ukraine', 'nabu', 'martial law', 'mobilization', 'diaspora', 'corruption', 'parliament'],
    options: buildOptions(9, [
      ['strengthen_nabu_parliament', 'Guarantee independent NABU/SAPO defense-procurement jurisdiction and cross-party parliamentary oversight'],
      ['diaspora_registry_postwar_prep', 'Build a verified displaced-citizen electoral registry now for elections within 6 months of martial-law termination'],
      ['media_pluralism_ombudsman', 'Restore full multi-channel broadcaster pluralism and strengthen the military/mobilization human-rights ombudsman'],
      ['unified_wartime_command', 'Maintain centralized executive command structures without institutional changes until active combat ends'],
    ]),
  },

  // ── 4. Russia (Topics 10–12) ────────────────────────────────────────────────
  {
    id: makeTopicId(10),
    slug: 'russia-strategic-arms-control-successor',
    regionKey: 'russia',
    regionLabel: 'Russia',
    category: 'Wars & Peace',
    title: 'Russia: What nuclear and conventional arms-control framework should succeed New START expiration?',
    description:
      'With bilateral strategic warhead inspections suspended and intermediate-range missile deployments resuming in Europe, nuclear risk-reduction channels face a treaty vacuum.',
    primaryReferences: ['New START Treaty Inspection Provisions', 'UNIDIR Strategic Stability & Nuclear Risk Reports'],
    regionalSourceIds: ['meduza-en', 'moscow-times', 'stimson-center', 'responsible-statecraft'],
    keywords: ['russia', 'nuclear', 'arms control', 'new start', 'missile', 'moscow', 'strategic'],
    options: buildOptions(10, [
      ['bilateral_warhead_cap_renewal', 'Negotiate an immediate US-Russia warhead cap extension with reciprocal satellite and on-site telemetry'],
      ['european_missile_moratorium', 'Establish a verifiable mutual moratorium on intermediate-range hypersonic and cruise missiles in Europe'],
      ['multipolar_five_power_talks', 'Expand strategic-stability talks to all five NPT nuclear-weapon states including China, UK, and France'],
      ['deterrence_without_treaties', 'Suspend arms-control negotiations in favor of autonomous missile-defense and conventional deterrence'],
    ]),
  },
  {
    id: makeTopicId(11),
    slug: 'russia-sanctions-targeting-civilian-diaspora',
    regionKey: 'russia',
    regionLabel: 'Russia',
    category: 'Rights',
    title: 'Russia: How should international sanctions distinguish military-industrial procurement from civilian and anti-war diaspora life?',
    description:
      'Export-control audits examine dual-use microelectronics transshipment alongside debanking, visa bans, and payment blocks affecting Russian dissidents, journalists, and ordinary civilians.',
    primaryReferences: ['EU & OFAC Sanctions Humanitarian Exemption Guidelines', 'Independent Russian Exile Media & NGO Briefs'],
    regionalSourceIds: ['meduza-en', 'moscow-times', 'bellingcat', 'unherd-yt'],
    keywords: ['russia', 'sanctions', 'diaspora', 'exile', 'export control', 'rubles', 'visas'],
    options: buildOptions(11, [
      ['precision_dual_use_plus_diaspora', 'Tighten dual-use military chip enforcement while restoring humanitarian banking and visas for independent journalists & scholars'],
      ['phased_relief_benchmarks', 'Publish explicit, reversible sanctions-relief benchmarks tied to verifiable military de-escalation and prisoner releases'],
      ['comprehensive_financial_embargo', 'Maintain broad sectoral banking, energy, and visa restrictions across all Russian institutions'],
      ['un_authorized_measures_only', 'Limit cross-border economic restrictions strictly to measures authorized multilaterally by the UN'],
    ]),
  },
  {
    id: makeTopicId(12),
    slug: 'russia-arctic-energy-maritime-governance',
    regionKey: 'russia',
    regionLabel: 'Russia',
    category: 'Economy',
    title: 'Russia: How should maritime states govern Russian oil-tanker safety, Arctic shipping lanes, and non-Western energy trade?',
    description:
      'Maritime registries show aging uninsured tankers carrying discounted crude through Baltic, Black Sea, and Northern Sea Route waters toward Asian refineries outside G7 price-cap insurers.',
    primaryReferences: ['IMO Marine Environment Protection Committee Filings', 'Arctic Council Working Group Technical Protocols'],
    regionalSourceIds: ['moscow-times', 'meduza-en', 'caspianreport-yt', 'firstpost-yt'],
    keywords: ['arctic', 'tanker', 'oil', 'lng', 'gas', 'pipeline', 'shadow fleet', 'russia'],
    options: buildOptions(12, [
      ['imo_environmental_safety_checks', 'Enforce non-political IMO hull-insurance and spill-response inspections in narrow international straits'],
      ['resume_arctic_scientific_council', 'Restore technical Arctic Council cooperation on permafrost, search-and-rescue, and nuclear-icebreaker safety'],
      ['replace_price_cap_with_tariffs', 'Replace G7 insurance price caps with transparent destination-market carbon and import tariffs'],
      ['non_aligned_bilateral_contracts', 'Leave bilateral energy pricing and shipping insurance strictly to sovereign buyer-seller contracts'],
    ]),
  },

  // ── 5. India (Topics 13–15) ─────────────────────────────────────────────────
  {
    id: makeTopicId(13),
    slug: 'india-multipolar-trade-payment-autonomy',
    regionKey: 'india',
    regionLabel: 'India',
    category: 'Economy',
    title: 'India: How should India balance strategic autonomy across BRICS+ local-currency settlement and Western technology treaties?',
    description:
      'Reserve Bank of India Special Rupee Vostro Accounts and UPI cross-border links expand alongside US-India iCET defense/semiconductor initiatives and discounted Eurasian energy imports.',
    primaryReferences: ['RBI Cross-Border Rupee Settlement Circulars', 'Ministry of External Affairs Annual Strategic Review'],
    regionalSourceIds: ['firstpost-yt', 'wion-yt', 'scroll-india', 'rest-of-world'],
    keywords: ['india', 'rupee', 'brics', 'quad', 'modi', 'trade', 'delhi', 'multipolar'],
    options: buildOptions(13, [
      ['issue_based_multi_alignment', 'Maintain strict non-alliance: pair Quad tech/semiconductor partnerships with bilateral rupee-local energy trade'],
      ['brics_clearing_architecture', 'Prioritize an interoperable BRICS+ commodities and central-bank digital settlement network'],
      ['bilateral_fta_western_markets', 'Prioritize comprehensive free-trade and IP agreements with the EU, UK, and United States'],
      ['domestic_pli_import_substitution', 'Focus fiscal capital on domestic Production-Linked Incentives (PLI) to minimize external bloc reliance'],
    ]),
  },
  {
    id: makeTopicId(14),
    slug: 'india-digital-public-infrastructure-privacy',
    regionKey: 'india',
    regionLabel: 'India',
    category: 'Technology',
    title: 'India: What accountability safeguards should govern Aadhaar, UPI, and the Digital Personal Data Protection (DPDP) framework?',
    description:
      'India processes over ten billion monthly UPI transactions while Supreme Court petitions examine state exemptions, surveillance warrants, and RTIs under the DPDP Act.',
    primaryReferences: ['Justice K.S. Puttaswamy Privacy Judgment', 'Digital Personal Data Protection Act Rules'],
    regionalSourceIds: ['scroll-india', 'rest-of-world', 'firstpost-yt', 'pluralistic'],
    keywords: ['india', 'upi', 'aadhaar', 'digital', 'privacy', 'dpdp', 'censorship', 'tech'],
    options: buildOptions(14, [
      ['independent_board_judicial_warrants', 'Require judicial warrants for state data access and an independently appointed Data Protection Board'],
      ['open_source_dpi_audits', 'Mandate public open-source code audits and algorithmic transparency across all government DPI rails'],
      ['startup_compliance_safe_harbor', 'Exempt domestic MSMEs and open-weight AI researchers from heavy compliance tiers while taxing hyperscalers'],
      ['strict_sovereign_data_localization', 'Enforce domestic sovereign cloud storage for all Indian financial, health, and biometric datasets'],
    ]),
  },
  {
    id: makeTopicId(15),
    slug: 'india-manufacturing-jobs-federal-fiscal-water',
    regionKey: 'india',
    regionLabel: 'India',
    category: 'Governance',
    title: 'India: Which reform priority best accelerates formal youth employment, water/grid resilience, and Finance Commission equity?',
    description:
      'Sixteenth Finance Commission submissions debate tax devolution between industrializing southern/western states and populous northern states amid youth job-creation and aquifer pressures.',
    primaryReferences: ['16th Finance Commission of India Terms of Reference', 'Periodic Labour Force Survey (PLFS) Reports'],
    regionalSourceIds: ['scroll-india', 'firstpost-yt', 'wion-yt', 'christian-science-monitor'],
    keywords: ['india', 'employment', 'manufacturing', 'gst', 'water', 'farmers', 'states'],
    options: buildOptions(15, [
      ['msme_credit_apprenticeships', 'Shift subsidies from capital-intensive megaprojects to labor-intensive MSMEs, textiles, and paid apprenticeships'],
      ['performance_weighted_devolution', 'Balance Finance Commission tax sharing between population need, municipal local-body grants, and climate/grid metrics'],
      ['crop_diversification_aquifer_pricing', 'Repurpose water-intensive procurement subsidies toward drip irrigation, pulses/oilseeds, and solar agrivoltaics'],
      ['industrial_corridor_land_reform', 'Streamline state land-leasing, logistics corridors, and port customs for export-scale electronics assembly'],
    ]),
  },

  // ── 6. Iran (Topics 16–18) ──────────────────────────────────────────────────
  {
    id: makeTopicId(16),
    slug: 'iran-nuclear-iaea-verification-sanctions',
    regionKey: 'iran',
    regionLabel: 'Iran',
    category: 'Wars & Peace',
    title: 'Iran: What verification and diplomatic framework should govern Iran nuclear enrichment and economic sanctions?',
    description:
      'IAEA Director General quarterly reports track 60% enriched uranium stockpiles and centrifuge cascades alongside negotiations over banking sanctions and regional de-escalation.',
    primaryReferences: ['IAEA Board of Governors Verification Reports on Iran', 'UN Security Council Resolution 2231 Record'],
    regionalSourceIds: ['al-monitor', 'iran-intl-en', 'stimson-center', 'responsible-statecraft'],
    keywords: ['iran', 'iaea', 'nuclear', 'enrichment', 'tehran', 'sanctions', 'jcpoa'],
    options: buildOptions(16, [
      ['iaea_additional_protocol_phased_relief', 'Restore continuous IAEA Additional Protocol monitoring and 3.67% enrichment caps for verified phased sanctions relief'],
      ['regional_fuel_bank_consortium', 'Create a multilateral Middle East civilian nuclear-fuel consortium under joint IAEA and regional oversight'],
      ['interim_freeze_for_freeze', 'Enact an immediate freeze-for-freeze: cap 60% stockpiles in exchange for unfreezing humanitarian & oil-escrow funds'],
      ['snapback_containment_deterrence', 'Enforce maximum financial containment and military deterrence until enrichment infrastructure is dismantled'],
    ]),
  },
  {
    id: makeTopicId(17),
    slug: 'iran-aquifer-energy-grid-inflation',
    regionKey: 'iran',
    regionLabel: 'Iran',
    category: 'Economy',
    title: 'Iran: Which policy approach best addresses Iran land subsidence, electricity/gas deficits, and household inflation?',
    description:
      'Hydrological satellite studies and domestic chamber-of-commerce reports document severe groundwater subsidence, winter gas/power curtailments, and currency depreciation.',
    primaryReferences: ['Iran Water Resources Management Hydrological Data', 'World Bank Iran Economic Monitor'],
    regionalSourceIds: ['iran-intl-en', 'al-monitor', 'stimson-center', 'middle-east-monitor'],
    keywords: ['iran', 'water', 'subsidence', 'rial', 'inflation', 'electricity', 'gas'],
    options: buildOptions(17, [
      ['aquifer_restoration_grid_modernization', 'Reallocate energy/water waste subsidies into modern grid turbines, drip irrigation, and direct household cash dividends'],
      ['civilian_tech_banking_corridors', 'Open international banking exemptions for civilian power-grid, medical, environmental, and water-treatment imports'],
      ['transparent_central_bank_audit', 'Subject quasi-state foundation conglomerates and central-bank credit creation to public parliamentary audits'],
      ['regional_grid_transit_integration', 'Expand cross-border rail, electricity-swap, and trade corridors with neighboring Caucasus, Gulf, and Asian economies'],
    ]),
  },
  {
    id: makeTopicId(18),
    slug: 'iran-civil-rights-due-process-diaspora',
    regionKey: 'iran',
    regionLabel: 'Iran',
    category: 'Rights',
    title: 'Iran: Which reforms best protect civil liberties, judicial due process, and safe diaspora engagement?',
    description:
      'Legal scholars, labor unions, and diaspora associations debate independent defense counsel, press and internet freedom, women civic rights, and safe family/academic travel.',
    primaryReferences: ['UN Independent Fact-Finding Mission & Special Rapporteur Reports', 'Iranian Bar Association Independence Briefs'],
    regionalSourceIds: ['iran-intl-en', 'al-monitor', 'opendemocracy', 'the-free-press'],
    keywords: ['iran', 'women', 'courts', 'internet', 'diaspora', 'human rights', 'tehran'],
    options: buildOptions(18, [
      ['independent_bar_due_process', 'Guarantee independent Bar Association counsel of choice, open trials, and repeal of mandatory dress/morality policing'],
      ['unfiltered_internet_press_charter', 'End domestic internet filtering and protect independent labor, teacher, and journalist syndicates'],
      ['protected_academic_humanitarian_ties', 'Protect international academic, scientific, and civil-society exchanges from blanket visa or sanctions blocks'],
      ['international_accountability_tribunals', 'Expand UN human-rights documentation mandates and targeted individual asset freezes on rights violators'],
    ]),
  },

  // ── 7. Palestine (Topics 19–21) ─────────────────────────────────────────────
  {
    id: makeTopicId(19),
    slug: 'palestine-gaza-reconstruction-humanitarian-governance',
    regionKey: 'palestine',
    regionLabel: 'Palestine',
    category: 'Wars & Peace',
    title: 'Palestine: What governance and accountability framework should lead Gaza humanitarian relief and civilian reconstruction?',
    description:
      'UN OCHA and World Bank damage assessments report widespread destruction of Gaza housing, hospitals, and water systems requiring multi-year clearance and audited governance.',
    primaryReferences: ['UN / World Bank / EU Gaza Interim Damage Assessment', 'UN Security Council Resolution 2735'],
    regionalSourceIds: ['972-mag', 'electronic-intifada', 'middle-east-monitor', 'al-monitor'],
    keywords: ['gaza', 'palestine', 'humanitarian', 'reconstruction', 'aid', 'rafah', 'ceasefire'],
    options: buildOptions(19, [
      ['palestinian_technocratic_trust', 'Unified Palestinian technocratic civil administration backed by an audited UN/Arab-international reconstruction fund'],
      ['municipal_civil_society_corridors', 'Direct funding to vetted Gaza municipalities, medical NGOs, and utilities with open-source aid-delivery tracking'],
      ['transitional_un_arab_mandate', 'Time-bound Arab and UN peacekeeping/transitional mandate securing crossings until Palestinian national elections'],
      ['donor_escrow_milestone_model', 'International donor consortium disbursing reconstruction tranches directly to civilian contractors by verified milestones'],
    ]),
  },
  {
    id: makeTopicId(20),
    slug: 'palestine-west-bank-economic-legal-viability',
    regionKey: 'palestine',
    regionLabel: 'Palestine',
    category: 'Rights',
    title: 'Palestine: Which mechanism best secures West Bank economic viability, movement rights, and fiscal stability?',
    description:
      'World Bank Palestinian fiscal reports document withheld clearance revenues, Area C land/access restrictions, and rising settler-related violence affecting West Bank towns.',
    primaryReferences: ['World Bank Fiscal Crisis Report on Palestinian Economy', 'ICJ July 2024 Advisory Opinion'],
    regionalSourceIds: ['972-mag', 'electronic-intifada', 'al-monitor', 'dropsite-news'],
    keywords: ['west bank', 'palestine', 'settlements', 'ramallah', 'icj', 'clearance', 'occupation'],
    options: buildOptions(20, [
      ['settlement_freeze_revenue_escrow', 'Enforce a complete settlement freeze and automatic transfer of Palestinian tax clearance revenues via neutral escrow'],
      ['replace_paris_protocol_trade', 'Replace the 1994 Paris Economic Protocol with sovereign Palestinian customs, banking rails, and Area C agricultural access'],
      ['icj_international_law_compliance', 'Tie bilateral trade preferences and arms-export licenses to compliance with Geneva Convention and ICJ rulings'],
      ['local_industrial_digital_zones', 'Invest in decentralized solar microgrids, remote tech employment, and CDFI credit resilient to checkpoint closures'],
    ]),
  },
  {
    id: makeTopicId(21),
    slug: 'palestine-democratic-renewal-diaspora-voice',
    regionKey: 'palestine',
    regionLabel: 'Palestine',
    category: 'Governance',
    title: 'Palestine: How should Palestinian civic and political institutions restore democratic representation across all communities?',
    description:
      'No national Palestinian legislative election has occurred since 2006, leaving residents of Gaza, the West Bank, East Jerusalem, and the global diaspora without updated elected bodies.',
    primaryReferences: ['Palestinian Central Elections Commission Technical Registry Reports', 'Independent Commission for Human Rights (ICHR) Briefs'],
    regionalSourceIds: ['972-mag', 'electronic-intifada', 'middle-east-monitor', 'al-monitor'],
    keywords: ['palestine', 'elections', 'diaspora', 'east jerusalem', 'plc', 'municipal'],
    options: buildOptions(21, [
      ['monitored_national_elections', 'Hold internationally guaranteed legislative and presidential elections across West Bank, Gaza, and East Jerusalem'],
      ['phased_municipal_syndicate_first', 'Start with synchronized municipal, university, and professional-union elections plus an independent constitutional court'],
      ['inclusive_diaspora_civic_assembly', 'Convene a representative national and diaspora constituent assembly with audited digital voting for refugees abroad'],
      ['constitutional_reform_before_ballot', 'Enact Basic Law separation-of-powers and anti-corruption reforms under a consensus caretaker cabinet prior to elections'],
    ]),
  },

  // ── 8. Israel (Topics 22–24) ────────────────────────────────────────────────
  {
    id: makeTopicId(22),
    slug: 'israel-hostage-border-regional-security',
    regionKey: 'israel',
    regionLabel: 'Israel',
    category: 'Wars & Peace',
    title: 'Israel: Which strategic framework best secures hostage return, northern/southern border safety, and regional stability?',
    description:
      'Israeli defense analysts, hostage families, and displaced border communities weigh military operations against negotiated ceasefire deals and regional diplomatic integration.',
    primaryReferences: ['UN Security Council Resolutions 1701 & 2735', 'Israeli State Comptroller Evacuation & Readiness Audits'],
    regionalSourceIds: ['jpost-israel', '972-mag', 'al-monitor', 'the-free-press'],
    keywords: ['israel', 'hostages', 'ceasefire', 'border', 'galilee', 'knesset', 'idf'],
    options: buildOptions(22, [
      ['comprehensive_deal_regional_pact', 'Prioritize an all-for-all hostage and ceasefire agreement embedded in a US/Arab regional security and normalization pact'],
      ['two_state_diplomatic_horizon', 'Negotiate a demilitarized two-state treaty horizon with international border monitors and mutual security guarantees'],
      ['monitored_buffer_zones_1701', 'Enforce verified demilitarized buffer arrangements along southern and northern borders with multinational inspection'],
      ['autonomous_military_deterrence', 'Rely primarily on autonomous IDF operational control, expanded missile defense, and domestic munitions production'],
    ]),
  },
  {
    id: makeTopicId(23),
    slug: 'israel-basic-laws-judicial-civic-equality',
    regionKey: 'israel',
    regionLabel: 'Israel',
    category: 'Governance',
    title: 'Israel: How should Israel resolve constitutional disputes over Basic Laws, judicial review, and equal service obligations?',
    description:
      'High Court of Justice rulings on Basic Law amendments and Haredi military-conscription exemptions highlight structural absence of an entrenched written constitution.',
    primaryReferences: ['Israel High Court of Justice Rulings on Reasonableness & Conscription', 'Israel Democracy Institute Constitutional Proposals'],
    regionalSourceIds: ['jpost-israel', '972-mag', 'al-monitor', 'unherd-yt'],
    keywords: ['israel', 'supreme court', 'basic law', 'knesset', 'conscription', 'judicial', 'coalition'],
    options: buildOptions(23, [
      ['entrenched_basic_law_supermajority', 'Pass an entrenched Basic Law on Legislation requiring a two-thirds Knesset supermajority for constitutional changes and rights guarantees'],
      ['universal_military_or_civil_service', 'Implement universal national service requiring either military duty or hospital/emergency civil service across all communities'],
      ['consensus_judicial_selection', 'Preserve judicial independence via a balanced Judicial Selection Committee requiring cross-coalition/opposition agreement'],
      ['parliamentary_supremacy_model', 'Strengthen Knesset legislative supremacy while limiting judicial review strictly to explicit statutory text'],
    ]),
  },
  {
    id: makeTopicId(24),
    slug: 'israel-wartime-fiscal-cost-of-living-tech',
    regionKey: 'israel',
    regionLabel: 'Israel',
    category: 'Economy',
    title: 'Israel: Which economic policy should lead post-conflict fiscal stabilization, cost-of-living relief, and R&D retention?',
    description:
      'Bank of Israel reports note elevated wartime fiscal deficits, reserve-duty labor disruptions in the high-tech sector, and OECD-leading consumer food and housing prices.',
    primaryReferences: ['Bank of Israel Annual Economic & Fiscal Stability Report', 'OECD Economic Survey of Israel'],
    regionalSourceIds: ['jpost-israel', '972-mag', 'rest-of-world', 'the-free-press'],
    keywords: ['israel', 'bank of israel', 'shekel', 'tech', 'deficit', 'housing', 'economy'],
    options: buildOptions(24, [
      ['import_competition_housing_land', 'Dismantle non-tariff import monopolies and accelerate municipal housing-land releases to cut household cost of living'],
      ['defense_audit_deficit_rule', 'Establish an independent defense-expenditure efficiency commission and binding multi-year debt-to-GDP reduction path'],
      ['public_rd_education_infrastructure', 'Reinvest in STEM/Arab/Haredi workforce integration, public transit, and domestic academic R&D grants'],
      ['reservist_sme_tax_relief', 'Target fiscal relief toward small businesses, northern/southern rehabilitation, and extended-duty reservist credits'],
    ]),
  },
];

export function getTopicsByRegion(region: 'all' | TargetRegionKey): RegionalPriorityTopic[] {
  if (region === 'all') return [...REGIONAL_PRIORITY_TOPICS];
  return REGIONAL_PRIORITY_TOPICS.filter((t) => t.regionKey === region);
}
