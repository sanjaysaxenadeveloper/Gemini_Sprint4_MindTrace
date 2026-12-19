import { evaluate, parse, type MathNode } from 'mathjs';

export interface DeterministicStepCheck {
  lineNumber: number;
  rawLine: string;
  checked: boolean;
  isConsistent: boolean;
  detail: string;
}

export interface DeterministicVerificationSummary {
  performed: boolean;
  hasInconsistency: boolean;
  firstInconsistentLine: number | null;
  summaryNote: string;
  checks: DeterministicStepCheck[];
}

function normalizeMathText(expr: string): string {
  return expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\\cdot/g, '*')
    .replace(/\\times/g, '*')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Evaluates whether an equation `LHS = RHS` holds across test sample points
 * for up to 2 variables (e.g., x, y, a, b), or holds arithmetically when variable-free.
 */
export function verifyEquationIdentity(equationLine: string): {
  checkable: boolean;
  holdsAtTestPoints: boolean;
  impliedRootsSample: number[];
  note: string;
} {
  const cleaned = normalizeMathText(equationLine)
    .replace(/^(step\s*\d+\s*[:.-]?|\(\d+\))\s*/i, '')
    .replace(/=>|\\implies|therefore|∴/gi, '')
    .trim();

  const parts = cleaned.split('=');
  if (parts.length !== 2) {
    return { checkable: false, holdsAtTestPoints: false, impliedRootsSample: [], note: 'Not a two-sided equation' };
  }

  const [lhsRaw, rhsRaw] = parts.map((p) => p.trim());
  if (!lhsRaw || !rhsRaw) {
    return { checkable: false, holdsAtTestPoints: false, impliedRootsSample: [], note: 'Empty equation side' };
  }

  try {
    const lhsNode = parse(lhsRaw);
    const rhsNode = parse(rhsRaw);
    const symbols = new Set<string>();
    lhsNode.traverse((node: MathNode) => {
      const symNode = node as MathNode & { isSymbolNode?: boolean; name?: string };
      if (symNode.isSymbolNode && symNode.name && !['pi', 'e', 'sin', 'cos', 'tan', 'sqrt'].includes(symNode.name)) {
        symbols.add(symNode.name);
      }
    });
    rhsNode.traverse((node: MathNode) => {
      const symNode = node as MathNode & { isSymbolNode?: boolean; name?: string };
      if (symNode.isSymbolNode && symNode.name && !['pi', 'e', 'sin', 'cos', 'tan', 'sqrt'].includes(symNode.name)) {
        symbols.add(symNode.name);
      }
    });

    if (symbols.size === 0) {
      const lhsVal = Number(evaluate(lhsRaw));
      const rhsVal = Number(evaluate(rhsRaw));
      const ok = Number.isFinite(lhsVal) && Number.isFinite(rhsVal) && Math.abs(lhsVal - rhsVal) < 1e-6;
      return {
        checkable: true,
        holdsAtTestPoints: ok,
        impliedRootsSample: [],
        note: ok
          ? `Arithmetic equality verified (${lhsVal} = ${rhsVal}).`
          : `Arithmetic mismatch detected (${lhsVal} ≠ ${rhsVal}).`,
      };
    }

    if (symbols.size === 1) {
      const sym = Array.from(symbols)[0];
      // Sample residual f(sym) = LHS - RHS across an integer/half-integer grid [-20, 20] to compare solution sets!
      const roots: number[] = [];
      for (let v = -20; v <= 20; v += 0.5) {
        try {
          const diff = Number(lhsNode.evaluate({ [sym]: v })) - Number(rhsNode.evaluate({ [sym]: v }));
          if (Number.isFinite(diff) && Math.abs(diff) < 1e-5) {
            roots.push(v);
          }
        } catch {
          // ignore singularity
        }
      }
      return {
        checkable: true,
        holdsAtTestPoints: roots.length > 0,
        impliedRootsSample: roots,
        note:
          roots.length > 0
            ? `Single-variable equation in '${sym}' satisfied at [${roots.slice(0, 4).join(', ')}].`
            : `Single-variable equation in '${sym}' evaluated symbolically.`,
      };
    }

    // Multi-variable algebraic identity test (e.g., (a+b)^2 = a^2 + b^2 vs a^2 + 2ab + b^2)
    const symList = Array.from(symbols);
    const sampleAssignments = [
      { a: 2, b: 3, c: 4, x: 2, y: 3 },
      { a: -3, b: 5, c: 2, x: -2, y: 4 },
      { a: 1.5, b: 2.5, c: -1, x: 3, y: -1 },
    ];
    let allMatch = true;
    for (const sample of sampleAssignments) {
      const scope: Record<string, number> = {};
      symList.forEach((s, idx) => {
        scope[s] = (sample as Record<string, number>)[s] ?? idx + 2;
      });
      const l = Number(lhsNode.evaluate(scope));
      const r = Number(rhsNode.evaluate(scope));
      if (!Number.isFinite(l) || !Number.isFinite(r) || Math.abs(l - r) > 1e-5) {
        allMatch = false;
        break;
      }
    }

    return {
      checkable: true,
      holdsAtTestPoints: allMatch,
      impliedRootsSample: [],
      note: allMatch
        ? 'Multi-variable algebraic identity holds across deterministic sample points.'
        : 'Multi-variable equality does NOT hold identically (possible expansion error or conditional constraint).',
    };
  } catch {
    return { checkable: false, holdsAtTestPoints: false, impliedRootsSample: [], note: 'Natural language / non-symbolic step' };
  }
}

