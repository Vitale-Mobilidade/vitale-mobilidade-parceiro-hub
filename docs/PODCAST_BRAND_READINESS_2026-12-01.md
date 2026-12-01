# Podcast brand-art readiness — 2026-12-01

Authorized by the owner. Migration `0026_podcast_prepared_episodes_brand_art` removed only the final
`(q.prepared_cover_path IS NOT NULL OR q.prepared_instagram_post IS NOT NULL)` condition from
`public.podcast_prepared_episodes`; definition, joins, ordering, `security_invoker=true` and ACL
`{postgres=arwdDxtm/postgres,service_role=arwdDxtm/postgres,sandbox_exec=ar/postgres}` preserved.
`editorial-admin` now confirms each prepared id in the view (`podcast_queue_read_failed` /
`podcast_queue_preparation_unconfirmed`). Only `editorial-admin` was deployed.

Post-apply: ready 118 of 118 pending, 51 released (last 2026-11-28 20:45 UTC), feed/scheduler true,
Instagram false, crons unchanged, `release_next_podcast_episode` md5 `2a67126368027c88ccde614717ff7d75` unchanged.

Rollback: new migration re-creating the view with the condition re-appended to WHERE (same
`WITH (security_invoker = true)`), then redeploy `editorial-admin` from base `d28698a2`.
