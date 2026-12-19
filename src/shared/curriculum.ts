export interface ConceptNode {
  conceptId: string;
  subject: 'Mathematics' | 'Science';
  topic: string;
  subtopic: string;
  gradeRange: string;
  prerequisites: string[];
  relatedConcepts: string[];
  description: string;
  sampleFormula?: string;
}

export interface MisconceptionTaxonomyItem {
  code: string;
  subject: 'Mathematics' | 'Science';
  category: string;
  title: string;
  typicalPattern: string;
  conceptId: string;
}

export const CURRICULUM_CONCEPTS: ConceptNode[] = [
  // MATHEMATICS PREREQUISITE GRAPH (Classes 6-12)
  {
    conceptId: 'math_arithmetic_ops',
    subject: 'Mathematics',
    topic: 'Arithmetic',
    subtopic: 'Integer Operations & Order of Operations',
    gradeRange: 'Class 6–7',
    prerequisites: [],
    relatedConcepts: ['math_fractions_ratios'],
    description: 'Operations with signed integers, BODMAS/PEMDAS hierarchy, and distributive properties.',
    sampleFormula: 'a(b + c) = ab + ac',
  },
  {
    conceptId: 'math_fractions_ratios',
    subject: 'Mathematics',
    topic: 'Fractions & Ratios',
    subtopic: 'Common Denominators & Proportional Scaling',
    gradeRange: 'Class 6–8',
    prerequisites: ['math_arithmetic_ops'],
    relatedConcepts: ['math_algebraic_expr', 'sci_units_measurement'],
    description: 'Adding rational numbers via LCM, cross-multiplication, and ratio equivalence.',
    sampleFormula: '\\frac{a}{b} + \\frac{c}{d} = \\frac{ad + bc}{bd}',
  },
  {
    conceptId: 'math_algebraic_expr',
    subject: 'Mathematics',
    topic: 'Algebra',
    subtopic: 'Algebraic Expressions & Identities',
    gradeRange: 'Class 7–9',
    prerequisites: ['math_fractions_ratios'],
    relatedConcepts: ['math_linear_eq', 'math_polynomials'],
    description: 'Combining like terms, expanding binomial squares, and factoring algebraic expressions.',
    sampleFormula: '(a + b)^2 = a^2 + 2ab + b^2',
  },
  {
    conceptId: 'math_linear_eq',
    subject: 'Mathematics',
    topic: 'Equations',
    subtopic: 'Linear Equations in One & Two Variables',
    gradeRange: 'Class 8–10',
    prerequisites: ['math_algebraic_expr'],
    relatedConcepts: ['math_quadratic_eq', 'sci_kinematics'],
    description: 'Balancing equations, transposition rules, and simultaneous linear systems.',
    sampleFormula: 'ax + b = c \\implies x = \\frac{c - b}{a}',
  },
  {
    conceptId: 'math_quadratic_eq',
    subject: 'Mathematics',
    topic: 'Equations',
    subtopic: 'Quadratic Equations & Discriminant Nature',
    gradeRange: 'Class 10–11',
    prerequisites: ['math_linear_eq'],
    relatedConcepts: ['math_trigonometry', 'sci_kinematics'],
    description: 'Factoring quadratics, completing the square, and applying the quadratic formula.',
    sampleFormula: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
  },
  {
    conceptId: 'math_geometry_triangles',
    subject: 'Mathematics',
    topic: 'Geometry',
    subtopic: 'Congruence, Similarity & Pythagoras Theorem',
    gradeRange: 'Class 7–10',
    prerequisites: ['math_fractions_ratios'],
    relatedConcepts: ['math_trigonometry'],
    description: 'Triangle similarity ratios, angle sum invariants, and right-triangle metric relations.',
    sampleFormula: 'a^2 + b^2 = c^2',
  },
  {
    conceptId: 'math_trigonometry',
    subject: 'Mathematics',
    topic: 'Trigonometry',
    subtopic: 'Trigonometric Ratios & Identities',
    gradeRange: 'Class 10–12',
    prerequisites: ['math_geometry_triangles', 'math_algebraic_expr'],
    relatedConcepts: ['sci_forces_newton'],
    description: 'Unit circle ratios, Pythagorean trigonometric identities, and angle elevation problems.',
    sampleFormula: '\\sin^2\\theta + \\cos^2\\theta = 1',
  },
  {
    conceptId: 'math_statistics_prob',
    subject: 'Mathematics',
    topic: 'Statistics & Probability',
    subtopic: 'Central Tendency, Variance & Conditional Probability',
    gradeRange: 'Class 8–12',
    prerequisites: ['math_fractions_ratios'],
    relatedConcepts: ['sci_experimental_method'],
    description: 'Grouped mean/median, dispersion, and independent vs conditional events.',
    sampleFormula: 'P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}',
  },

  // SCIENCE PREREQUISITE GRAPH (Classes 6-12)
  {
    conceptId: 'sci_units_measurement',
    subject: 'Science',
    topic: 'Units & Measurements',
    subtopic: 'SI Units, Dimensional Consistency & Conversions',
    gradeRange: 'Class 6–11',
    prerequisites: ['math_fractions_ratios'],
    relatedConcepts: ['sci_kinematics', 'sci_stoichiometry'],
    description: 'SI base units, prefix conversions (cm to m, g to kg), and dimensional homogeneity.',
    sampleFormula: '1\\text{ km/h} = \\frac{5}{18}\\text{ m/s}',
  },
  {
    conceptId: 'sci_kinematics',
    subject: 'Science',
    topic: 'Motion & Kinematics',
    subtopic: 'Velocity, Acceleration & Equations of Motion',
    gradeRange: 'Class 9–11',
    prerequisites: ['sci_units_measurement', 'math_linear_eq'],
    relatedConcepts: ['sci_forces_newton'],
    description: 'Displacement vs distance, vector signs, and uniform acceleration graphs.',
    sampleFormula: 's = ut + \\frac{1}{2}at^2',
  },
  {
    conceptId: 'sci_forces_newton',
    subject: 'Science',
    topic: 'Laws of Motion',
    subtopic: 'Free-Body Diagrams, Net Force & Friction',
    gradeRange: 'Class 9–11',
    prerequisites: ['sci_kinematics'],
    relatedConcepts: ['sci_electricity_ohm'],
    description: 'Newtonian inertia, vector net force summation, and action-reaction pairs.',
    sampleFormula: '\\sum \\vec{F} = m\\vec{a}',
  },
  {
    conceptId: 'sci_electricity_ohm',
    subject: 'Science',
    topic: 'Electricity',
    subtopic: "Ohm's Law & Series/Parallel Circuits",
    gradeRange: 'Class 10–12',
    prerequisites: ['sci_units_measurement', 'math_fractions_ratios'],
    relatedConcepts: ['sci_forces_newton'],
    description: 'Potential difference, current distribution, and equivalent resistance networks.',
    sampleFormula: '\\frac{1}{R_{eq}} = \\frac{1}{R_1} + \\frac{1}{R_2}',
  },
  {
    conceptId: 'sci_chemical_equations',
    subject: 'Science',
    topic: 'Chemical Reactions',
    subtopic: 'Conservation of Mass & Stoichiometric Balancing',
    gradeRange: 'Class 8–11',
    prerequisites: ['sci_units_measurement'],
    relatedConcepts: ['sci_acids_bases'],
    description: 'Balancing coefficients without altering chemical subscripts; molar ratios.',
    sampleFormula: '2\\text{H}_2 + \\text{O}_2 \\rightarrow 2\\text{H}_2\\text{O}',
  },
  {
    conceptId: 'sci_cell_processes',
    subject: 'Science',
    topic: 'Life Processes',
    subtopic: 'Cellular Respiration, Photosynthesis & Transport',
    gradeRange: 'Class 7–11',
    prerequisites: ['sci_chemical_equations'],
    relatedConcepts: ['sci_experimental_method'],
    description: 'ATP synthesis, xylem/phloem vascular transport, and gas exchange gradients.',
    sampleFormula: '\\text{C}_6\\text{H}_{12}\\text{O}_6 + 6\\text{O}_2 \\rightarrow 6\\text{CO}_2 + 6\\text{H}_2\\text{O}',
  },
];

