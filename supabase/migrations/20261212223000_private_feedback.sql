create role arcane_feedback_triage nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
create role arcane_feedback_maintenance nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;

create table arcane_private.feedback_submission (
    owner_id uuid not null references auth.users(id) on delete cascade,
    submission_id uuid not null,
    receipt_id uuid not null unique,
    category text not null check (category in ('bug', 'suggestion', 'opinion')),
    title text not null check (length(title) between 1 and 100 and octet_length(title) <= 400),
    message text not null check (length(message) between 1 and 2000 and octet_length(message) <= 4000),
    locale text not null check (locale in ('pt-BR', 'en', 'es-419')),
    surface text check (surface in ('portal', 'account', 'about', 'journey', 'duel', 'other')),
    contact_email text check (octet_length(contact_email) between 3 and 254),
    contact_expires_at timestamptz,
    game_version text not null,
    release text not null,
    created_at timestamptz not null,
    expires_at timestamptz not null,
    primary key (owner_id, submission_id),
    check (expires_at > created_at),
    check (contact_email is null or contact_expires_at is not null),
    check (contact_expires_at is null or contact_expires_at between created_at and expires_at)
);

create index feedback_owner_created on arcane_private.feedback_submission (owner_id, created_at);
create index feedback_expires on arcane_private.feedback_submission (expires_at);
create index feedback_contact_expires on arcane_private.feedback_submission (contact_expires_at)
    where contact_email is not null;

alter table arcane_private.feedback_submission enable row level security;
create policy feedback_owner on arcane_private.feedback_submission to arcane_runtime
    using (owner_id = nullif(current_setting('arcane.owner_id', true), '')::uuid)
    with check (owner_id = nullif(current_setting('arcane.owner_id', true), '')::uuid);

create table arcane_private.feedback_daily_budget (
    day date primary key,
    accepted integer not null check (accepted > 0)
);

revoke all on arcane_private.feedback_submission, arcane_private.feedback_daily_budget
    from public, anon, authenticated, service_role;
grant select, insert on arcane_private.feedback_submission to arcane_runtime;
grant select, insert, update (accepted) on arcane_private.feedback_daily_budget to arcane_runtime;

-- Projection for an explicitly authorized operator. The account ID never enters triage.
create view arcane_private.feedback_triage with (security_barrier = true) as
    select receipt_id, category, title, message, locale, surface, game_version, release, created_at,
        case when contact_expires_at > statement_timestamp() then contact_email end as contact_email
    from arcane_private.feedback_submission
    where expires_at > statement_timestamp();

revoke all on arcane_private.feedback_triage from public, anon, authenticated, service_role, arcane_runtime;
grant usage on schema arcane_private to arcane_feedback_triage, arcane_feedback_maintenance;
grant select on arcane_private.feedback_triage to arcane_feedback_triage;

-- Single bounded batch. The caller owns scheduling and sees only counts.
create function arcane_private.expire_feedback()
    returns table (submissions integer, contacts integer, budgets integer)
    language plpgsql security definer set search_path = ''
    as $$
    begin
        delete from arcane_private.feedback_submission as report
        using (
            select owner_id, submission_id from arcane_private.feedback_submission
            where expires_at <= statement_timestamp()
            order by expires_at limit 250 for update skip locked
        ) as expired
        where (report.owner_id, report.submission_id) = (expired.owner_id, expired.submission_id);
        get diagnostics submissions = row_count;

        update arcane_private.feedback_submission as report set contact_email = null
        from (
            select owner_id, submission_id from arcane_private.feedback_submission
            where contact_email is not null and contact_expires_at <= statement_timestamp()
            order by contact_expires_at limit 250 for update skip locked
        ) as expired
        where (report.owner_id, report.submission_id) = (expired.owner_id, expired.submission_id);
        get diagnostics contacts = row_count;

        delete from arcane_private.feedback_daily_budget where day in (
            select day from arcane_private.feedback_daily_budget
            where day < (statement_timestamp() at time zone 'UTC')::date - 6
            order by day limit 250 for update skip locked
        );
        get diagnostics budgets = row_count;
        return next;
    end;
    $$;

revoke all on function arcane_private.expire_feedback()
    from public, anon, authenticated, service_role, arcane_runtime, arcane_feedback_triage;
grant execute on function arcane_private.expire_feedback() to arcane_feedback_maintenance;
