do $verify$
declare
    checked_role name;
begin
    foreach checked_role in array array[
        'anon', 'authenticated', 'service_role', 'arcane_runtime', 'arcane_feedback_triage', 'arcane_account_executor'
    ]::name[] loop
        if has_function_privilege(checked_role, 'arcane_private.expire_feedback_daily()', 'EXECUTE')
            or has_table_privilege(checked_role, 'arcane_private.feedback_expiry_last_run',
                'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then
            raise exception 'Unexpected feedback maintenance privileges for %', checked_role;
        end if;
    end loop;
    if has_table_privilege('arcane_feedback_maintenance', 'arcane_private.feedback_submission',
            'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        or has_table_privilege('arcane_feedback_maintenance', 'arcane_private.feedback_daily_budget',
            'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        or has_table_privilege('arcane_feedback_maintenance', 'arcane_private.feedback_triage', 'SELECT')
        or has_table_privilege('arcane_feedback_maintenance', 'arcane_private.feedback_expiry_last_run',
            'INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        or not has_table_privilege('arcane_feedback_maintenance',
            'arcane_private.feedback_expiry_last_run', 'SELECT')
        or not has_function_privilege('arcane_feedback_maintenance',
            'arcane_private.expire_feedback_daily()', 'EXECUTE')
        or (select rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb
            from pg_roles where rolname = 'arcane_feedback_maintenance') then
        raise exception 'Unexpected feedback maintenance role contract';
    end if;
end
$verify$;
