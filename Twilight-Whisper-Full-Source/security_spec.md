# Security Specification — Twilight Whisper Firestore Rules

## 1. Data Invariants

1. **Zero Public Writes**: No unauthenticated client can directly create, update, or delete any document in `characters`, `siteSettings`, `media`, `character_vault`, or `admin_vault`. Every write requires either a verified server atomic batch (`server_tickets` + SHA-256 proof against unreadable `server_gate/proof`) or a verified platform admin (`email_verified == true`).
2. **Hidden Character Isolation**: Public reads on `/characters/{characterId}` strictly enforce `resource.data.isVisible == true`. Hidden or deleted characters are completely inaccessible to public clients.
3. **Credential & Proof Secrecy**: `/server_gate/{gateId}` and `/server_tickets/{ticketId}` enforce `allow read: if false;`. `/admin_vault/{vaultKey}` forbids `list` and enforces SHA-256 proof of the server-only 256-bit `vaultKey` on `get`.
4. **Immutable Creation Timestamps**: `createdAt` is verified against `request.time` on create and locked (`incoming().createdAt == existing().createdAt`) on update.
5. **Bounded Arrays & Strings**: Every string has strict `.size()` limits; `roleplayLinks` is capped at 10 items with first-element structural validation; all path IDs satisfy `^[a-zA-Z0-9_\-]+$` and `<= 128` chars.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Direct Public Character Create** (`POST /characters/fake1` without `server_tickets` batch) -> `PERMISSION_DENIED`.
2. **Shadow Field Injection** (`characters/c1` with extra `isAdmin: true` field) -> `PERMISSION_DENIED` (`hasOnly` check).
3. **Hidden Character Read Leak** (`GET /characters/hidden1` where `isVisible: false`) -> `PERMISSION_DENIED`.
4. **Forged Ticket Replay** (`characters/c1` referencing an old `lastTicketId` from another request where `createdAt != request.time`) -> `PERMISSION_DENIED`.
5. **Cross-Document Ticket Reuse** (`server_tickets/t1` with `targetId: "c1"` used to write `characters/c2`) -> `PERMISSION_DENIED`.
6. **Admin Vault Listing** (`LIST /admin_vault`) -> `PERMISSION_DENIED`.
7. **Server Gate Exfiltration** (`GET /server_gate/proof`) -> `PERMISSION_DENIED`.
8. **Server Ticket Exfiltration** (`GET /server_tickets/t1`) -> `PERMISSION_DENIED`.
9. **Oversized String / Resource Poisoning** (`characters/c1` with 200KB `name` or 1.5KB `characterId`) -> `PERMISSION_DENIED`.
10. **Unbounded Array Flood** (`characters/c1` with 25 items in `roleplayLinks`) -> `PERMISSION_DENIED`.
11. **Backdated Timestamp Tampering** (`characters/c1` updating `createdAt` or setting `updatedAt` to a past timestamp) -> `PERMISSION_DENIED`.
12. **Unverified Admin Email Spoof** (`request.auth.token.email == 'kaiyeuminh@gmail.com'` with `email_verified: false`) -> `PERMISSION_DENIED`.
