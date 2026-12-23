-- Wave 2A: Add single JSONB column on civic_proposals for structured AI analysis & context pack (0 new tables).
alter table public.civic_proposals
  add column if not exists ai_analysis jsonb;

comment on column public.civic_proposals.ai_analysis is
  'Structured civic context pack: summary, keyPoints, biasCheck, argsFor, argsAgainst, sources, confidence, generatedAt.';
