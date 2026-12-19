import { describe, expect, it } from 'vitest';
import {
  runDeterministicSolutionChecks,
  verifyEquationIdentity,
} from './deterministicMath.ts';
import {
  computeUpdatedMastery,
  cosineSimilarity,
  findWeakPrerequisiteFoundations,
  getPrerequisiteChain,
} from './curriculum.ts';

describe('MindTrace Deterministic Math & Step Verifier', () => {
  it('verifies valid multi-variable algebraic identities across sample points', () => {
    const check = verifyEquationIdentity('(a + b)^2 = a^2 + 2*a*b + b^2');
    expect(check.checkable).toBe(true);
    expect(check.holdsAtTestPoints).toBe(true);
  });

  it("detects Freshman's Dream binomial expansion error ((a + b)^2 = a^2 + b^2)", () => {
    const check = verifyEquationIdentity('(a + b)^2 = a^2 + b^2');
    expect(check.checkable).toBe(true);
    expect(check.holdsAtTestPoints).toBe(false);
  });

  it('detects root-set shift when (x + 4)^2 = 25 is expanded without 2ab term', () => {
    const binomialStepError = [
      '(x + 4)^2 = 25',
      'x^2 + 16 = 25',
      'x = 3',
    ].join('\n');

    const result = runDeterministicSolutionChecks(binomialStepError);
    expect(result.performed).toBe(true);
    expect(result.hasInconsistency).toBe(true);
    expect(result.firstInconsistentLine).toBe(2);
  });

  it('verifies multi-step root preservation on a valid linear equation solution', () => {
    const validSolution = [
      '3*x - 7 = 14',
      '3*x = 21',
      'x = 7',
    ].join('\n');

    const result = runDeterministicSolutionChecks(validSolution);
    expect(result.performed).toBe(true);
    expect(result.hasInconsistency).toBe(false);
    expect(result.firstInconsistentLine).toBeNull();
  });

  it('pinpoints exact first incorrect step on a sign transposition mistake', () => {
    const faultySolution = [
      '2*x + 5 = 13',
      '2*x = 18',
      'x = 9',
    ].join('\n');

    const result = runDeterministicSolutionChecks(faultySolution);
    expect(result.hasInconsistency).toBe(true);
    expect(result.firstInconsistentLine).toBe(2);
  });

  it('detects arithmetic calculation error in constant evaluation', () => {
    const arithmeticMistake = '12 + 15 = 29';
    const result = runDeterministicSolutionChecks(arithmeticMistake);
    expect(result.hasInconsistency).toBe(true);
    expect(result.firstInconsistentLine).toBe(1);
  });
});

describe('MindTrace Curriculum Knowledge Graph & Mastery Engine', () => {
  it('resolves full transitive prerequisite chain for Quadratic Equations', () => {
    const chain = getPrerequisiteChain('math_quadratic_eq');
    const ids = chain.map((c) => c.conceptId);
    expect(ids).toContain('math_algebraic_expr');
    expect(ids).toContain('math_linear_eq');
    expect(ids).toContain('math_arithmetic_ops');
  });

  it('identifies weak foundational prerequisites below threshold', () => {
    const weak = findWeakPrerequisiteFoundations(
      'math_quadratic_eq',
      {
        math_arithmetic_ops: 88,
        math_fractions_ratios: 82,
        math_algebraic_expr: 42,
        math_linear_eq: 76,
      },
      65
    );
    expect(weak.some((c) => c.conceptId === 'math_algebraic_expr')).toBe(true);
    expect(weak.some((c) => c.conceptId === 'math_arithmetic_ops')).toBe(false);
  });

  it('updates mastery scores monotonically with hint penalties and accuracy weights', () => {
    const improved = computeUpdatedMastery({
      previousScore: 50,
      evidenceCount: 2,
      accuracyRatio: 1.0,
      hintsUsed: 0,
      difficultyWeight: 1.2,
    });
    expect(improved.masteryScore).toBeGreaterThan(50);

    const regressed = computeUpdatedMastery({
      previousScore: 70,
      evidenceCount: 3,
      accuracyRatio: 0.0,
      hintsUsed: 3,
      difficultyWeight: 1.0,
    });
    expect(regressed.masteryScore).toBeLessThan(70);
  });

  it('computes accurate cosine similarity for Personal Textbook Vector RAG retrieval', () => {
    const identical = cosineSimilarity([0.6, 0.8, 0], [0.6, 0.8, 0]);
    const orthogonal = cosineSimilarity([1, 0, 0], [0, 1, 0]);
    expect(identical).toBeCloseTo(1.0, 5);
    expect(orthogonal).toBeCloseTo(0.0, 5);
  });
});
