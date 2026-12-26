-- Applied to Supabase project leblwhnkcwlhmcjjhtse as migration 20261226145734.
-- Tighten broad policies while retaining reads needed by the current PrepPilot client.
begin;

-- Restrict student profile rows and prevent any client from selecting legacy password values.
drop policy if exists students_read on public.students;
drop policy if exists students_update on public.students;
create policy students_read_self_or_admin on public.students for select to authenticated
  using (auth_id = auth.uid() or public.caller_is_site_admin());
revoke select on public.students from anon, authenticated;
grant select (id, created_at, name, username, category, auth_id, email, phone, exam_type, plan, plan_expires_at)
  on public.students to authenticated;

-- Public question-bank read; verified administrator-only writes.
drop policy if exists "Allow public insert to questions" on public.questions;
drop policy if exists "Allow public select to questions" on public.questions;
drop policy if exists questions_auth_all on public.questions;
create policy questions_read_public on public.questions for select to anon, authenticated using (true);
create policy questions_admin_insert on public.questions for insert to authenticated with check (public.caller_is_site_admin());
create policy questions_admin_update on public.questions for update to authenticated using (public.caller_is_site_admin()) with check (public.caller_is_site_admin());
create policy questions_admin_delete on public.questions for delete to authenticated using (public.caller_is_site_admin());

-- Public quiz discovery remains; quiz owners and site admin may manage quiz rows.
drop policy if exists "Allow quiz creation" on public.quizzes;
drop policy if exists "Allow quiz viewing" on public.quizzes;
drop policy if exists "Enable update for all users" on public.quizzes;
drop policy if exists quizzes_auth_all on public.quizzes;
create policy quizzes_select_public on public.quizzes for select to anon, authenticated using (true);
create policy quizzes_insert_owner_or_admin on public.quizzes for insert to authenticated with check (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = creator_id and s.auth_id = auth.uid()));
create policy quizzes_update_owner_or_admin on public.quizzes for update to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = creator_id and s.auth_id = auth.uid())) with check (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = creator_id and s.auth_id = auth.uid()));
create policy quizzes_delete_owner_or_admin on public.quizzes for delete to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = creator_id and s.auth_id = auth.uid()));

-- Participant rows require sign-in. Students can join/upsert only under their own profile.
drop policy if exists "Allow participant joining" on public.quiz_participants;
drop policy if exists "Allow participant viewing" on public.quiz_participants;
drop policy if exists quiz_participants_auth_all on public.quiz_participants;
create policy quiz_participants_select_signed_in on public.quiz_participants for select to authenticated using (true);
create policy quiz_participants_insert_self on public.quiz_participants for insert to authenticated with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy quiz_participants_update_self_owner_or_admin on public.quiz_participants for update to authenticated using (
  public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid())
  or exists (select 1 from public.quizzes q join public.students s on s.id = q.creator_id where q.id = quiz_id and s.auth_id = auth.uid())
) with check (
  public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid())
  or exists (select 1 from public.quizzes q join public.students s on s.id = q.creator_id where q.id = quiz_id and s.auth_id = auth.uid())
);
create policy quiz_participants_delete_owner_or_admin on public.quiz_participants for delete to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.quizzes q join public.students s on s.id = q.creator_id where q.id = quiz_id and s.auth_id = auth.uid()));

-- Public leaderboard reads remain; authenticated result insert must match the caller's student id.
drop policy if exists "Allow public insert on quiz_results" on public.quiz_results;
drop policy if exists "Allow public insert to quiz_results" on public.quiz_results;
drop policy if exists "Allow public read from quiz_results" on public.quiz_results;
drop policy if exists "Allow public select on quiz_results" on public.quiz_results;
drop policy if exists quiz_results_auth_all on public.quiz_results;
create policy quiz_results_select_public on public.quiz_results for select to anon, authenticated using (true);
create policy quiz_results_insert_self on public.quiz_results for insert to authenticated with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy quiz_results_delete_admin on public.quiz_results for delete to authenticated using (public.caller_is_site_admin());

