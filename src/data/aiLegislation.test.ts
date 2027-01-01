import { describe, expect, it } from 'vitest';
import {
  AI_FRAMEWORKS,
  AI_FRAMEWORK_RELATIONS,
  CITIZEN_AI_BLUEPRINT,
  filterFrameworkRelations,
} from './aiLegislation';

describe('AI legislation matrix & cross-jurisdiction relationships', () => {
  it('includes all major binding and standard-setting AI frameworks with official https sources', () => {
    expect(AI_FRAMEWORKS.length).toBeGreaterThanOrEqual(6);
    const ids = new Set(AI_FRAMEWORKS.map((f) => f.id));
    expect(ids.has('eu-ai-act')).toBe(true);
    expect(ids.has('us-nist-sectoral')).toBe(true);
    expect(ids.has('us-state-ai-acts')).toBe(true);
    expect(ids.has('coe-ai-convention')).toBe(true);
    expect(ids.has('oecd-hiroshima-bletchley')).toBe(true);
    expect(ids.has('china-cac-genai')).toBe(true);

    for (const fw of AI_FRAMEWORKS) {
      expect(fw.sourceUrl.startsWith('https://')).toBe(true);
      expect(fw.keyProvisions.length).toBeGreaterThanOrEqual(2);
      expect(fw.gaps.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('maintains a valid relationship graph with no dangling framework IDs or self-loops', () => {
    const ids = new Set(AI_FRAMEWORKS.map((f) => f.id));
    const types = new Set(AI_FRAMEWORK_RELATIONS.map((r) => r.type));

    expect(types.has('harmonizes')).toBe(true);
    expect(types.has('operationalizes')).toBe(true);
    expect(types.has('diverges')).toBe(true);
    expect(types.has('extends')).toBe(true);

    for (const rel of AI_FRAMEWORK_RELATIONS) {
      expect(ids.has(rel.fromId)).toBe(true);
      expect(ids.has(rel.toId)).toBe(true);
      expect(rel.fromId).not.toBe(rel.toId);
      expect(rel.explanation.length).toBeGreaterThan(20);
    }
  });

  it('filters relationships by framework ID and relationship type including empty boundaries', () => {
    const all = filterFrameworkRelations('all', 'all');
    expect(all.length).toBe(AI_FRAMEWORK_RELATIONS.length);

    const euOnly = filterFrameworkRelations('eu-ai-act', 'all');
    expect(euOnly.length).toBeGreaterThan(0);
    expect(euOnly.every((r) => r.fromId === 'eu-ai-act' || r.toId === 'eu-ai-act')).toBe(true);

    const diverges = filterFrameworkRelations('eu-ai-act', 'diverges');
    expect(diverges.every((r) => r.type === 'diverges')).toBe(true);

    expect(filterFrameworkRelations('non-existent-id', 'all')).toEqual([]);
  });

  it('defines a source-grounded Citizen AI Legislation Blueprint', () => {
    expect(CITIZEN_AI_BLUEPRINT.length).toBeGreaterThanOrEqual(4);
    for (const plank of CITIZEN_AI_BLUEPRINT) {
      expect(plank.title.length).toBeGreaterThan(5);
      expect(plank.mechanism.length).toBeGreaterThan(15);
      expect(plank.referenceFrameworkIds.length).toBeGreaterThan(0);
    }
  });
});
