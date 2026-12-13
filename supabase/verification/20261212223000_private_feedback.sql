do $$
begin
    if not (select relrowsecurity from pg_class where oid = 'arcane_private.feedback_submission'::regclass) then
        raise exception 'Feedback owner policies are disabled';
    end if;
    if exists (
        select from unnest(array['anon', 'authenticated', 'service_role']) as roles(role_name)
        where has_table_privilege(role_name, 'arcane_private.feedback_submission', 'select,insert,update,delete')
           or has_table_privilege(role_name, 'arcane_private.feedback_triage', 'select')
           or has_function_privilege(role_name, 'arcane_private.expire_feedback()', 'execute')
    ) then
        raise exception 'Feedback must remain private';
    end if;
    if not has_table_privilege('arcane_runtime', 'arcane_private.feedback_submission', 'select')
        or not has_table_privilege('arcane_runtime', 'arcane_private.feedback_submission', 'insert')
        or has_table_privilege('arcane_runtime', 'arcane_private.feedback_submission', 'update,delete')
        or has_table_privilege('arcane_runtime', 'arcane_private.feedback_triage', 'select')
        or has_function_privilege('arcane_runtime', 'arcane_private.expire_feedback()', 'execute') then
        raise exception 'Invalid feedback runtime grants';
    end if;
    if not has_table_privilege('arcane_feedback_triage', 'arcane_private.feedback_triage', 'select')
        or not has_function_privilege('arcane_feedback_maintenance', 'arcane_private.expire_feedback()', 'execute')
        or has_table_privilege('arcane_feedback_triage', 'arcane_private.feedback_submission', 'select')
        or has_table_privilege('arcane_feedback_maintenance', 'arcane_private.feedback_submission', 'select') then
        raise exception 'Invalid feedback operator grants';
    end if;
end;
$$;
