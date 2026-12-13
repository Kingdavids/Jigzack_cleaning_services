-- "On the way": an employee tells the customer they are heading to them next.
-- Adds when they set off (en_route_at) and the order they are doing their day
-- in (route_order), and tells the customer when someone sets off. Safe to run
-- more than once. Run it in the Supabase SQL editor.

alter table public.tasks
    add column if not exists en_route_at timestamptz,
    add column if not exists route_order integer;

-- Moving a pickup to another day, giving it to someone else, or changing its
-- status (started, serviced, reopened) cancels any "on the way", so a customer
-- is never shown a trip that is not happening.
create or replace function public.trg_clear_en_route()
returns trigger
language plpgsql
as $$
begin
    if new.scheduled_date is distinct from old.scheduled_date
       or new.employee_id is distinct from old.employee_id then
        new.en_route_at := null;
        new.route_order := null;
    elsif new.status is distinct from old.status then
        new.en_route_at := null;
    end if;

    return new;
end;
$$;

drop trigger if exists clear_en_route on public.tasks;
create trigger clear_en_route before update on public.tasks
    for each row execute function public.trg_clear_en_route();

-- Tell the customer the moment their pickup is marked "on the way". Once for a
-- pickup's date, however often it is cancelled and marked again.
create or replace function public.trg_notify_on_the_way()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    v_name text;
    v_key text := 'on-the-way:' || new.id || ':' || new.scheduled_date;
begin
    begin
        if new.en_route_at is not null and old.en_route_at is null and new.status = 'pending'
           and not exists (
               select 1 from public.notifications
               where recipient_id = new.customer_id and dedupe_key = v_key
           ) then
            -- Whoever pressed the button, who may be a crew member rather than the lead.
            select nullif(trim(full_name), '') into v_name
            from public.profiles where id = coalesce(auth.uid(), new.employee_id);

            perform public.notify(
                new.customer_id, 'task',
                coalesce(v_name, 'Your crew') || ' is on the way to you',
                'Your pickup is next. Please make sure your waste is ready.',
                '/customer/schedule', new.id, v_key
            );
        end if;
    exception when others then
        null;
    end;
    return new;
end;
$$;

drop trigger if exists notify_on_the_way on public.tasks;
create trigger notify_on_the_way after update of en_route_at on public.tasks
    for each row execute function public.trg_notify_on_the_way();

select 'done' as result;
