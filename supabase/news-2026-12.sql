-- News and tips on the public site, written by admins.
-- Run this once in the Supabase SQL editor. It is safe to run again: nothing
-- already there is changed.

create table if not exists public.news_posts (
    id uuid primary key default gen_random_uuid(),
    slug text not null unique,
    title text not null check (char_length(title) between 1 and 160),
    summary text not null check (char_length(summary) between 1 and 400),
    body text not null check (char_length(body) between 1 and 20000),
    category text not null default 'news' check (category in ('news', 'tips')),
    source_name text,
    source_url text check (source_url is null or source_url ~* '^https?://'),
    published boolean not null default false,
    published_at timestamptz not null default now(),
    created_by uuid references public.profiles (id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table public.news_posts enable row level security;

grant select on public.news_posts to anon, authenticated;
grant insert, update, delete on public.news_posts to authenticated;

-- Anyone, signed in or not, reads what has been published.
drop policy if exists "news_public_read" on public.news_posts;
create policy "news_public_read" on public.news_posts
    for select using (published);

-- Every admin, view-only ones included, can also see drafts.
drop policy if exists "news_staff_read" on public.news_posts;
create policy "news_staff_read" on public.news_posts
    for select to authenticated using (public.is_staff_reader());

-- Only full admins write.
drop policy if exists "news_admin_write" on public.news_posts;
create policy "news_admin_write" on public.news_posts
    for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------
-- Starter posts. News is summarised in our own words with a link to the
-- report it came from.
-- ---------------------------------------------------------------
insert into public.news_posts (slug, title, summary, body, category, source_name, source_url, published, published_at)
values
(
    'lawma-market-bins-free-waste-bags',
    'LAWMA plans 35 new market bins and free waste bags',
    'The Lagos Waste Management Authority says it will put large new bins in busy markets and hand out bags to traders.',
$body$The Lagos Waste Management Authority (LAWMA) plans to deploy 35 new dino bins and give out free waste bags in markets across the state, TVC News reports.

Acting Managing Director Olajuwon Akinyemi announced it during a night-time clean-up along the Lekki-Ajah Expressway. He said the bins are made at LAWMA's headquarters in Ijora-Olopa and will be placed in busy markets.

According to him, the bags should help traders package refuse before collection, reduce loose waste and make evacuation easier for Private Sector Participation (PSP) operators. He asked market leaders and traders to use the designated disposal points.

## If you trade in a market

- Bag your waste before it is collected.
- Take it to the disposal point set aside for your market.$body$,
    'news',
    'TVC News',
    'https://www.tvcnews.tv/lawma-to-deploy-35-new-dino-bins-distribute-free-waste-bags-in-lagos-markets/',
    true,
    '2026-12-02 12:00:00+01'
),
(
    'lagos-60-day-clean-up-residents-ask-faster-collection',
    'Lagos clean-up drive is on as residents ask for faster collection',
    'LAWMA is running a 60-day plan to clear refuse, while people in several areas say they still need regular pickups.',
$body$LAWMA is running a 60-day intervention plan introduced by its Acting Managing Director, Olajuwon Akinyemi, who took office in November. It includes more than 10 regional offices and night-time evacuation along several corridors, according to a News Agency of Nigeria report published by PM News.

Residents in areas including Alimosho, Igando, Isolo and Ikotun asked for collection to become regular again. Some also urged neighbours to put refuse in containers, cooperate with PSP operators and stop dumping on the roads.

The President of the Association of Waste Managers of Nigeria, Dr Olugbenga Adebola, said the association plans to deploy 1,000 electric waste collection trucks in Lagos.

## What you can do

- Keep your refuse in a bin or tied bag until collection.
- Work with your assigned operator and have the waste ready on your pickup day.
- Never leave refuse on the road or in a drain.$body$,
    'news',
    'PM News (NAN)',
    'https://pmnewsnigeria.com/2026/12/06/lagosians-demand-urgent-refuse-clearance-amid-ongoing-lawma-cleanup/',
    true,
    '2026-12-06 12:00:00+01'
),
(
    'rivers-waste-agency-plan-port-harcourt',
    'Rivers waste agency sets out its plan for Port Harcourt',
    'RIWAMA says it will strengthen collection in Port Harcourt and Obio/Akpor and promote recycling.',
$body$The Managing Director of the Rivers State Waste Management Agency (RIWAMA), Dr Ibimina Wokoma, described the agency's plan to students of PAMO University of Medical Sciences during a courtesy visit, Radio Nigeria South-South reports.

The plan includes stronger collection and disposal in Port Harcourt, Obio/Akpor and nearby areas, and taking over collection on the state's gateway sections. It also covers private providers for house-to-house collection, public education, partnerships with schools and universities, and recycling and "waste-to-wealth" work.

Dr Wokoma said waste management is central to preventing disease and protecting the environment.$body$,
    'news',
    'Radio Nigeria South-South',
    'https://radionigeriasouthsouth.gov.ng/?p=8352',
    true,
    '2026-07-17 12:00:00+01'
),
(
    'start-sorting-with-two-bags',
    'Start sorting your waste with just two bags',
    'One bag for things that can be recycled and one for everything else is enough to begin.',
$body$LAWMA has been asking Lagos residents to sort waste where it is produced. You don't need special bins to start. Two bags will do.

## Bag one: things that can be recycled

- Plastic bottles and containers, emptied and rinsed
- Cans and other clean metal
- Cardboard and paper that is dry
- Glass bottles that aren't broken

## Bag two: everything else

- Food leftovers and peels
- Nappies, tissues and other soiled items
- Anything greasy or wet

## Small habits that help

- Flatten boxes and squash bottles so they take less room.
- Keep food out of the first bag. One leaking plate of stew can spoil a bag of clean paper.
- Set batteries, bulbs and old phones aside. They shouldn't go in either bag.
- Wrap broken glass in thick paper before it goes in bag two, so nobody gets cut.$body$,
    'tips',
    'ThisDay: LAWMA on waste sorting',
    'https://www.thisdaylive.com/2026/01/22/lawma-md-advocates-responsible-waste-sorting-disposal-for-circular-economy',
    true,
    '2026-12-12 09:00:00+01'
),
(
    'stop-your-bin-smelling',
    'How to stop your bin smelling in the heat',
    'Most bad smells come from wet food waste. A few cheap habits keep it under control.',
$body$## Keep it dry

- Drain soup and other liquids before throwing food away.
- Wrap peels and leftovers in old newspaper, which soaks up the wet.

## Keep it closed

- Tie each bag before it goes into the outside bin.
- Keep the lid shut, so flies and animals stay out.
- Stand the bin in the shade if you can.

## Keep it clean

- Rinse the bin now and then, and let it dry before you use it again.
- Don't pack it past the top. A bin that can't close will smell and spill.$body$,
    'tips',
    null,
    null,
    true,
    '2026-12-12 08:00:00+01'
),
(
    'december-party-clean-up-checklist',
    'After the December parties: a clean-up checklist',
    'Festive gatherings leave a lot behind. Here is how to clear it without blocking drains or annoying neighbours.',
$body$## Before guests arrive

- Put out more than one bin or large bag where people can see them.
- Keep a separate bag for bottles and cans.

## Afterwards

- Pour out leftover drinks before bagging bottles and cans.
- Bag food waste and tie it the same day.
- Flatten cartons and party packaging.
- Sweep around the gate and check the gutter outside for takeaway packs and sachets.

## Please don't

- Burn the rubbish. The smoke harms you and your neighbours.
- Push waste into drains. It causes flooding when the rains come.
- Pile bags on the roadside. Hold them until your pickup day.$body$,
    'tips',
    null,
    null,
    true,
    '2026-12-12 07:00:00+01'
)
on conflict (slug) do nothing;
