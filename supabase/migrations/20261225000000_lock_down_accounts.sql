-- ========================================================
-- Close direct access to accounts, lists and friendships.
--
-- Before this, anybody holding the public key that ships in the website could read every
-- password hash and change anybody's lists and friends. Now the tables are shut, and the only
-- way in is the functions below, which ask for a session token handed out at login.
-- ========================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.profiles enable row level security;
alter table public.custom_lists enable row level security;
alter table public.friendships enable row level security;
-- No policies on purpose: nobody reads or writes these directly.
revoke all on public.profiles, public.custom_lists, public.friendships from public, anon, authenticated;

-- Only a hash of each token is kept, so reading this table wouldn't let anybody in.
create table if not exists public.playdeck_sessions (
  token_hash bytea primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days'
);
create index if not exists playdeck_sessions_user on public.playdeck_sessions (user_id);

create table if not exists public.playdeck_failed_logins (
  username text not null,
  at timestamptz not null default now()
);
create index if not exists playdeck_failed_logins_recent on public.playdeck_failed_logins (username, at);

alter table public.playdeck_sessions enable row level security;
alter table public.playdeck_failed_logins enable row level security;
revoke all on public.playdeck_sessions, public.playdeck_failed_logins from public, anon, authenticated;

-- ---------- Helpers, not callable from outside ----------

