-- Seed 24 balanced, neutral Priority Topic data_poll ballots across 8 countries/regions:
-- 1. USA  2. China  3. Ukraine  4. Russia  5. India  6. Iran  7. Palestine  8. Israel
-- Strictly additive and idempotent (ON CONFLICT DO NOTHING).

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000001'::uuid, 'USA: How should regulators allocate electric grid upgrade costs driven by hyperscale AI data centers?', 'FERC interconnection dockets and state utility commission filings record multi-gigawatt load growth alongside rising residential transmission charges and baseload plant retirements.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000101'::uuid, 'c8010000-0000-4000-8000-000000000001'::uuid, 'dedicated_industrial_tariff', 'Mandate ring-fenced industrial tariff classes so large loads self-fund transmission upgrades', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000102'::uuid, 'c8010000-0000-4000-8000-000000000001'::uuid, 'expedite_baseload_nuclear_gas', 'Fast-track nuclear, geothermal, and gas baseload permitting alongside co-located private generation', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000103'::uuid, 'c8010000-0000-4000-8000-000000000001'::uuid, 'public_grid_bond_buildout', 'Finance interstate high-voltage transmission corridors via federal public-infrastructure bonds', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000104'::uuid, 'c8010000-0000-4000-8000-000000000001'::uuid, 'market_nodal_pricing_only', 'Rely on regional wholesale nodal pricing and bilateral power-purchase contracts without new mandates', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000002'::uuid, 'USA: What statutory rule should Congress adopt to address federal debt service and agency audit failures?', 'Congressional Budget Office baselines show net interest exceeding annual defense outlays while Government Accountability Office reports document recurring financial-audit disclaimers at major agencies.', 'Governance', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000201'::uuid, 'c8010000-0000-4000-8000-000000000002'::uuid, 'audit_conditioned_appropriations', 'Freeze discretionary growth at any federal department that fails two consecutive independent financial audits', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000202'::uuid, 'c8010000-0000-4000-8000-000000000002'::uuid, 'bipartisan_fiscal_commission', 'Enact a statutory debt-to-GDP stabilization rule combining entitlement solvency and tax-expenditure reform', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000203'::uuid, 'c8010000-0000-4000-8000-000000000002'::uuid, 'competitive_procurement_mandate', 'Require multi-vendor open bidding and cost-plus caps across defense and federal IT contracting', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000204'::uuid, 'c8010000-0000-4000-8000-000000000002'::uuid, 'growth_investment_priority', 'Prioritize productive domestic R&D and infrastructure investment over mechanical spending caps', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000003'::uuid, 'USA: Which policy lever should lead efforts to lower household housing and healthcare costs?', 'Federal Trade Commission dockets highlight pharmacy-benefit and hospital consolidation, while municipal zoning studies emphasize construction permitting bottlenecks in high-demand metros.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000301'::uuid, 'c8010000-0000-4000-8000-000000000003'::uuid, 'antitrust_unbundling', 'Enforce structural separation of vertically integrated PBMs, insurers, and institutional housing roll-ups', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000302'::uuid, 'c8010000-0000-4000-8000-000000000003'::uuid, 'by_right_zoning_supply', 'Condition federal transit and infrastructure grants on by-right multifamily zoning and 60-day permit clocks', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000303'::uuid, 'c8010000-0000-4000-8000-000000000003'::uuid, 'public_option_reference_pricing', 'Establish Medicare-indexed reference pricing for hospitals and revolving public housing construction loans', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000304'::uuid, 'c8010000-0000-4000-8000-000000000003'::uuid, 'hsa_interstate_deregulation', 'Expand tax-free health accounts, interstate licensing reciprocity, and certificate-of-need repeal', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000004'::uuid, 'China: What governance framework should regulate cross-border semiconductor, EV, and critical-mineral supply chains?', 'Customs filings and WTO dispute dockets reflect escalating tariff barriers, semiconductor lithography export controls, and rare-earth processing licensing between China, the US, and the EU.', 'Technology', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000401'::uuid, 'c8010000-0000-4000-8000-000000000004'::uuid, 'narrow_military_dual_use', 'Limit export controls strictly to verified military dual-use items while keeping civilian green-tech trade open', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000402'::uuid, 'c8010000-0000-4000-8000-000000000004'::uuid, 'reciprocal_joint_venture_tariffs', 'Tie market access to reciprocal local-manufacturing joint ventures and transparent subsidy disclosures', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000403'::uuid, 'c8010000-0000-4000-8000-000000000004'::uuid, 'wto_multilateral_arbitration', 'Restore binding WTO appellate arbitration over industrial subsidies and mineral export quotas', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000404'::uuid, 'c8010000-0000-4000-8000-000000000004'::uuid, 'full_friendshoring_decoupling', 'Pursue full supply-chain decoupling across strategic compute, battery, and telecommunications sectors', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000005'::uuid, 'China: Which diplomatic and maritime mechanism best reduces military escalation risk in the Taiwan Strait and South China Sea?', 'Naval and air patrols across the Taiwan Strait and South China Sea reefs operate in close proximity amid competing legal interpretations of UNCLOS and bilateral communiques.', 'Wars & Peace', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000501'::uuid, 'c8010000-0000-4000-8000-000000000005'::uuid, 'binding_maritime_hotlines', 'Enact a binding incident-at-sea code with continuous military-to-military crisis hotlines and no-provocation pledges', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000502'::uuid, 'c8010000-0000-4000-8000-000000000005'::uuid, 'status_quo_economic_ties', 'Preserve diplomatic status-quo frameworks paired with cross-Strait civilian trade and cultural exchanges', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000503'::uuid, 'c8010000-0000-4000-8000-000000000005'::uuid, 'asean_unclos_tribunal', 'Anchor disputed maritime zones in ASEAN-mediated resource sharing and UNCLOS arbitral standards', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000504'::uuid, 'c8010000-0000-4000-8000-000000000005'::uuid, 'explicit_allied_deterrence', 'Expand forward allied naval deterrence and asymmetric coastal defense stockpiles', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000006'::uuid, 'China: Which structural reform should lead rebalancing from municipal LGFV debt toward household consumption?', 'Ministry of Finance debt-swap announcements and National Bureau of Statistics surveys track local-government financing vehicle (LGFV) obligations alongside high precautionary household savings.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000601'::uuid, 'c8010000-0000-4000-8000-000000000006'::uuid, 'hukou_pension_portability', 'Fund nationwide portable rural-migrant pensions and healthcare to lower precautionary household saving', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000602'::uuid, 'c8010000-0000-4000-8000-000000000006'::uuid, 'central_bond_debt_swap', 'Swap off-balance-sheet municipal LGFV liabilities into transparent central-government sovereign bonds', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000603'::uuid, 'c8010000-0000-4000-8000-000000000006'::uuid, 'private_sme_credit_reform', 'Enforce equal bank-credit access and regulatory predictability for private small and medium enterprises', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000604'::uuid, 'c8010000-0000-4000-8000-000000000006'::uuid, 'advanced_manufacturing_exports', 'Maintain state-directed credit toward advanced manufacturing, robotics, and grid infrastructure', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000007'::uuid, 'Ukraine: What security and diplomatic architecture offers the most durable path to end active hostilities?', 'Diplomatic proposals weigh territorial sovereignty under the UN Charter against ceasefire monitoring, bilateral defense treaties, EU accession, and long-term deterrence.', 'Wars & Peace', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000701'::uuid, 'c8010000-0000-4000-8000-000000000007'::uuid, 'nato_eu_full_integration', 'Full NATO collective-defense pathway paired with accelerated EU single-market accession', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000702'::uuid, 'c8010000-0000-4000-8000-000000000007'::uuid, 'armed_treaty_guarantees', 'Multi-power bilateral defense and air-defense supply treaties without formal NATO membership', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000703'::uuid, 'c8010000-0000-4000-8000-000000000007'::uuid, 'monitored_armistice_dmz', 'UN-mandated ceasefire and monitored demilitarized buffer zone while deferring final territorial arbitration', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000704'::uuid, 'c8010000-0000-4000-8000-000000000007'::uuid, 'multilateral_european_compact', 'Comprehensive European security treaty tying sanctions relief to verified troop withdrawals and force caps', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000008'::uuid, 'Ukraine: How should energy-grid survival and postwar reconstruction funds be financed and audited?', 'World Bank Rapid Damage and Needs Assessments estimate hundreds of billions in housing, demining, and distributed power-grid needs alongside G7 immobilized sovereign-asset debates.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000801'::uuid, 'c8010000-0000-4000-8000-000000000008'::uuid, 'open_ledger_municipal_grants', 'Route funds directly to municipalities via Ukraine open-data procurement portals with independent NGO audits', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000802'::uuid, 'c8010000-0000-4000-8000-000000000008'::uuid, 'immobilized_asset_windfall_bonds', 'Securitize investment-income windfalls from immobilized Russian central-bank reserves for grid & housing', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000803'::uuid, 'c8010000-0000-4000-8000-000000000008'::uuid, 'full_principal_confiscation', 'Transfer full immobilized sovereign principal into an international war-reparations claims tribunal', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000804'::uuid, 'c8010000-0000-4000-8000-000000000008'::uuid, 'private_war_risk_insurance', 'Prioritize MIGA/DFC war-risk insurance to mobilize private foreign direct investment and decentralized solar/gas', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000009'::uuid, 'Ukraine: How should wartime governance balance national defense with anti-corruption oversight and displaced-citizen representation?', 'Under martial law, national elections are constitutionally suspended while millions of Ukrainians reside abroad or as internally displaced persons and anti-corruption agencies audit defense contracts.', 'Governance', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000901'::uuid, 'c8010000-0000-4000-8000-000000000009'::uuid, 'strengthen_nabu_parliament', 'Guarantee independent NABU/SAPO defense-procurement jurisdiction and cross-party parliamentary oversight', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000902'::uuid, 'c8010000-0000-4000-8000-000000000009'::uuid, 'diaspora_registry_postwar_prep', 'Build a verified displaced-citizen electoral registry now for elections within 6 months of martial-law termination', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000903'::uuid, 'c8010000-0000-4000-8000-000000000009'::uuid, 'media_pluralism_ombudsman', 'Restore full multi-channel broadcaster pluralism and strengthen the military/mobilization human-rights ombudsman', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000000904'::uuid, 'c8010000-0000-4000-8000-000000000009'::uuid, 'unified_wartime_command', 'Maintain centralized executive command structures without institutional changes until active combat ends', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000010'::uuid, 'Russia: What nuclear and conventional arms-control framework should succeed New START expiration?', 'With bilateral strategic warhead inspections suspended and intermediate-range missile deployments resuming in Europe, nuclear risk-reduction channels face a treaty vacuum.', 'Wars & Peace', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001001'::uuid, 'c8010000-0000-4000-8000-000000000010'::uuid, 'bilateral_warhead_cap_renewal', 'Negotiate an immediate US-Russia warhead cap extension with reciprocal satellite and on-site telemetry', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001002'::uuid, 'c8010000-0000-4000-8000-000000000010'::uuid, 'european_missile_moratorium', 'Establish a verifiable mutual moratorium on intermediate-range hypersonic and cruise missiles in Europe', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001003'::uuid, 'c8010000-0000-4000-8000-000000000010'::uuid, 'multipolar_five_power_talks', 'Expand strategic-stability talks to all five NPT nuclear-weapon states including China, UK, and France', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001004'::uuid, 'c8010000-0000-4000-8000-000000000010'::uuid, 'deterrence_without_treaties', 'Suspend arms-control negotiations in favor of autonomous missile-defense and conventional deterrence', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000011'::uuid, 'Russia: How should international sanctions distinguish military-industrial procurement from civilian and anti-war diaspora life?', 'Export-control audits examine dual-use microelectronics transshipment alongside debanking, visa bans, and payment blocks affecting Russian dissidents, journalists, and ordinary civilians.', 'Rights', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001101'::uuid, 'c8010000-0000-4000-8000-000000000011'::uuid, 'precision_dual_use_plus_diaspora', 'Tighten dual-use military chip enforcement while restoring humanitarian banking and visas for independent journalists & scholars', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001102'::uuid, 'c8010000-0000-4000-8000-000000000011'::uuid, 'phased_relief_benchmarks', 'Publish explicit, reversible sanctions-relief benchmarks tied to verifiable military de-escalation and prisoner releases', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001103'::uuid, 'c8010000-0000-4000-8000-000000000011'::uuid, 'comprehensive_financial_embargo', 'Maintain broad sectoral banking, energy, and visa restrictions across all Russian institutions', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001104'::uuid, 'c8010000-0000-4000-8000-000000000011'::uuid, 'un_authorized_measures_only', 'Limit cross-border economic restrictions strictly to measures authorized multilaterally by the UN', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000012'::uuid, 'Russia: How should maritime states govern Russian oil-tanker safety, Arctic shipping lanes, and non-Western energy trade?', 'Maritime registries show aging uninsured tankers carrying discounted crude through Baltic, Black Sea, and Northern Sea Route waters toward Asian refineries outside G7 price-cap insurers.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001201'::uuid, 'c8010000-0000-4000-8000-000000000012'::uuid, 'imo_environmental_safety_checks', 'Enforce non-political IMO hull-insurance and spill-response inspections in narrow international straits', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001202'::uuid, 'c8010000-0000-4000-8000-000000000012'::uuid, 'resume_arctic_scientific_council', 'Restore technical Arctic Council cooperation on permafrost, search-and-rescue, and nuclear-icebreaker safety', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001203'::uuid, 'c8010000-0000-4000-8000-000000000012'::uuid, 'replace_price_cap_with_tariffs', 'Replace G7 insurance price caps with transparent destination-market carbon and import tariffs', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001204'::uuid, 'c8010000-0000-4000-8000-000000000012'::uuid, 'non_aligned_bilateral_contracts', 'Leave bilateral energy pricing and shipping insurance strictly to sovereign buyer-seller contracts', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000013'::uuid, 'India: How should India balance strategic autonomy across BRICS+ local-currency settlement and Western technology treaties?', 'Reserve Bank of India Special Rupee Vostro Accounts and UPI cross-border links expand alongside US-India iCET defense/semiconductor initiatives and discounted Eurasian energy imports.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001301'::uuid, 'c8010000-0000-4000-8000-000000000013'::uuid, 'issue_based_multi_alignment', 'Maintain strict non-alliance: pair Quad tech/semiconductor partnerships with bilateral rupee-local energy trade', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001302'::uuid, 'c8010000-0000-4000-8000-000000000013'::uuid, 'brics_clearing_architecture', 'Prioritize an interoperable BRICS+ commodities and central-bank digital settlement network', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001303'::uuid, 'c8010000-0000-4000-8000-000000000013'::uuid, 'bilateral_fta_western_markets', 'Prioritize comprehensive free-trade and IP agreements with the EU, UK, and United States', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001304'::uuid, 'c8010000-0000-4000-8000-000000000013'::uuid, 'domestic_pli_import_substitution', 'Focus fiscal capital on domestic Production-Linked Incentives (PLI) to minimize external bloc reliance', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000014'::uuid, 'India: What accountability safeguards should govern Aadhaar, UPI, and the Digital Personal Data Protection (DPDP) framework?', 'India processes over ten billion monthly UPI transactions while Supreme Court petitions examine state exemptions, surveillance warrants, and RTIs under the DPDP Act.', 'Technology', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001401'::uuid, 'c8010000-0000-4000-8000-000000000014'::uuid, 'independent_board_judicial_warrants', 'Require judicial warrants for state data access and an independently appointed Data Protection Board', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001402'::uuid, 'c8010000-0000-4000-8000-000000000014'::uuid, 'open_source_dpi_audits', 'Mandate public open-source code audits and algorithmic transparency across all government DPI rails', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001403'::uuid, 'c8010000-0000-4000-8000-000000000014'::uuid, 'startup_compliance_safe_harbor', 'Exempt domestic MSMEs and open-weight AI researchers from heavy compliance tiers while taxing hyperscalers', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001404'::uuid, 'c8010000-0000-4000-8000-000000000014'::uuid, 'strict_sovereign_data_localization', 'Enforce domestic sovereign cloud storage for all Indian financial, health, and biometric datasets', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000015'::uuid, 'India: Which reform priority best accelerates formal youth employment, water/grid resilience, and Finance Commission equity?', 'Sixteenth Finance Commission submissions debate tax devolution between industrializing southern/western states and populous northern states amid youth job-creation and aquifer pressures.', 'Governance', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001501'::uuid, 'c8010000-0000-4000-8000-000000000015'::uuid, 'msme_credit_apprenticeships', 'Shift subsidies from capital-intensive megaprojects to labor-intensive MSMEs, textiles, and paid apprenticeships', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001502'::uuid, 'c8010000-0000-4000-8000-000000000015'::uuid, 'performance_weighted_devolution', 'Balance Finance Commission tax sharing between population need, municipal local-body grants, and climate/grid metrics', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001503'::uuid, 'c8010000-0000-4000-8000-000000000015'::uuid, 'crop_diversification_aquifer_pricing', 'Repurpose water-intensive procurement subsidies toward drip irrigation, pulses/oilseeds, and solar agrivoltaics', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001504'::uuid, 'c8010000-0000-4000-8000-000000000015'::uuid, 'industrial_corridor_land_reform', 'Streamline state land-leasing, logistics corridors, and port customs for export-scale electronics assembly', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000016'::uuid, 'Iran: What verification and diplomatic framework should govern Iran nuclear enrichment and economic sanctions?', 'IAEA Director General quarterly reports track 60% enriched uranium stockpiles and centrifuge cascades alongside negotiations over banking sanctions and regional de-escalation.', 'Wars & Peace', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001601'::uuid, 'c8010000-0000-4000-8000-000000000016'::uuid, 'iaea_additional_protocol_phased_relief', 'Restore continuous IAEA Additional Protocol monitoring and 3.67% enrichment caps for verified phased sanctions relief', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001602'::uuid, 'c8010000-0000-4000-8000-000000000016'::uuid, 'regional_fuel_bank_consortium', 'Create a multilateral Middle East civilian nuclear-fuel consortium under joint IAEA and regional oversight', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001603'::uuid, 'c8010000-0000-4000-8000-000000000016'::uuid, 'interim_freeze_for_freeze', 'Enact an immediate freeze-for-freeze: cap 60% stockpiles in exchange for unfreezing humanitarian & oil-escrow funds', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001604'::uuid, 'c8010000-0000-4000-8000-000000000016'::uuid, 'snapback_containment_deterrence', 'Enforce maximum financial containment and military deterrence until enrichment infrastructure is dismantled', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000017'::uuid, 'Iran: Which policy approach best addresses Iran land subsidence, electricity/gas deficits, and household inflation?', 'Hydrological satellite studies and domestic chamber-of-commerce reports document severe groundwater subsidence, winter gas/power curtailments, and currency depreciation.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001701'::uuid, 'c8010000-0000-4000-8000-000000000017'::uuid, 'aquifer_restoration_grid_modernization', 'Reallocate energy/water waste subsidies into modern grid turbines, drip irrigation, and direct household cash dividends', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001702'::uuid, 'c8010000-0000-4000-8000-000000000017'::uuid, 'civilian_tech_banking_corridors', 'Open international banking exemptions for civilian power-grid, medical, environmental, and water-treatment imports', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001703'::uuid, 'c8010000-0000-4000-8000-000000000017'::uuid, 'transparent_central_bank_audit', 'Subject quasi-state foundation conglomerates and central-bank credit creation to public parliamentary audits', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001704'::uuid, 'c8010000-0000-4000-8000-000000000017'::uuid, 'regional_grid_transit_integration', 'Expand cross-border rail, electricity-swap, and trade corridors with neighboring Caucasus, Gulf, and Asian economies', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000018'::uuid, 'Iran: Which reforms best protect civil liberties, judicial due process, and safe diaspora engagement?', 'Legal scholars, labor unions, and diaspora associations debate independent defense counsel, press and internet freedom, women civic rights, and safe family/academic travel.', 'Rights', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001801'::uuid, 'c8010000-0000-4000-8000-000000000018'::uuid, 'independent_bar_due_process', 'Guarantee independent Bar Association counsel of choice, open trials, and repeal of mandatory dress/morality policing', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001802'::uuid, 'c8010000-0000-4000-8000-000000000018'::uuid, 'unfiltered_internet_press_charter', 'End domestic internet filtering and protect independent labor, teacher, and journalist syndicates', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001803'::uuid, 'c8010000-0000-4000-8000-000000000018'::uuid, 'protected_academic_humanitarian_ties', 'Protect international academic, scientific, and civil-society exchanges from blanket visa or sanctions blocks', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001804'::uuid, 'c8010000-0000-4000-8000-000000000018'::uuid, 'international_accountability_tribunals', 'Expand UN human-rights documentation mandates and targeted individual asset freezes on rights violators', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000019'::uuid, 'Palestine: What governance and accountability framework should lead Gaza humanitarian relief and civilian reconstruction?', 'UN OCHA and World Bank damage assessments report widespread destruction of Gaza housing, hospitals, and water systems requiring multi-year clearance and audited governance.', 'Wars & Peace', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001901'::uuid, 'c8010000-0000-4000-8000-000000000019'::uuid, 'palestinian_technocratic_trust', 'Unified Palestinian technocratic civil administration backed by an audited UN/Arab-international reconstruction fund', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001902'::uuid, 'c8010000-0000-4000-8000-000000000019'::uuid, 'municipal_civil_society_corridors', 'Direct funding to vetted Gaza municipalities, medical NGOs, and utilities with open-source aid-delivery tracking', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001903'::uuid, 'c8010000-0000-4000-8000-000000000019'::uuid, 'transitional_un_arab_mandate', 'Time-bound Arab and UN peacekeeping/transitional mandate securing crossings until Palestinian national elections', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000001904'::uuid, 'c8010000-0000-4000-8000-000000000019'::uuid, 'donor_escrow_milestone_model', 'International donor consortium disbursing reconstruction tranches directly to civilian contractors by verified milestones', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000020'::uuid, 'Palestine: Which mechanism best secures West Bank economic viability, movement rights, and fiscal stability?', 'World Bank Palestinian fiscal reports document withheld clearance revenues, Area C land/access restrictions, and rising settler-related violence affecting West Bank towns.', 'Rights', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002001'::uuid, 'c8010000-0000-4000-8000-000000000020'::uuid, 'settlement_freeze_revenue_escrow', 'Enforce a complete settlement freeze and automatic transfer of Palestinian tax clearance revenues via neutral escrow', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002002'::uuid, 'c8010000-0000-4000-8000-000000000020'::uuid, 'replace_paris_protocol_trade', 'Replace the 1994 Paris Economic Protocol with sovereign Palestinian customs, banking rails, and Area C agricultural access', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002003'::uuid, 'c8010000-0000-4000-8000-000000000020'::uuid, 'icj_international_law_compliance', 'Tie bilateral trade preferences and arms-export licenses to compliance with Geneva Convention and ICJ rulings', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002004'::uuid, 'c8010000-0000-4000-8000-000000000020'::uuid, 'local_industrial_digital_zones', 'Invest in decentralized solar microgrids, remote tech employment, and CDFI credit resilient to checkpoint closures', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000021'::uuid, 'Palestine: How should Palestinian civic and political institutions restore democratic representation across all communities?', 'No national Palestinian legislative election has occurred since 2006, leaving residents of Gaza, the West Bank, East Jerusalem, and the global diaspora without updated elected bodies.', 'Governance', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002101'::uuid, 'c8010000-0000-4000-8000-000000000021'::uuid, 'monitored_national_elections', 'Hold internationally guaranteed legislative and presidential elections across West Bank, Gaza, and East Jerusalem', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002102'::uuid, 'c8010000-0000-4000-8000-000000000021'::uuid, 'phased_municipal_syndicate_first', 'Start with synchronized municipal, university, and professional-union elections plus an independent constitutional court', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002103'::uuid, 'c8010000-0000-4000-8000-000000000021'::uuid, 'inclusive_diaspora_civic_assembly', 'Convene a representative national and diaspora constituent assembly with audited digital voting for refugees abroad', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002104'::uuid, 'c8010000-0000-4000-8000-000000000021'::uuid, 'constitutional_reform_before_ballot', 'Enact Basic Law separation-of-powers and anti-corruption reforms under a consensus caretaker cabinet prior to elections', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000022'::uuid, 'Israel: Which strategic framework best secures hostage return, northern/southern border safety, and regional stability?', 'Israeli defense analysts, hostage families, and displaced border communities weigh military operations against negotiated ceasefire deals and regional diplomatic integration.', 'Wars & Peace', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002201'::uuid, 'c8010000-0000-4000-8000-000000000022'::uuid, 'comprehensive_deal_regional_pact', 'Prioritize an all-for-all hostage and ceasefire agreement embedded in a US/Arab regional security and normalization pact', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002202'::uuid, 'c8010000-0000-4000-8000-000000000022'::uuid, 'two_state_diplomatic_horizon', 'Negotiate a demilitarized two-state treaty horizon with international border monitors and mutual security guarantees', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002203'::uuid, 'c8010000-0000-4000-8000-000000000022'::uuid, 'monitored_buffer_zones_1701', 'Enforce verified demilitarized buffer arrangements along southern and northern borders with multinational inspection', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002204'::uuid, 'c8010000-0000-4000-8000-000000000022'::uuid, 'autonomous_military_deterrence', 'Rely primarily on autonomous IDF operational control, expanded missile defense, and domestic munitions production', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000023'::uuid, 'Israel: How should Israel resolve constitutional disputes over Basic Laws, judicial review, and equal service obligations?', 'High Court of Justice rulings on Basic Law amendments and Haredi military-conscription exemptions highlight structural absence of an entrenched written constitution.', 'Governance', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002301'::uuid, 'c8010000-0000-4000-8000-000000000023'::uuid, 'entrenched_basic_law_supermajority', 'Pass an entrenched Basic Law on Legislation requiring a two-thirds Knesset supermajority for constitutional changes and rights guarantees', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002302'::uuid, 'c8010000-0000-4000-8000-000000000023'::uuid, 'universal_military_or_civil_service', 'Implement universal national service requiring either military duty or hospital/emergency civil service across all communities', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002303'::uuid, 'c8010000-0000-4000-8000-000000000023'::uuid, 'consensus_judicial_selection', 'Preserve judicial independence via a balanced Judicial Selection Committee requiring cross-coalition/opposition agreement', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002304'::uuid, 'c8010000-0000-4000-8000-000000000023'::uuid, 'parliamentary_supremacy_model', 'Strengthen Knesset legislative supremacy while limiting judicial review strictly to explicit statutory text', 3, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposals (id, title, description, category, kind, status, proposer_id)
VALUES ('c8010000-0000-4000-8000-000000000024'::uuid, 'Israel: Which economic policy should lead post-conflict fiscal stabilization, cost-of-living relief, and R&D retention?', 'Bank of Israel reports note elevated wartime fiscal deficits, reserve-duty labor disruptions in the high-tech sector, and OECD-leading consumer food and housing prices.', 'Economy', 'data_poll', 'active', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002401'::uuid, 'c8010000-0000-4000-8000-000000000024'::uuid, 'import_competition_housing_land', 'Dismantle non-tariff import monopolies and accelerate municipal housing-land releases to cut household cost of living', 0, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002402'::uuid, 'c8010000-0000-4000-8000-000000000024'::uuid, 'defense_audit_deficit_rule', 'Establish an independent defense-expenditure efficiency commission and binding multi-year debt-to-GDP reduction path', 1, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002403'::uuid, 'c8010000-0000-4000-8000-000000000024'::uuid, 'public_rd_education_infrastructure', 'Reinvest in STEM/Arab/Haredi workforce integration, public transit, and domestic academic R&D grants', 2, 0)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.civic_proposal_options (id, proposal_id, option_key, option_text, sort_order, vote_count)
VALUES ('c8020000-0000-4000-8000-000000002404'::uuid, 'c8010000-0000-4000-8000-000000000024'::uuid, 'reservist_sme_tax_relief', 'Target fiscal relief toward small businesses, northern/southern rehabilitation, and extended-duty reservist credits', 3, 0)
ON CONFLICT (id) DO NOTHING;
