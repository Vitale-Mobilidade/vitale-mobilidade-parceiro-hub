CREATE OR REPLACE VIEW public.podcast_prepared_episodes WITH (security_invoker = true) AS
 SELECT q.youtube_id,
    q.title,
    v.published_on,
    q.source_folder_created_at,
    row_number() OVER (ORDER BY (COALESCE(q.source_folder_created_at > history.last_release, false)) DESC, (
        CASE
            WHEN q.source_folder_created_at > history.last_release THEN q.source_folder_created_at
            ELSE NULL::timestamp with time zone
        END) DESC NULLS LAST, v.published_on DESC NULLS LAST, q.source_folder_created_at DESC NULLS LAST, q.created_at DESC, q.youtube_id) AS "position"
   FROM public.podcast_episode_queue q
     JOIN public.editorial_videos v USING (youtube_id)
     JOIN public.editorial_articles a ON a.video_id = v.youtube_id AND a.status = 'published'::text AND a.slug IS NOT NULL AND a.published_at <= now() AND a.updated_at = q.prepared_article_version
     CROSS JOIN ( SELECT max(podcast_episode_queue.released_at) AS last_release
           FROM public.podcast_episode_queue) history
  WHERE q.released_at IS NULL AND q.release_at IS NULL AND v.status = 'active'::text;