-- Pictures for news and tips, and a bell alert when a post goes up.
-- Run this once in the Supabase SQL editor, after supabase/news-2026-12.sql.
-- It is safe to run again: nothing already there is changed.
--
-- The site keeps working before this is run: posts simply have no pictures and
-- the "tell everyone" option reports that it is not switched on yet.

-- 1. A cover picture for each post (its address and a short description for
--    people who cannot see it), and when everyone was told about it.
alter table public.news_posts add column if not exists cover_image text;
alter table public.news_posts add column if not exists cover_alt text;
alter table public.news_posts add column if not exists notified_at timestamptz;

alter table public.news_posts drop constraint if exists news_posts_cover_image_check;
alter table public.news_posts add constraint news_posts_cover_image_check
    check (cover_image is null or cover_image ~* '^(https://|/images/)');

alter table public.news_posts drop constraint if exists news_posts_cover_alt_check;
alter table public.news_posts add constraint news_posts_cover_alt_check
    check (cover_alt is null or char_length(cover_alt) <= 160);

-- 2. Where uploaded pictures are kept. Anyone can look at a picture by its
--    address (that is how the website shows it); only full admins add or remove.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-images', 'news-images', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
    set file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "news_images_admin_upload" on storage.objects;
create policy "news_images_admin_upload" on storage.objects
    for insert to authenticated with check (bucket_id = 'news-images' and public.is_admin());

drop policy if exists "news_images_admin_delete" on storage.objects;
create policy "news_images_admin_delete" on storage.objects
    for delete to authenticated using (bucket_id = 'news-images' and public.is_admin());

-- 3. Tell everyone about a post, once. Every approved account (customers,
--    drivers and admins) gets an alert in the bell that opens the post. A post
--    that has already been announced is not announced again, however many times
--    it is edited, taken down or published again.
create or replace function public.announce_news_post(p_post uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
    v_post public.news_posts;
    v_count integer;
begin
    if not public.is_admin() then
        raise exception 'Only a full admin can tell everyone about a post.';
    end if;

    select * into v_post from public.news_posts where id = p_post for update;

    if not found then
        raise exception 'That post does not exist.';
    end if;

    if not v_post.published then
        raise exception 'Publish the post first.';
    end if;

    if v_post.notified_at is not null then
        return 0;
    end if;

    insert into public.notifications (recipient_id, kind, title, body, href, ref_id, dedupe_key)
    select p.id, 'news', left(v_post.title, 200), left(v_post.summary, 300), '/news/' || v_post.slug, v_post.id, 'news-' || v_post.id
    from public.profiles p
    where p.status = 'approved';

    get diagnostics v_count = row_count;

    update public.news_posts set notified_at = now() where id = v_post.id;

    return v_count;
end;
$$;

revoke execute on function public.announce_news_post(uuid) from public, anon;
grant execute on function public.announce_news_post(uuid) to authenticated;

select 'done' as result;
