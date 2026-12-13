-- Which Telegram chat belongs to which admin, for the "Connect Telegram"
-- button. Safe to run more than once. Run it in the Supabase SQL editor.

create table if not exists public.telegram_links (
    profile_id uuid primary key references public.profiles (id) on delete cascade,
    chat_id bigint unique,
    chat_name text,
    -- The one-time code carried inside the "Connect Telegram" link.
    link_code text unique,
    code_expires_at timestamptz,
    linked_at timestamptz
);

-- Only the server, using the service role key, reads or writes this table, so
-- there are deliberately no policies for signed in or signed out visitors.
alter table public.telegram_links enable row level security;
revoke all on public.telegram_links from anon, authenticated;
grant select, insert, update, delete on public.telegram_links to service_role;
