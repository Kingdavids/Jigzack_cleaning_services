-- Covers for the existing posts, and three new posts as DRAFTS.
-- Run supabase/news-images-2026-12.sql first, then this once in the Supabase
-- SQL editor. It is safe to run again: nothing already there is changed.
--
-- The new posts are not published. Open Admin, News, read each one, change what
-- you like, then press "Publish and tell everyone" (or "Publish quietly").
-- The news is summarised in our own words with a link to the report it came
-- from. The pictures are our own field photos (public/images/field).

-- 1. Covers for the posts already on the site, only where none has been set.
update public.news_posts set cover_image = '/images/field/commercial-bins-1.jpg', cover_alt = 'A crew emptying large green bins into a collection truck outside a medical centre'
    where slug = 'lawma-market-bins-free-waste-bags' and cover_image is null;
update public.news_posts set cover_image = '/images/field/roadside-1.jpg', cover_alt = 'A crew clearing bagged refuse beside a compactor truck on a Lagos road'
    where slug = 'lagos-60-day-clean-up-residents-ask-faster-collection' and cover_image is null;
update public.news_posts set cover_image = '/images/field/truck-side.jpg', cover_alt = 'A Jigzack collection truck'
    where slug = 'rivers-waste-agency-plan-port-harcourt' and cover_image is null;
update public.news_posts set cover_image = '/images/field/plastics-truck.jpg', cover_alt = 'A crew loading bagged plastic bottles into a collection truck'
    where slug = 'start-sorting-with-two-bags' and cover_image is null;
update public.news_posts set cover_image = '/images/field/bins-domestic.jpg', cover_alt = 'Two green wheelie bins being moved at a house gate'
    where slug = 'stop-your-bin-smelling' and cover_image is null;

-- 2. New posts, as drafts.
insert into public.news_posts (slug, title, summary, body, category, source_name, source_url, cover_image, cover_alt, published, published_at)
values
(
    'lawma-olusosun-tipping-platform',
    'LAWMA upgrades the Olusosun tipping platform to cut truck waiting times',
    'A rebuilt platform at the Olusosun dumpsite can take up to 10 trucks at once. LAWMA says collection trucks should get back to their routes sooner over the festive season.',
$body$The Lagos Waste Management Authority (LAWMA) has commissioned a rehabilitated tipping platform at the Olusosun dumpsite, Nairametrics reports.

Acting Managing Director Olajuwon Akinyemi announced it in a statement on LAWMA's X page on Saturday, 12 December. He said the work is meant to ease waste evacuation and improve how the authority operates during the busy "Detty December" season.

## What was done

- The E2 tipping platform at Olusosun was rehabilitated and commissioned.
- It can now take up to 10 waste trucks tipping at the same time.
- After commissioning, it was test-run with four LAWMA compactor trucks discharging together.

![A crew clearing bagged refuse beside a compactor truck on a Lagos road](/images/field/roadside-2.jpg)

Mr Akinyemi said the aim is to cut the time trucks spend waiting to unload, so they can return to their collection routes faster. He described the platform as part of the ongoing 60-day Clean-Up Lagos Initiative and said waste disposal infrastructure needs continued investment. Dr Olorunwa Tijani, LAWMA's Acting Executive Director for Operations, joined him on the visit.

## What it means for you

A truck that queues for less time at the dump has more time to collect. Over the festive season, keep your refuse bagged and ready for your pickup day, so the time saved is not lost at your gate.$body$,
    'news',
    'Nairametrics',
    'https://nairametrics.com/2026/12/13/lawma-rehabilitates-olusosun-tipping-platform-to-reduce-waste-truck-turnaround-time/',
    '/images/field/truck-rear.jpg',
    'The back of an orange waste compactor truck',
    false,
    '2026-12-13 12:00:00+01'
),
(
    'five-checks-before-your-pickup-day',
    'Five checks the night before your pickup day',
    'A few minutes the evening before means your waste is collected quickly and nothing is left behind.',
$body$Most missed or slow pickups come down to small things at the gate. This takes about five minutes the evening before.

## The night before

- Tie every bag. Loose waste spills, and it draws flies, rats and stray animals.
- Don't overfill. A bag you can lift easily is a bag that doesn't split on the way to the truck.
- Make sharp things safe. Wrap broken glass in thick paper and put cans and tins in the bag, not beside it.
- Put your bins and bags at the usual spot, where the crew can reach them without opening your gate.
- Keep bags off drain covers and out of the road. Waste on a drain is how floods start.

![A crew emptying a large green bin into a collection truck on a residential street](/images/field/estate-collection.jpg)

## On the day

- Keep the pickup spot clear of parked cars, so the truck can get close.
- Take your bins in once they are emptied, so they don't block the street.

## If something goes wrong

If your waste is not collected on your day, tell us the same day from your dashboard with "Report a missed pickup", so we can fix it quickly.$body$,
    'tips',
    null,
    null,
    '/images/field/estate-collection.jpg',
    'A crew emptying a large green bin into a collection truck on a residential street',
    false,
    '2026-12-22 09:00:00+01'
),
(
    'harmattan-dust-dry-leaves-and-your-bins',
    'Harmattan season: dust, dry leaves and your bins',
    'The dry season brings dust and fallen leaves. Here is how to deal with them without burning anything.',
$body$The dry harmattan weather sweeps dust into compounds and brings down a lot of dry leaves. Some habits make it worse, and a few simple ones help.

## Don't burn it

- Dry leaves and rubbish burn fast and can spread to a fence, a car or a neighbour's roof.
- The smoke is bad for children, older people and anyone with a chest condition.
- Bag dry leaves instead and put them out with your other waste.

## Keep dust out of your waste area

- Sweep the gate and the pickup spot once a day.
- Dampen the ground lightly before sweeping, so the dust stays down.
- Keep bin lids closed, because dry wind carries light rubbish (paper, sachets and nylon) down the street.

## Look after your bins

- Wet food waste dries and sticks in a hot, dusty bin, so rinse it out now and then and let it dry.
- Tie every bag. Light bags are the first to blow away.$body$,
    'tips',
    null,
    null,
    '/images/field/roadside-2.jpg',
    'A crew clearing bagged refuse beside a compactor truck on a Lagos road',
    false,
    '2026-12-22 08:00:00+01'
)
on conflict (slug) do nothing;

select 'done' as result;
