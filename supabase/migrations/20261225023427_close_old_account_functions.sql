-- Databases set up before the first migration file was written can differ from it in two ways.

-- 1. New accounts need an id of their own; older setups copied it from Supabase Auth.
alter table public.profiles alter column id set default gen_random_uuid();

-- 2. Older setups still have functions the app no longer uses, callable by anyone. One of them gives out email addresses.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('get_auth_email_for_username', 'register_playdeck_user', 'handle_new_user')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
