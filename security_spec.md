# Security Specification — CHAMPA LAIYVAN Firestore Rules (Simplified Auth)

## 1. Access Model
- Authentication uses Firebase Auth (Google Sign-In).
- Any unauthenticated request (`request.auth == null`) is denied across all paths.
- Once signed in (`request.auth != null`), users can immediately read and write documents under `workspaces/{workspaceId}` and `workspaces/{workspaceId}/{document=**}` (loans, auditLogs, settings, operatingExpenses, pnlCarryForwards), with workspace ID path validation (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
- All paths outside `/test/connection` and `/workspaces/{workspaceId}` remain default-denied.

## 2. Notes
- Complex `members`, `emailInvites`, `userMemberships`, `userInvites`, `ownerId`, and role checks were intentionally removed at the user's request so authenticated staff can create/manage loans without permission blocks.
- Users should review and add stricter workspace membership/role scoping before sharing the app publicly outside their trusted team.
