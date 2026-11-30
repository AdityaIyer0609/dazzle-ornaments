-- Run in Supabase → SQL Editor after auth.sql.
-- Same project you already use. No extra database.

create extension if not exists pg_net;

alter table public.profiles
  add column if not exists status text not null default 'pending',
  add column if not exists role text not null default 'buyer';

alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles
  add constraint profiles_status_check
  check (status in ('pending', 'approved', 'rejected'));

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('buyer', 'admin'));

-- Existing testers keep access; new signups stay pending via handle_new_user.
update public.profiles set status = 'approved' where role = 'admin';

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_settings (
  key text primary key,
  value text not null
);
revoke all on table private.app_settings from public, anon, authenticated;

insert into private.app_settings (key, value) values
  ('brevo_sender_email', 'djr00774@gmail.com'),
  ('brevo_sender_name', 'Dazzle Ornaments'),
  ('frontend_url', '')
on conflict (key) do update set value = excluded.value;

-- Email will not send until this key is set. Paste it in the SQL editor:
-- insert into private.app_settings (key, value) values
--   ('brevo_api_key', 'YOUR_BREVO_API_KEY')
-- on conflict (key) do update set value = excluded.value;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.guard_profile_flags()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and current_user in ('authenticated', 'anon')
     and not public.is_admin() then
    new.status := old.status;
    new.role := old.role;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_flags on public.profiles;
create trigger profiles_guard_flags
  before update on public.profiles
  for each row execute procedure public.guard_profile_flags();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, company, phone, status, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'company', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    'pending',
    'buyer'
  )
  on conflict (id) do update set
    full_name = excluded.full_name,
    company = excluded.company,
    phone = excluded.phone;

  insert into public.carts (user_id, lines)
  values (new.id, '[]'::jsonb)
  on conflict (user_id) do nothing;

  update auth.users
  set email_confirmed_at = coalesce(email_confirmed_at, now())
  where id = new.id;

  return new;
end;
$$;

drop policy if exists "own profile" on public.profiles;
drop policy if exists "read own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
drop policy if exists "insert own profile" on public.profiles;

create policy "read own profile"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "update own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

create policy "insert own profile"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create or replace function public.ensure_tester_admin()
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  mail text;
begin
  if auth.uid() is null then
    return false;
  end if;
  select email::text into mail from auth.users where id = auth.uid();
  if lower(trim(coalesce(mail, ''))) not in (
    'crn7forlife@gmail.com',
    'djr00774@gmail.com'
  ) then
    return false;
  end if;
  insert into public.profiles (id, full_name, status, role)
  values (auth.uid(), 'Dazzle Admin', 'approved', 'admin')
  on conflict (id) do update
    set role = 'admin', status = 'approved';
  return true;
end;
$$;

create or replace function public.admin_list_requests()
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.ensure_tester_admin();
  return query
    select p.id, p.full_name, u.email::text, p.phone, p.status, p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.role is distinct from 'admin'
    order by p.created_at desc;
end;
$$;

create or replace function public.setting(name text)
returns text
language sql
stable
security definer
set search_path = private
as $$
  select value from private.app_settings where key = name;
$$;

create or replace function public.approve_access(target uuid, login_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, net, private
as $$
declare
  who public.profiles%rowtype;
  mail text;
  html text;
  link text;
  api_key text;
  sender_email text;
  sender_name text;
begin
  if not public.is_admin() then
    raise exception 'Not allowed';
  end if;

  select * into who from public.profiles where id = target;
  if who.id is null then
    raise exception 'User not found';
  end if;

  update public.profiles set status = 'approved' where id = target;

  select email::text into mail from auth.users where id = target;
  link := coalesce(nullif(login_url, ''), nullif(public.setting('frontend_url'), '') || '#account', '#account');
  api_key := public.setting('brevo_api_key');
  sender_email := coalesce(nullif(public.setting('brevo_sender_email'), ''), 'djr00774@gmail.com');
  sender_name := coalesce(nullif(public.setting('brevo_sender_name'), ''), 'Dazzle Ornaments');

  html :=
    '<div style="font-family:Georgia,serif;color:#1c1b19;padding:24px">'
    || '<p>Hi ' || coalesce(who.full_name, 'there') || ',</p>'
    || '<p>Your access to the Dazzle Ornaments jewellery catalogue is <strong>approved</strong>.</p>'
    || '<p>Log in with the email and password you used when you requested access:</p>'
    || '<p><a href="' || link || '">' || link || '</a></p>'
    || '<p>Dazzle Ornaments · Rajkot</p></div>';

  if coalesce(api_key, '') <> '' and coalesce(mail, '') <> '' then
    begin
      perform net.http_post(
        url := 'https://api.brevo.com/v3/smtp/email',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'accept', 'application/json',
          'api-key', api_key
        ),
        body := jsonb_build_object(
          'sender', jsonb_build_object('email', sender_email, 'name', sender_name),
          'to', jsonb_build_array(jsonb_build_object('email', mail, 'name', coalesce(who.full_name, ''))),
          'subject', 'Your Dazzle catalogue access is approved',
          'htmlContent', html
        )
      );
    exception when others then
      raise notice 'Brevo email failed: %', sqlerrm;
    end;
  end if;

  return jsonb_build_object(
    'ok', true,
    'id', who.id,
    'name', who.full_name,
    'email', mail,
    'phone', who.phone
  );
end;
$$;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.ensure_tester_admin() to authenticated;
grant execute on function public.admin_list_requests() to authenticated;
grant execute on function public.approve_access(uuid, text) to authenticated;

-- Paste your Brevo API key once (Dashboard → SMTP & API → API keys):
-- insert into private.app_settings (key, value) values
--   ('brevo_api_key', 'YOUR_BREVO_API_KEY')
-- on conflict (key) do update set value = excluded.value;
--
-- If you log in as  djr00774@gmail.com  you are admin automatically.
-- Otherwise the first logged-in account becomes admin until that email exists.