export const MISCONCEPTION_TAXONOMY: MisconceptionTaxonomyItem[] = [
  {
    code: 'MATH-ALG-01',
    subject: 'Mathematics',
    category: 'Algebra',
    title: "Freshman's Dream Binomial Expansion",
    typicalPattern: 'Writing (a + b)^2 = a^2 + b^2 and omitting the middle 2ab cross-term.',
    conceptId: 'math_algebraic_expr',
  },
  {
    code: 'MATH-EQ-01',
    subject: 'Mathematics',
    category: 'Equations',
    title: 'Transposition Sign Reversal Omission',
    typicalPattern: 'Moving an additive term across "=" without inverting its sign.',
    conceptId: 'math_linear_eq',
  },
  {
    code: 'MATH-FRAC-01',
    subject: 'Mathematics',
    category: 'Fractions',
    title: 'Direct Denominator Addition',
    typicalPattern: 'Computing a/b + c/d as (a+c)/(b+d) without finding a common denominator.',
    conceptId: 'math_fractions_ratios',
  },
  {
    code: 'MATH-QUAD-01',
    subject: 'Mathematics',
    category: 'Equations',
    title: 'Partial Division in Quadratic Formula',
    typicalPattern: 'Dividing only the discriminant root by 2a instead of the entire (-b ± √Δ) numerator.',
    conceptId: 'math_quadratic_eq',
  },
  {
    code: 'MATH-TRIG-01',
    subject: 'Mathematics',
    category: 'Trigonometry',
    title: 'Hypotenuse-Adjacent Confusion',
    typicalPattern: 'Swapping opposite/adjacent sides relative to the reference angle θ.',
    conceptId: 'math_trigonometry',
  },
  {
    code: 'SCI-UNIT-01',
    subject: 'Science',
    category: 'Units and measurements',
    title: 'Unconverted Non-SI Units in Formula Application',
    typicalPattern: 'Substituting km/h together with seconds or cm with Newtons without SI conversion.',
    conceptId: 'sci_units_measurement',
  },
  {
    code: 'SCI-KIN-01',
    subject: 'Science',
    category: 'Conceptual misunderstanding',
    title: 'Zero Velocity Implies Zero Acceleration Fallacy',
    typicalPattern: 'Assuming acceleration at maximum projectile height is zero because vertical velocity is zero.',
    conceptId: 'sci_kinematics',
  },
  {
    code: 'SCI-ELEC-01',
    subject: 'Science',
    category: 'Formula application',
    title: 'Uninverted Parallel Resistance Reciprocal',
    typicalPattern: 'Computing 1/R1 + 1/R2 and reporting the reciprocal sum directly as R_eq.',
    conceptId: 'sci_electricity_ohm',
  },
  {
    code: 'SCI-CHEM-01',
    subject: 'Science',
    category: 'Scientific reasoning',
    title: 'Subscript Mutation During Equation Balancing',
    typicalPattern: 'Changing H2O to H2O2 to balance oxygen atoms instead of adjusting stoichiometric coefficients.',
    conceptId: 'sci_chemical_equations',
  },
];

