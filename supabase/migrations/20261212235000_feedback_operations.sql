create table arcane_private.feedback_expiry_last_run (
    singleton boolean primary key default true check (singleton),
    finished_at timestamptz not null,
    submissions integer not null,
    contacts integer not null,
    budgets integer not null,
    pending boolean not null
);

revoke all on arcane_private.feedback_expiry_last_run
    from public, anon, authenticated, service_role, arcane_runtime, arcane_feedback_triage;
grant select on arcane_private.feedback_expiry_last_run to arcane_feedback_maintenance;

-- One fixed, bounded transaction. No report data is returned or stored in job telemetry.
create function arcane_private.expire_feedback_daily()
    returns boolean
    language plpgsql security definer set search_path = ''
    as $$
    declare
        batch record;
        removed_reports integer := 0;
        removed_contacts integer := 0;
        removed_budgets integer := 0;
        remaining boolean;
    begin
        -- Distinct from both the v3 deletion fence and the one-key player locks.
        if not pg_try_advisory_xact_lock(1544040906, 3) then
            return false;
        end if;

        for batch_number in 1..4 loop
            select * into strict batch from arcane_private.expire_feedback();
            removed_reports := removed_reports + batch.submissions;
            removed_contacts := removed_contacts + batch.contacts;
            removed_budgets := removed_budgets + batch.budgets;
            exit when greatest(batch.submissions, batch.contacts, batch.budgets) < 250;
        end loop;

        -- SKIP LOCKED can leave eligible rows even after an empty batch.
        select exists (
            select 1 from arcane_private.feedback_submission
            where expires_at <= statement_timestamp()
        ) or exists (
            select 1 from arcane_private.feedback_submission
            where contact_email is not null and contact_expires_at <= statement_timestamp()
        ) or exists (
            select 1 from arcane_private.feedback_daily_budget
            where day < (statement_timestamp() at time zone 'UTC')::date - 6
        ) into remaining;

        insert into arcane_private.feedback_expiry_last_run
            (singleton, finished_at, submissions, contacts, budgets, pending)
        values (true, clock_timestamp(), removed_reports, removed_contacts, removed_budgets, remaining)
        on conflict (singleton) do update
        set finished_at = excluded.finished_at, submissions = excluded.submissions,
            contacts = excluded.contacts, budgets = excluded.budgets, pending = excluded.pending;
        return true;
    end;
    $$;

revoke all on function arcane_private.expire_feedback_daily()
    from public, anon, authenticated, service_role, arcane_runtime, arcane_feedback_triage;
grant execute on function arcane_private.expire_feedback_daily() to arcane_feedback_maintenance;
