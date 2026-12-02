-- Run this in the SQL editor (Run and enable RLS). Fixes admin list staying empty.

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

create or replace function public.is_desk_admin_email(p_email text)
returns boolean
language sql
immutable
as $$
  select lower(trim(coalesce(p_email, ''))) in (
    'crn7forlife@gmail.com',
    'djr00774@gmail.com'
  );
$$;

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
  if not public.is_desk_admin_email(mail) then
    return false;
  end if;
  insert into public.profiles (id, full_name, status, role)
  values (auth.uid(), coalesce((select full_name from public.profiles where id = auth.uid()), 'Dazzle Admin'), 'approved', 'admin')
  on conflict (id) do update
    set role = 'admin', status = 'approved';
  return true;
end;
$$;

create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  full_name text,
  email text not null,
  phone text,
  company text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

alter table public.access_requests enable row level security;

alter table public.access_requests add column if not exists gstin text;
alter table public.access_requests add column if not exists state text;
alter table public.access_requests add column if not exists city text;
alter table public.access_requests add column if not exists zipcode text;

alter table public.profiles add column if not exists gstin text;
alter table public.profiles add column if not exists state text;
alter table public.profiles add column if not exists city text;
alter table public.profiles add column if not exists zipcode text;

alter table public.access_requests add column if not exists login_password text;

drop function if exists public.admin_list_requests();

create or replace function public.admin_list_requests()
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  status text,
  created_at timestamptz,
  company text,
  gstin text,
  state text,
  city text,
  zipcode text,
  login_password text
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.ensure_tester_admin();
  return query
    select r.id, r.full_name, r.email, r.phone, r.status, r.created_at,
           r.company, r.gstin, r.state, r.city, r.zipcode, r.login_password
    from public.access_requests r
    order by r.created_at desc;
end;
$$;

