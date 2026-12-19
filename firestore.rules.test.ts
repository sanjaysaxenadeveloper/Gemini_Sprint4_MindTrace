import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftRulesPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

function loadActiveRules(): string {
  if (fs.existsSync(rulesPath)) {
    return fs.readFileSync(rulesPath, 'utf8');
  }
  return fs.readFileSync(draftRulesPath, 'utf8');
}

describe('MindTrace AI Hardened Firestore Security Rules & Dirty Dozen Invariants', () => {
  const rules = loadActiveRules();
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  it('enforces rules_version = 2 and global default-deny catch-all', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toMatch(/match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    const firestorePaths = Object.keys(blueprint.firestore);
    expect(firestorePaths.length).toBeGreaterThanOrEqual(20);
    for (const collectionPath of firestorePaths) {
      const segments = collectionPath.split('/').filter(Boolean);
      const leafCollection = segments[segments.length - 2];
      expect(rules).toContain(`match /${leafCollection}/`);
    }
  });

  it('Dirty Dozen #1 & #2: blocks self-assigned super_admin role and ghost fields via hasOnly', () => {
    expect(rules).toContain("request.auth.uid == userId && incoming().role == 'student' && incoming().planTier == 'free'");
    expect(rules).toContain('incoming().role == existing().role');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly');
  });

  it('Dirty Dozen #3: blocks unverified email spoofing on bootstrapped admin checks', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain("request.auth.token.email == 'devstar4813@gcplab.me'");
  });

  it('Dirty Dozen #4: isolates PII in /users/{userId}/private/{docId} to owner or admin only', () => {
    expect(rules).toContain("match /private/{docId}");
    expect(rules).toContain("docId == 'info'");
    expect(rules).toContain('allow list: if false;');
  });

  it('Dirty Dozen #5 & #6: enforces tenant isolation for educators and deterministic guardian links for parents', () => {
    expect(rules).toContain('isSameInstitutionEducator(existing().institutionId)');
    expect(rules).toContain("isAuthorizedGuardian(existing().studentUid)");
    expect(rules).toContain("request.auth.uid + '_' + studentUid");
  });

  it('Dirty Dozen #7: enforces server temporal integrity (request.time) on create and update', () => {
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');
    expect(rules).toContain('incoming().createdAt == existing().createdAt');
  });

  it('Dirty Dozen #8: enforces terminal state locking on completed practice sessions and closed assignments', () => {
    expect(rules).toContain("existing().status != 'completed'");
    expect(rules).toContain("existing().status != 'closed'");
  });

  it('Dirty Dozen #9: enforces Master Gate parent document verification on subcollections', () => {
    expect(rules).toContain('exists(/databases/$(database)/documents/tutor_conversations/$(conversationId))');
    expect(rules).toContain('exists(/databases/$(database)/documents/textbook_documents/$(docId))');
  });

  it('Dirty Dozen #10 & #11: enforces ID regex hardening, string/list bounds, and identity binding', () => {
    expect(rules).toContain("id.matches('^[a-zA-Z0-9_\\\\-]+$')");
    expect(rules).toContain('incoming().studentUid == request.auth.uid');
  });

  it('Dirty Dozen #12: guarantees audit_logs immutability (no update or delete)', () => {
    const auditBlock = rules.slice(rules.indexOf('match /audit_logs/{logId}'));
    expect(auditBlock).toContain('allow update: if false;');
    expect(auditBlock).toContain('allow delete: if false;');
  });
});