create or replace function public.playdeck_open_session(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from public.playdeck_sessions where expires_at < now();
  insert into public.playdeck_sessions (token_hash, user_id) values (extensions.digest(token, 'sha256'), p_user);
  return token;
end;
$$;

create or replace function public.playdeck_whoami(p_token text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  found_id uuid;
begin
  select user_id into found_id from public.playdeck_sessions
  where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and expires_at > now();
  if found_id is null then
    raise exception 'SESSION_EXPIRED' using errcode = '28000';
  end if;
  return found_id;
end;
$$;

create or replace function public.playdeck_card(p public.profiles) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url);
$$;

-- ---------- Accounts ----------

create or replace function public.playdeck_register(p_username text, p_password text, p_display_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  clean text := lower(regexp_replace(trim(coalesce(p_username, '')), '[^a-zA-Z0-9_]', '', 'g'));
  u public.profiles;
begin
  if char_length(clean) not between 3 and 24 then
    return jsonb_build_object('ok', false, 'error', 'Username must be between 3 and 24 characters.');
  end if;
  -- bcrypt ignores everything after 72 bytes.
  if char_length(coalesce(p_password, '')) < 8 or octet_length(p_password) > 72 then
    return jsonb_build_object('ok', false, 'error', 'Password must be between 8 and 72 characters.');
  end if;
  insert into public.profiles (username, display_name, password_hash)
  values (clean, left(coalesce(nullif(trim(p_display_name), ''), clean), 30), extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
  on conflict (username) do nothing
  returning * into u;
  if u.id is null then
    return jsonb_build_object('ok', false, 'error', 'Username @' || clean || ' is already taken. Try another.');
  end if;
  return jsonb_build_object('ok', true, 'user', public.playdeck_card(u), 'token', public.playdeck_open_session(u.id));
end;
$$;

create or replace function public.playdeck_login(p_username text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  clean text := left(lower(regexp_replace(trim(coalesce(p_username, '')), '[^a-zA-Z0-9_]', '', 'g')), 24);
  u public.profiles;
begin
  delete from public.playdeck_failed_logins where at < now() - interval '10 minutes';
  if (select count(*) from public.playdeck_failed_logins f where f.username = clean) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'Too many tries. Wait a few minutes, then try again.');
  end if;
  select * into u from public.profiles p where p.username = clean;
  if u.id is null or u.password_hash is null or u.password_hash <> extensions.crypt(coalesce(p_password, ''), u.password_hash) then
    insert into public.playdeck_failed_logins (username) values (clean);
    return jsonb_build_object('ok', false, 'error', 'Wrong username or password.');
  end if;
  delete from public.playdeck_failed_logins f where f.username = clean;
  return jsonb_build_object('ok', true, 'user', public.playdeck_card(u), 'token', public.playdeck_open_session(u.id));
end;
$$;

create or replace function public.playdeck_logout(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.playdeck_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256');
$$;

-- ---------- Lists ----------

create or replace function public.playdeck_lists(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
begin
  return coalesce((select jsonb_agg(to_jsonb(l) order by l.updated_at desc) from public.custom_lists l where l.user_id = me), '[]'::jsonb);
end;
$$;

create or replace function public.playdeck_save_list(p_token text, p_title text, p_items jsonb, p_description text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
begin
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 60 then
    return jsonb_build_object('ok', false, 'error', 'List titles can be up to 60 characters.');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', false, 'error', 'Cannot save an empty list.');
  end if;
  if octet_length(p_items::text) > 200000 then
    return jsonb_build_object('ok', false, 'error', 'That list is too long to save.');
  end if;
  if (select count(*) from public.custom_lists l where l.user_id = me) >= 100 then
    return jsonb_build_object('ok', false, 'error', 'You have 100 saved lists. Delete one first.');
  end if;
  insert into public.custom_lists (user_id, title, description, items) values (me, trim(p_title), left(trim(coalesce(p_description, '')), 500), p_items);
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.playdeck_delete_list(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
begin
  delete from public.custom_lists where id = p_id and user_id = me;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Friends ----------

create or replace function public.playdeck_friends(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id, 'user_id', f.user_id, 'friend_id', f.friend_id, 'status', f.status, 'created_at', f.created_at,
      'friend', public.playdeck_card(p)
    ) order by f.created_at desc)
    from public.friendships f
    join public.profiles p on p.id = case when f.user_id = me then f.friend_id else f.user_id end
    where me in (f.user_id, f.friend_id)
  ), '[]'::jsonb);
end;
$$;

create or replace function public.playdeck_add_friend(p_token text, p_username text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
  clean text := left(lower(regexp_replace(trim(coalesce(p_username, '')), '[^a-zA-Z0-9_]', '', 'g')), 24);
  them uuid;
  already text;
begin
  select id into them from public.profiles p where p.username = clean;
  if them is null then
    return jsonb_build_object('ok', false, 'error', 'User @' || clean || ' not found.');
  end if;
  if them = me then
    return jsonb_build_object('ok', false, 'error', 'You can''t add yourself as a friend!');
  end if;
  select status into already from public.friendships f
  where (f.user_id = me and f.friend_id = them) or (f.user_id = them and f.friend_id = me) limit 1;
  if already is not null then
    return jsonb_build_object('ok', false, 'error', case already
      when 'accepted' then 'You are already friends with @' || clean || '.'
      else 'A friend request is already pending between you two.' end);
  end if;
  insert into public.friendships (user_id, friend_id, status) values (me, them, 'pending') on conflict do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

-- Only the person who was asked can say yes. Either of you can end it.
create or replace function public.playdeck_answer_friend(p_token text, p_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
begin
  if p_accept then
    update public.friendships set status = 'accepted' where id = p_id and friend_id = me and status = 'pending';
  else
    delete from public.friendships where id = p_id and friend_id = me and status = 'pending';
  end if;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'That request is no longer there.');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.playdeck_remove_friend(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
begin
  delete from public.friendships where id = p_id and me in (user_id, friend_id);
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------- Who may call what ----------
-- Supabase lets the public roles run every new function unless told otherwise.

revoke all on function public.playdeck_open_session(uuid), public.playdeck_whoami(text), public.playdeck_card(public.profiles) from public, anon, authenticated;

grant execute on function
  public.playdeck_register(text, text, text), public.playdeck_login(text, text), public.playdeck_logout(text),
  public.playdeck_lists(text), public.playdeck_save_list(text, text, jsonb, text), public.playdeck_delete_list(text, uuid),
  public.playdeck_friends(text), public.playdeck_add_friend(text, text), public.playdeck_answer_friend(text, uuid, boolean), public.playdeck_remove_friend(text, uuid)
to anon, authenticated;