create or replace function public.admin_list_accounts()
returns table (
  id uuid,
  full_name text,
  email text,
  phone text,
  status text,
  created_at timestamptz,
  company text,
  gstin text,
  state text,
  city text,
  zipcode text
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  perform public.ensure_tester_admin();
  return query
  with from_profiles as (
    select p.id, p.full_name, u.email::text as email, p.phone, p.status, p.created_at,
           p.company, p.gstin, p.state, p.city, p.zipcode
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.status = 'approved'
      and p.role is distinct from 'admin'
  ),
  from_requests as (
    select distinct on (lower(r.email))
      coalesce(r.user_id, r.id) as id,
      r.full_name,
      r.email,
      r.phone,
      r.status,
      r.created_at,
      r.company,
      r.gstin,
      r.state,
      r.city,
      r.zipcode
    from public.access_requests r
    where r.status = 'approved'
      and lower(r.email) not in (
        'crn7forlife@gmail.com',
        'djr00774@gmail.com'
      )
      and not exists (
        select 1 from from_profiles f where lower(f.email) = lower(r.email)
      )
    order by lower(r.email), r.created_at desc
  )
  select * from from_profiles
  union all
  select * from from_requests
  order by created_at desc;
end;
$$;

create or replace function public.reject_access(target uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  req public.access_requests%rowtype;
begin
  perform public.ensure_tester_admin();
  select * into req from public.access_requests where id = target;
  if req.id is null then
    raise exception 'Request not found';
  end if;
  update public.access_requests set status = 'rejected' where id = target;
  if req.user_id is not null then
    update public.profiles
    set status = 'rejected'
    where id = req.user_id and role is distinct from 'admin';
  elsif coalesce(req.email, '') <> '' then
    update public.profiles p
    set status = 'rejected'
    from auth.users u
    where u.id = p.id
      and lower(u.email) = lower(req.email)
      and p.role is distinct from 'admin';
  end if;
  return true;
end;
$$;

create or replace function public.submit_access_request(
  p_name text,
  p_phone text,
  p_company text
)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  mail text;
  is_desk boolean;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  select email::text into mail from auth.users where id = auth.uid();
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) into is_desk;

  insert into public.access_requests (user_id, full_name, email, phone, company, status)
  values (
    auth.uid(),
    coalesce(p_name, ''),
    coalesce(mail, ''),
    coalesce(p_phone, ''),
    coalesce(p_company, ''),
    'pending'
  );

  if not is_desk then
    update public.profiles
    set
      full_name = coalesce(nullif(p_name, ''), full_name),
      phone = coalesce(nullif(p_phone, ''), phone),
      company = coalesce(nullif(p_company, ''), company),
      status = 'pending'
    where id = auth.uid();
  end if;
  return true;
end;
$$;

create or replace function public.reopen_access(
  p_name text,
  p_phone text,
  p_company text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.submit_access_request(p_name, p_phone, p_company);
end;
$$;

drop function if exists public.log_access_request(text, text, text, text);
drop function if exists public.log_access_request(text, text, text, text, text, text, text, text);

create or replace function public.log_access_request(
  p_name text,
  p_email text,
  p_phone text,
  p_company text,
  p_gstin text default '',
  p_state text default '',
  p_city text default '',
  p_zipcode text default '',
  p_password text default ''
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  uid uuid;
  desk boolean;
begin
  if coalesce(nullif(trim(p_email), ''), '') = '' then
    raise exception 'Email is required';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  insert into public.access_requests (
    user_id, full_name, email, phone, company, status, gstin, state, city, zipcode, login_password
  )
  values (
    uid,
    coalesce(p_name, ''),
    lower(trim(p_email)),
    coalesce(p_phone, ''),
    coalesce(p_company, ''),
    'pending',
    coalesce(p_gstin, ''),
    coalesce(p_state, ''),
    coalesce(p_city, ''),
    coalesce(p_zipcode, ''),
    coalesce(p_password, '')
  );
  if uid is not null then
    select exists (
      select 1 from public.profiles where id = uid and role = 'admin'
    ) into desk;
    update public.profiles
    set
      full_name = coalesce(nullif(p_name, ''), full_name),
      phone = coalesce(nullif(p_phone, ''), phone),
      company = coalesce(nullif(p_company, ''), company),
      gstin = coalesce(nullif(p_gstin, ''), gstin),
      state = coalesce(nullif(p_state, ''), state),
      city = coalesce(nullif(p_city, ''), city),
      zipcode = coalesce(nullif(p_zipcode, ''), zipcode),
      status = case when role = 'admin' then status else 'pending' end
    where id = uid and role is distinct from 'admin';
    if not desk and length(coalesce(p_password, '')) >= 6 then
      update auth.users
      set encrypted_password = crypt(p_password, gen_salt('bf'))
      where id = uid;
    end if;
  end if;
  begin
    perform public.notify_admin_new_request(
      coalesce(p_name, ''),
      lower(trim(p_email)),
      coalesce(p_phone, ''),
      coalesce(p_company, ''),
      coalesce(p_gstin, ''),
      coalesce(p_state, ''),
      coalesce(p_city, ''),
      coalesce(p_zipcode, '')
    );
  exception when others then
    raise notice 'Admin notify failed: %', sqlerrm;
  end;
  return true;
end;
$$;

create or replace function public.notify_admin_new_request(
  p_name text,
  p_email text,
  p_phone text,
  p_company text,
  p_gstin text,
  p_state text,
  p_city text,
  p_zipcode text
)
returns void
language plpgsql
security definer
set search_path = public, net, private, extensions
as $$
declare
  api_key text;
  sender_email text;
  sender_name text;
  desk_link text;
  html text;
  esc text;
begin
  if public.is_desk_admin_email(p_email) then
    return;
  end if;
  api_key := public.setting('brevo_api_key');
  if coalesce(api_key, '') = '' then
    return;
  end if;
  sender_email := coalesce(nullif(public.setting('brevo_sender_email'), ''), 'djr00774@gmail.com');
  sender_name := coalesce(nullif(public.setting('brevo_sender_name'), ''), 'Dazzle Ornaments');
  desk_link := rtrim(coalesce(nullif(public.setting('frontend_url'), ''), 'https://dazzle-ornaments.vercel.app'), '/')
    || '/#desk';
  esc := replace(replace(replace(coalesce(p_name, ''), '&', '&amp;'), '<', '&lt;'), '"', '&quot;');
  html :=
    '<div style="font-family:Georgia,serif;color:#1c1b19;padding:24px">'
    || '<p>A customer requested catalogue access.</p>'
    || '<p>'
    || 'Name: <strong>' || esc || '</strong><br/>'
    || 'Company: <strong>' || replace(replace(coalesce(p_company, ''), '&', '&amp;'), '<', '&lt;') || '</strong><br/>'
    || 'GSTIN: <strong>' || replace(replace(coalesce(p_gstin, ''), '&', '&amp;'), '<', '&lt;') || '</strong><br/>'
    || 'Email: <strong>' || replace(replace(coalesce(p_email, ''), '&', '&amp;'), '<', '&lt;') || '</strong><br/>'
    || 'Number: <strong>' || replace(replace(coalesce(p_phone, ''), '&', '&amp;'), '<', '&lt;') || '</strong><br/>'
    || 'Location: <strong>'
    || replace(replace(concat_ws(', ', nullif(p_city, ''), nullif(p_state, ''), nullif(p_zipcode, '')), '&', '&amp;'), '<', '&lt;')
    || '</strong>'
    || '</p>'
    || '<p>Open the desk to approve or reject:</p>'
    || '<p><a href="' || desk_link || '">' || desk_link || '</a></p>'
    || '<p>Dazzle Ornaments · Rajkot</p></div>';
  perform net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'accept', 'application/json',
      'api-key', api_key
    )::jsonb,
    body := jsonb_build_object(
      'sender', jsonb_build_object('email', sender_email, 'name', sender_name),
      'to', jsonb_build_array(jsonb_build_object('email', 'djr00774@gmail.com', 'name', 'Dazzle Admin')),
      'subject', 'New catalogue access request — ' || coalesce(nullif(p_name, ''), p_email),
      'htmlContent', html
    )::jsonb,
    timeout_milliseconds := 4000
  );
end;
$$;

grant execute on function public.submit_access_request(text, text, text) to authenticated;
grant execute on function public.reopen_access(text, text, text) to authenticated;
grant execute on function public.log_access_request(text, text, text, text, text, text, text, text, text) to anon, authenticated;

create extension if not exists pg_net;
create extension if not exists pgcrypto;

create or replace function public.approve_access(target uuid, login_url text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, net, private, extensions
as $$
declare
  who public.profiles%rowtype;
  req public.access_requests%rowtype;
  mail text;
  html text;
  link text;
  api_key text;
  sender_email text;
  sender_name text;
  wa_token text;
  wa_from text;
  wa_to text;
  wa_body text;
begin
  perform public.ensure_tester_admin();

  select * into req from public.access_requests where id = target;
  if req.id is not null then
    select * into who from public.profiles where id = req.user_id;
  else
    select * into who from public.profiles where id = target;
  end if;
  if who.id is null and req.email is not null then
    select p.* into who
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(u.email) = lower(req.email)
    limit 1;
  end if;
  if who.id is null then
    raise exception 'User not found';
  end if;

  update public.access_requests set status = 'approved' where id = target;
  update public.access_requests set status = 'approved' where user_id = who.id and status = 'pending';
  update public.profiles set status = 'approved' where id = who.id;

  select email::text into mail from auth.users where id = who.id;
  if mail is null then
    select r.email into mail from public.access_requests r where r.id = target;
  end if;
  link := coalesce(
    nullif(login_url, ''),
    nullif(public.setting('frontend_url'), '') || '#account',
    'https://dazzleornaments.com/#account'
  );
  api_key := public.setting('brevo_api_key');
  sender_email := coalesce(nullif(public.setting('brevo_sender_email'), ''), 'djr00774@gmail.com');
  sender_name := coalesce(nullif(public.setting('brevo_sender_name'), ''), 'Dazzle Ornaments');

  html :=
    '<div style="font-family:Georgia,serif;color:#1c1b19;padding:24px">'
    || '<p>Hi ' || coalesce(req.full_name, who.full_name, 'there') || ',</p>'
    || '<p>Your access to the Dazzle Ornaments jewellery catalogue is <strong>approved</strong>.</p>'
    || '<p>Log in with these details:</p>'
    || '<p>Email: <strong>' || replace(replace(coalesce(mail, req.email, ''), '&', '&amp;'), '<', '&lt;') || '</strong><br/>'
    || 'Password: <strong>' || replace(replace(coalesce(req.login_password, ''), '&', '&amp;'), '<', '&lt;') || '</strong></p>'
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
        )::jsonb,
        body := jsonb_build_object(
          'sender', jsonb_build_object('email', sender_email, 'name', sender_name),
          'to', jsonb_build_array(jsonb_build_object('email', mail, 'name', coalesce(who.full_name, ''))),
          'subject', 'Your Dazzle catalogue access is approved',
          'htmlContent', html
        )::jsonb,
        timeout_milliseconds := 4000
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

grant execute on function public.ensure_tester_admin() to authenticated;
grant execute on function public.admin_list_requests() to authenticated;
grant execute on function public.admin_list_accounts() to authenticated;
grant execute on function public.approve_access(uuid, text) to authenticated;
grant execute on function public.reject_access(uuid) to authenticated;

create extension if not exists pgcrypto;

create or replace function public.install_desk_admins()
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  rec record;
  uid uuid;
begin
  for rec in
    select *
    from (
      values
        ('crn7forlife@gmail.com'::text, 'Aditya1#'::text, 'Aditya Iyer'::text),
        ('djr00774@gmail.com'::text, 'djr00774@gmail.com'::text, 'Dazzle Admin'::text)
    ) as t(email, pass, full_name)
  loop
    update auth.users
    set
      encrypted_password = crypt(rec.pass, gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now())
    where lower(email) = rec.email;

    select id into uid from auth.users where lower(email) = rec.email;
    if uid is not null then
      insert into public.profiles (id, full_name, status, role)
      values (uid, rec.full_name, 'approved', 'admin')
      on conflict (id) do update
        set role = 'admin', status = 'approved', full_name = excluded.full_name;
    end if;
  end loop;
end;
$$;

select public.install_desk_admins();
