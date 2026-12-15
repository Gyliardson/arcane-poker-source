do $$
declare
    role_name text;
begin
    if not has_column_privilege('arcane_runtime', 'arcane_private.feedback_submission', 'transfer_consent_version', 'select')
       or not has_column_privilege('arcane_runtime', 'arcane_private.feedback_submission', 'transfer_consent_version', 'insert') then
        raise exception 'Feedback consent evidence is unavailable to the runtime';
    end if;
    foreach role_name in array array['anon', 'authenticated', 'service_role', 'arcane_feedback_triage', 'arcane_feedback_maintenance'] loop
        if has_column_privilege(role_name, 'arcane_private.feedback_submission', 'transfer_consent_version', 'select,insert,update,references') then
            raise exception 'Unexpected direct access to feedback consent evidence by %', role_name;
        end if;
    end loop;
    if has_column_privilege('arcane_runtime', 'arcane_private.feedback_submission', 'transfer_consent_version', 'update') then
        raise exception 'Runtime cannot update feedback consent evidence';
    end if;
end;
$$;
