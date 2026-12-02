# Security Specification — KovaCRM Firestore Rules

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is strictly denied (`allow read, write: if false`).
2. **Verified Identity**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: User email, TOTP 2FA secret, and weekly report email are isolated inside `/users/{userId}/private/{docId}` and readable/writable exclusively by the owning user (`request.auth.uid == userId`).
4. **Role Escalation Prevention**: Users cannot self-assign `role: "manager"` on profile creation unless they match the bootstrapped verified admin email (`taminhnghia.com@gmail.com`). Users cannot mutate their own `role` field on update.
5. **Owner-Scoped Collections & Secure List Queries**: Every `leads`, `campaigns`, `orders`, `tasks`, and `notifications` document is bound to `ownerId == request.auth.uid`. `allow list` strictly evaluates `resource.data.ownerId == request.auth.uid || isBootstrappedAdmin()` with zero DB reads (`get`/`exists`).
6. **Terminal State Locking**: Once an `Order` reaches `orderStatus in ['completed', 'cancelled']` or a `Campaign` reaches `status == 'completed'`, non-admin updates are blocked.
7. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` timestamps must equal `request.time`. All string fields enforce `.size()` bounds, arrays enforce `.size() <= MAX` with element checks, and every `update` uses action-based `affectedKeys().hasOnly([...])` wrapped in `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Lead Read**: `GET /leads/lead_1` with `auth = null`.
2. **Cross-User PII Theft**: User B attempts `GET /users/userA/private/security`.
3. **Self-Assigned Manager Escalation**: Non-admin User B attempts `CREATE /users/userB` with `role: "manager"`.
4. **Role Tampering on Update**: Staff User B attempts `UPDATE /users/userB` changing `role` from `"staff"` to `"manager"`.
5. **Shadow Ghost Field Injection**: User A attempts `CREATE /leads/lead_2` with extra field `isVerified: true`.
6. **Spoofed Owner ID**: User A attempts `CREATE /orders/ord_1` with `ownerId: "userB"`.
7. **Resource Exhaustion / Oversized ID**: User A attempts `CREATE /leads/${'a'.repeat(300)}` with a 300-char doc ID.
8. **Value Poisoning on Update**: User A attempts `UPDATE /orders/ord_1` setting `orderStatus: 12345` or a 10KB string.
9. **Terminal State Violation**: Non-admin User A attempts `UPDATE /orders/ord_completed` where `existing().orderStatus == "completed"`.
10. **Unbounded Tag Array Attack**: User A attempts `CREATE /leads/lead_3` with 25 tags (`tags.size() > 10`).
11. **Backdated Timestamp Spoofing**: User A attempts `CREATE /tasks/task_1` with client-provided `createdAt` != `request.time`.
12. **Unverified Admin Email Spoof**: Request with `email: "taminhnghia.com@gmail.com"` and `email_verified: false` attempts `LIST /leads`.
