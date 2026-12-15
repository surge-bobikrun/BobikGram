# BobikGram

BobikGram — Telegram-inspired messenger with Google OAuth, profiles, private chats, communities, polls, media uploads, and settings.

## Deploy

The live frontend is published with GitHub Pages from the repository root. The frontend is in `index.html`.

Supabase project: `kjcmgughjqpurumljpbu`.

## Supabase changes included in this version

The fixes are already applied to the live Supabase project. Reference SQL is in `database/fixes.sql`; the active cleanup Edge Function source is in `supabase/functions/antispam-storage-cleanup/index.ts`.

Important: the owner-history policy is bound to the current project owner UUID. If this database is copied to another account, replace that UUID in the SQL before applying it.

## Fixed in this version

- Chat Realtime subscription cleanup and reconnection catch-up.
- Realtime DELETE event handling with full old-row replica identity.
- Older-message pagination and correct latest-message previews per conversation.
- Refresh of expired signed media URLs.
- Private avatar bucket with profile visibility-aware read policy.
- Storage cleanup queue for deleted message attachments.
- Atomic poll creation (poll and options in one transaction).
- Owner message-history access moved to RLS and SECURITY INVOKER.

JavaScript syntax is checked before each frontend commit. A full real-browser/device test is still required before public production rollout.