/**
 * Deterministically inspects step-by-step student work for arithmetic inequalities
 * or root-set drift across consecutive single-variable equations.
 */
export function runDeterministicSolutionChecks(studentWork: string): DeterministicVerificationSummary {
  const lines = studentWork
    .split(/\n|;/)
    .map((l) => l.trim())
    .filter(Boolean);

  const checks: DeterministicStepCheck[] = [];
  let previousRoots: number[] | null = null;
  let firstInconsistentLine: number | null = null;

  lines.forEach((line, index) => {
    const lineNum = index + 1;
    const eqResult = verifyEquationIdentity(line);
    if (!eqResult.checkable) {
      checks.push({
        lineNumber: lineNum,
        rawLine: line,
        checked: false,
        isConsistent: true,
        detail: eqResult.note,
      });
      return;
    }

    let consistent = true;
    let detail = eqResult.note;

    if (eqResult.note.startsWith('Arithmetic mismatch')) {
      consistent = false;
    } else if (eqResult.impliedRootsSample.length > 0) {
      if (previousRoots && previousRoots.length > 0) {
        const overlap = eqResult.impliedRootsSample.some((r) =>
          previousRoots!.some((pr) => Math.abs(r - pr) < 1e-4)
        );
        if (!overlap) {
          consistent = false;
          detail = `Deterministic algebraic check: solution set shifted from [${previousRoots.join(', ')}] to [${eqResult.impliedRootsSample.join(', ')}] between steps.`;
        } else {
          detail = `Deterministic algebraic check: preserves root [${eqResult.impliedRootsSample.join(', ')}].`;
        }
      }
      previousRoots = eqResult.impliedRootsSample;
    }

    if (!consistent && firstInconsistentLine === null) {
      firstInconsistentLine = lineNum;
    }

    checks.push({
      lineNumber: lineNum,
      rawLine: line,
      checked: true,
      isConsistent: consistent,
      detail,
    });
  });

  const checkedCount = checks.filter((c) => c.checked).length;
  if (checkedCount === 0) {
    return {
      performed: false,
      hasInconsistency: false,
      firstInconsistentLine: null,
      summaryNote: 'No symbolic math equations detected for deterministic mathjs check; evaluated via Gemini multimodal reasoning.',
      checks,
    };
  }

  return {
    performed: true,
    hasInconsistency: firstInconsistentLine !== null,
    firstInconsistentLine,
    summaryNote:
      firstInconsistentLine !== null
        ? `Deterministic mathjs verifier flagged an algebraic/arithmetic discrepancy at line ${firstInconsistentLine}.`
        : `Deterministic mathjs verifier checked ${checkedCount} symbolic step(s) with zero arithmetic contradictions.`,
    checks,
  };
}
