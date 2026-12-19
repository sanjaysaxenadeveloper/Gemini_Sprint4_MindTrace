# MindTrace AI — Phase 0 Security Specification & Threat Model

## 1. Core Data Invariants

1. **Default-Deny & Verified Identity**: Unauthenticated requests and unverified email accounts (`email_verified != true`) cannot mutate any collection. All paths not explicitly matched fall into the global default-deny catch-all (`allow read, write: if false`).
2. **PII Split-Collection Isolation**: Personal identifiable information (`email`, `guardianLinkCode`, `consentGranted`, accessibility preferences) is isolated in `/users/{userId}/private/{docId}` (`docId == 'info'`), readable and writable strictly by the owner (`request.auth.uid == userId`) or a verified platform administrator (`isAdmin()`).
3. **Zero Self-Assigned Privilege Escalation**: During `/users/{userId}` creation, non-admin users can only register with `role == 'student'`. Modifying `role` or `planTier` on an existing `/users/{userId}` profile is strictly blocked for non-admins via action-based `affectedKeys().hasOnly(...)` guards.
4. **Master Gate Subcollection Ownership**: Subcollections (`/tutor_conversations/{conversationId}/messages/{messageId}` and `/textbook_documents/{docId}/chunks/{chunkId}`) enforce synchronous relational ownership via `exists()` and `get()` against their parent document.
5. **Tenant & Guardian Isolation**:
   - Parents can only read learning records (`solution_analyses`, `misconceptions`, `concept_mastery`, `practice_sessions`, `assessment_attempts`, `study_plans`) for a `studentUid` when an active deterministic link `/guardian_links/{parentUid}_{studentUid}` exists with `status == 'active'`.
   - Teachers and Institution Admins can only access records belonging to their exact `institutionId` (`institutionId != '' && educator.institutionId == resource.data.institutionId`).
6. **Temporal Integrity & Immutable Fields**: Every `create` operation enforces `createdAt == request.time` (and `updatedAt == request.time` where applicable). Every `update` operation enforces `createdAt == existing().createdAt`, immutable `uid`/`studentUid`/`ownerUid`, and `updatedAt == request.time`.
7. **Terminal State Locking**: Once a `practice_sessions` document reaches `status == 'completed'` or an `assignments` document reaches `status == 'closed'`, non-admin updates are rejected.
8. **Immutable Audit Logs**: `/audit_logs/{logId}` allows verified creation matching `actorUid == request.auth.uid` and admin-only reads, with `allow update, delete: if false`.

---

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Payload 1 — Privilege Escalation on Registration**: User `uid_attacker` creates `/users/uid_attacker` with `role: "super_admin"`. Expected: `PERMISSION_DENIED`.
2. **Payload 2 — Shadow Field Injection**: User `uid_student` updates `/users/uid_student` adding ghost field `isVerifiedAdmin: true`. Expected: `PERMISSION_DENIED` (`hasOnly` rejection).
3. **Payload 3 — Unverified Email Spoofing**: Attacker with `email: "devstar4813@gcplab.me"` and `email_verified: false` attempts to read `/audit_logs/log_1`. Expected: `PERMISSION_DENIED`.
4. **Payload 4 — PII Blanket Scraping**: Authenticated user `uid_other` attempts `get` on `/users/uid_victim/private/info`. Expected: `PERMISSION_DENIED`.
5. **Payload 5 — Cross-Tenant Teacher Read**: Teacher in `inst_alpha` queries `/solution_analyses` belonging to `inst_beta`. Expected: `PERMISSION_DENIED`.
6. **Payload 6 — Unauthorized Parent Access**: User with `role: "parent"` attempts to list `/misconceptions` for `uid_child` without an active `/guardian_links/{parentUid}_{uid_child}` document. Expected: `PERMISSION_DENIED`.
7. **Payload 7 — Client Timestamp Forgery**: Student creates `/study_plans/plan_1` with a forged past timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
8. **Payload 8 — Terminal State Re-opening**: Student attempts to update `correctCount` on a `/practice_sessions/sess_1` document whose `existing().status == 'completed'`. Expected: `PERMISSION_DENIED`.
9. **Payload 9 — Orphaned Subcollection Write**: User attempts to write `/tutor_conversations/nonexistent_conv/messages/msg_1` where parent conversation does not exist or belongs to another student. Expected: `PERMISSION_DENIED`.
10. **Payload 10 — ID Poisoning / Resource Exhaustion**: Attacker attempts to create `/study_plans/{200_char_junk_id$$$}` or injects a 20,000-character `title`. Expected: `PERMISSION_DENIED`.
11. **Payload 11 — Identity Spoofing on Solution Submission**: User `uid_a` submits `/solution_analyses/sol_1` with `studentUid: "uid_b"`. Expected: `PERMISSION_DENIED`.
12. **Payload 12 — Audit Log Tampering**: User or admin attempts `update` or `delete` on `/audit_logs/log_1`. Expected: `PERMISSION_DENIED`.
