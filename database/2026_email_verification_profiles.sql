-- PrepPilot email-confirmation registration migration (REVIEW BEFORE RUNNING)
-- This is a draft based on the profile fields currently inserted by the app.
-- First verify that students.auth_id and educators.auth_id are UUID columns,
-- and that the listed profile columns/defaults match your live Supabase schema.
-- Back up the project and test this in a staging project before production.

create or replace function public.create_profile_for_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  account_type text := new.raw_user_meta_data ->> 'account_type';
begin
  if account_type = 'student' then
    insert into public.students (
      auth_id, name, username, email, phone, exam_type, category
    ) values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      lower(coalesce(new.raw_user_meta_data ->> 'username', '')),
      lower(new.email),
      coalesce(new.raw_user_meta_data ->> 'phone', ''),
      coalesce(new.raw_user_meta_data ->> 'exam_type', 'JAMB'),
      ''
    );
  elsif account_type = 'educator' then
    insert into public.educators (
      auth_id, full_name, email, phone, subjects, bio
    ) values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'full_name', ''),
      lower(new.email),
      coalesce(new.raw_user_meta_data ->> 'phone', ''),
      coalesce(new.raw_user_meta_data ->> 'subjects', ''),
      coalesce(new.raw_user_meta_data ->> 'bio', '')
    );
  else
    -- Legacy-account claims and any other existing auth flow without a declared
    -- PrepPilot role must not be assigned a student/educator profile here.
    return new;
  end if;

  return new;
end;
$$;

-- Remove/recreate only this named trigger; it does not alter existing profiles.
drop trigger if exists on_auth_user_created_create_profile on auth.users;
create trigger on_auth_user_created_create_profile
after insert on auth.users
for each row execute function public.create_profile_for_new_auth_user();

-- Required dashboard setup (not handled by this SQL):
-- 1. Enable email confirmation for Supabase Auth.
-- 2. Configure external SMTP delivery with Brevo; see ../EMAIL-SETUP-BREVO.md.
-- 3. Add the deployed site's exact login.html URL to Supabase Auth redirect allow-list.
-- 4. Check RLS policies for students/educators and test a signup + confirmation end-to-end.
