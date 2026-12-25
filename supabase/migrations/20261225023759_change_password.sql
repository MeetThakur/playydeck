-- Change your password: you need the current one, and every other device is logged out.
create or replace function public.playdeck_change_password(p_token text, p_current text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.playdeck_whoami(p_token);
  u public.profiles;
begin
  select * into u from public.profiles p where p.id = me for update;
  -- Wrong tries count together with wrong logins, so a borrowed laptop can't be used to guess.
  delete from public.playdeck_failed_logins where at < now() - interval '10 minutes';
  if (select count(*) from public.playdeck_failed_logins f where f.username = u.username) >= 10 then
    return jsonb_build_object('ok', false, 'error', 'Too many tries. Wait a few minutes, then try again.');
  end if;
  if u.password_hash is null or u.password_hash <> extensions.crypt(coalesce(p_current, ''), u.password_hash) then
    insert into public.playdeck_failed_logins (username) values (u.username);
    return jsonb_build_object('ok', false, 'error', 'That isn''t your current password.');
  end if;
  -- bcrypt ignores everything after 72 bytes.
  if char_length(coalesce(p_new, '')) < 8 or octet_length(p_new) > 72 then
    return jsonb_build_object('ok', false, 'error', 'Password must be between 8 and 72 characters.');
  end if;
  if p_new = p_current then
    return jsonb_build_object('ok', false, 'error', 'That''s the password you already have.');
  end if;
  update public.profiles set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)) where id = me;
  delete from public.playdeck_failed_logins f where f.username = u.username;
  delete from public.playdeck_sessions s where s.user_id = me and s.token_hash <> extensions.digest(p_token, 'sha256');
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.playdeck_change_password(text, text, text) from public;
grant execute on function public.playdeck_change_password(text, text, text) to anon, authenticated;