-- Legacy results table has no user id; preserve read, restrict write to site admin.
drop policy if exists "Allow public insert to results" on public.results;
drop policy if exists "Allow public read from results" on public.results;
create policy results_select_public on public.results for select to anon, authenticated using (true);
create policy results_insert_admin on public.results for insert to authenticated with check (public.caller_is_site_admin());
create policy results_update_admin on public.results for update to authenticated using (public.caller_is_site_admin()) with check (public.caller_is_site_admin());
create policy results_delete_admin on public.results for delete to authenticated using (public.caller_is_site_admin());

-- Private solo progress.
drop policy if exists solo_attempts_auth_all on public.solo_attempts;
create policy solo_attempts_select_self_or_admin on public.solo_attempts for select to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy solo_attempts_insert_self on public.solo_attempts for insert to authenticated with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy solo_attempts_update_self_or_admin on public.solo_attempts for update to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid())) with check (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy solo_attempts_delete_self_or_admin on public.solo_attempts for delete to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));

-- Championship quiz reads stay available to signed-in students; writes are admin-only.
drop policy if exists championship_questions_auth_all on public.championship_questions;
create policy championship_questions_select_authenticated on public.championship_questions for select to authenticated using (true);
create policy championship_questions_insert_admin on public.championship_questions for insert to authenticated with check (public.caller_is_site_admin());
create policy championship_questions_update_admin on public.championship_questions for update to authenticated using (public.caller_is_site_admin()) with check (public.caller_is_site_admin());
create policy championship_questions_delete_admin on public.championship_questions for delete to authenticated using (public.caller_is_site_admin());

-- Registration writes remain via RPC; this table allows own-row reads and admin cleanup.
drop policy if exists championship_registrations_auth_all on public.championship_registrations;
create policy championship_registrations_select_self_or_admin on public.championship_registrations for select to authenticated using (public.caller_is_site_admin() or exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid()));
create policy championship_registrations_delete_admin on public.championship_registrations for delete to authenticated using (public.caller_is_site_admin());

-- Authenticated chat reads, identity-checked message inserts, admin-only pin updates.
drop policy if exists group_messages_insert on public.group_messages;
drop policy if exists group_messages_read on public.group_messages;
drop policy if exists group_messages_update on public.group_messages;
create policy group_messages_select_authenticated on public.group_messages for select to authenticated using (true);
create policy group_messages_insert_self on public.group_messages for insert to authenticated with check (exists (select 1 from public.students s where s.id = student_id and s.auth_id = auth.uid() and s.name = student_name));
create policy group_messages_update_admin on public.group_messages for update to authenticated using (public.caller_is_site_admin()) with check (public.caller_is_site_admin());

-- Prevent the SECURITY DEFINER registration RPC from registering another user's student id.
create or replace function public.register_for_championship(p_quiz_id bigint, p_student_id bigint, p_elective_subject text)
returns void language plpgsql security definer set search_path = public as $function$
declare v_plan text; v_expires timestamptz; v_is_champ boolean; v_eligible text; v_opens timestamptz; v_closes timestamptz;
begin
  if not exists (select 1 from public.students where id = p_student_id and auth_id = auth.uid()) then raise exception 'You may register only your own student account.'; end if;
  select is_championship, eligible_plan, registration_opens_at, registration_closes_at into v_is_champ, v_eligible, v_opens, v_closes from public.quizzes where id = p_quiz_id;
  if v_is_champ is not true then raise exception 'This quiz is not a championship.'; end if;
  if v_eligible <> 'premium' then raise exception 'This championship requires payment to enter, not a direct registration.'; end if;
  if v_opens is not null and now() < v_opens then raise exception 'Registration has not opened yet.'; end if;
  if v_closes is not null and now() > v_closes then raise exception 'Registration has closed.'; end if;
  select plan, plan_expires_at into v_plan, v_expires from public.students where id = p_student_id;
  if v_plan is distinct from 'premium' or (v_expires is not null and v_expires < now()) then raise exception 'Only active Premium students can register for the championship.'; end if;
  if p_elective_subject is null or length(trim(p_elective_subject)) = 0 then raise exception 'Please choose a subject.'; end if;
  insert into public.championship_registrations (quiz_id, student_id, elective_subject) values (p_quiz_id, p_student_id, p_elective_subject) on conflict (quiz_id, student_id) do update set elective_subject = excluded.elective_subject;
end;
$function$;
revoke execute on function public.register_for_championship(bigint,bigint,text) from public, anon;
grant execute on function public.register_for_championship(bigint,bigint,text) to authenticated, service_role;

commit;
