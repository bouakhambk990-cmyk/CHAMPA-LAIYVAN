# Security Specification — CHAMPA LAIYVAN Firestore Rules

## 1. Data Invariants
1. A Workspace (`/workspaces/{workspaceId}`) can only be created by an authenticated, email-verified user whose `request.auth.uid == incoming().ownerId` and `incoming().createdAt == request.time`.
2. `LoanContract` (`/workspaces/{workspaceId}/loans/{loanId}`) and `AuditEntry` (`/workspaces/{workspaceId}/auditLogs/{auditId}`) cannot exist without a valid parent `Workspace` (`exists(/databases/.../workspaces/$(workspaceId))`) owned by or shared with the authenticated user.
3. Once a loan reaches the terminal state `status == 'closed'`, non-admin updates to financial balances or schedule are blocked.
4. `AuditEntry` documents are append-only (updates and deletes are strictly denied) to guarantee tamper-proof financial auditing.
5. `ownerId` and `createdAt` are immutable after document creation.

## 2. Adversarial Payloads Tested
1. Unauthenticated read/write to `/workspaces/ws1/loans/LN-1` -> DENIED
2. Unverified email (`email_verified == false`) write -> DENIED
3. Spoofed `ownerId` mismatch (`ownerId != request.auth.uid`) -> DENIED
4. Shadow/ghost field injection (`isAdmin: true` or `extraField: 1`) -> DENIED
5. Oversized ID poisoning (`1500-char` document ID) -> DENIED
6. Client-forged `createdAt` timestamp (`!= request.time`) -> DENIED
7. Invalid status enum (`status: 'forgiven'`) -> DENIED
8. Negative `principalAmount` (`-500000`) -> DENIED
9. Oversized `schedule` array (`> 365` entries) -> DENIED
10. Modifying an `AuditEntry` after creation -> DENIED
11. Modifying a `closed` loan's schedule -> DENIED
12. Cross-workspace read/list by a non-owner/non-member -> DENIED