export function findConceptById(conceptId: string): ConceptNode | undefined {
  return CURRICULUM_CONCEPTS.find((c) => c.conceptId === conceptId);
}

export function getPrerequisiteChain(conceptId: string): ConceptNode[] {
  const visited = new Set<string>();
  const chain: ConceptNode[] = [];

  function dfs(id: string) {
    const node = findConceptById(id);
    if (!node) return;
    for (const prereqId of node.prerequisites) {
      if (!visited.has(prereqId)) {
        visited.add(prereqId);
        dfs(prereqId);
        const prereqNode = findConceptById(prereqId);
        if (prereqNode) chain.push(prereqNode);
      }
    }
  }

  dfs(conceptId);
  return chain;
}

export function findWeakPrerequisiteFoundations(
  conceptId: string,
  masteryByConceptId: Record<string, number>,
  threshold = 65
): ConceptNode[] {
  const prereqs = getPrerequisiteChain(conceptId);
  return prereqs.filter((node) => (masteryByConceptId[node.conceptId] ?? 0) < threshold);
}

/**
 * Explainable Bayesian-inspired weighted mastery update using observed evidence.
 */
export function computeUpdatedMastery(params: {
  previousScore: number;
  evidenceCount: number;
  accuracyRatio: number; // 0.0 to 1.0
  difficultyWeight?: number; // 0.8 to 1.3
  hintsUsed?: number;
}): { masteryScore: number; status: 'needs_foundation' | 'learning' | 'proficient' | 'mastered'; revisionRecommended: boolean } {
  const { previousScore, evidenceCount, accuracyRatio, difficultyWeight = 1.0, hintsUsed = 0 } = params;
  const hintPenalty = Math.min(0.25, hintsUsed * 0.08);
  const effectiveObservation = Math.max(0, Math.min(100, (accuracyRatio - hintPenalty) * 100 * difficultyWeight));

  const alpha = evidenceCount === 0 ? 0.65 : Math.max(0.22, 1 / (evidenceCount + 1.5));
  const rawNext = previousScore * (1 - alpha) + effectiveObservation * alpha;
  const masteryScore = Math.round(Math.max(5, Math.min(100, rawNext)));

  let status: 'needs_foundation' | 'learning' | 'proficient' | 'mastered' = 'learning';
  if (masteryScore < 45) status = 'needs_foundation';
  else if (masteryScore < 70) status = 'learning';
  else if (masteryScore < 88) status = 'proficient';
  else status = 'mastered';

  return {
    masteryScore,
    status,
    revisionRecommended: masteryScore < 65 || accuracyRatio < 0.6,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
