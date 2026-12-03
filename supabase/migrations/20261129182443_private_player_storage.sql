-- The operator provisions the runtime password separately in the provider console.
create role arcane_runtime nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;

create schema arcane_private;
revoke all on schema arcane_private from public, anon, authenticated, service_role;
grant usage on schema arcane_private to arcane_runtime;

create table arcane_private.player_state (
    owner_id uuid not null references auth.users(id) on delete cascade,
    slot text not null check (slot in ('profile', 'expedition', 'chronicle', 'grimoire', 'records')),
    payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 1048576),
    updated_at timestamptz not null default clock_timestamp(),
    primary key (owner_id, slot)
);

create table arcane_private.journey_completion (
    owner_id uuid not null references auth.users(id) on delete cascade,
    journey_id text not null check (length(journey_id) between 1 and 96),
    completed_at timestamptz not null default clock_timestamp(),
    primary key (owner_id, journey_id)
);

alter table arcane_private.player_state enable row level security;
alter table arcane_private.journey_completion enable row level security;

create policy player_state_owner on arcane_private.player_state to arcane_runtime
    using (owner_id = nullif(current_setting('arcane.owner_id', true), '')::uuid)
    with check (owner_id = nullif(current_setting('arcane.owner_id', true), '')::uuid);

create policy journey_completion_owner on arcane_private.journey_completion to arcane_runtime
    using (owner_id = nullif(current_setting('arcane.owner_id', true), '')::uuid)
    with check (owner_id = nullif(current_setting('arcane.owner_id', true), '')::uuid);

revoke all on all tables in schema arcane_private from public, anon, authenticated, service_role;
grant select, insert, update, delete on arcane_private.player_state to arcane_runtime;
grant select, insert, delete on arcane_private.journey_completion to arcane_runtime;

-- Refresh-token revocation must also prevent use of an otherwise valid access JWT.
create function arcane_private.active_session(session_uuid uuid) returns boolean
    language sql stable security definer set search_path = ''
    as $$
        select exists (
            select 1 from auth.sessions
            where id = session_uuid
            and user_id = nullif(current_setting('arcane.owner_id', true), '')::uuid
        );
    $$;

revoke all on function arcane_private.active_session(uuid) from public, anon, authenticated, service_role;
grant execute on function arcane_private.active_session(uuid) to arcane_runtime;
