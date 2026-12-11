-- Staging prototype. Use the same transaction as the independently audited runtime fence.
begin;
set local lock_timeout = '500ms';
set local statement_timeout = '5s';
set local idle_in_transaction_session_timeout = '5s';

do $check$
begin
    if current_user <> 'postgres'
        or not has_table_privilege('auth.users', 'DELETE, TRIGGER')
        or not has_column_privilege('auth.sessions', 'user_id', 'SELECT')
        or not has_column_privilege('storage.objects', 'owner_id', 'SELECT') then
        raise exception 'Unsupported managed Auth operator privileges';
    end if;
    if has_function_privilege('arcane_runtime', 'arcane_private.active_session(uuid)', 'EXECUTE')
        or has_table_privilege('arcane_runtime', 'arcane_private.player_state', 'INSERT, UPDATE, DELETE')
        or has_table_privilege('arcane_runtime', 'arcane_private.journey_completion', 'INSERT, DELETE') then
        raise exception 'Arcane runtime fence must be closed';
    end if;
    if exists (select 1 from arcane_private.journey_completion where journey_id = 'arcane-account-deletion-v1') then
        raise exception 'A legacy deletion claim is still pending';
    end if;
end
$check$;

create role arcane_account_executor nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
grant usage on schema arcane_private to arcane_account_executor;

create table arcane_private.account_deletion_receipt (
    fingerprint bytea primary key,
    completed_at timestamptz not null default clock_timestamp()
);
create index account_deletion_receipt_expiration
    on arcane_private.account_deletion_receipt(completed_at);
alter table arcane_private.account_deletion_receipt enable row level security;
revoke all on table arcane_private.account_deletion_receipt
    from public, anon, authenticated, service_role, supabase_auth_admin, arcane_runtime, arcane_account_executor;

create function arcane_private.guard_account_delete() returns trigger
language plpgsql security invoker set search_path = ''
as $guard$
begin
    if tg_op = 'DELETE' and current_user = 'postgres'
        and current_setting('arcane.account_delete_owner', true) = old.id::text then
        return old;
    end if;
    raise exception 'Auth user deletion requires the Arcane transaction' using errcode = '42501';
end
$guard$;

revoke all on function arcane_private.guard_account_delete()
    from public, anon, authenticated, service_role, supabase_auth_admin, arcane_runtime, arcane_account_executor;
create trigger arcane_require_account_delete_transaction
    before delete on auth.users
    for each row execute function arcane_private.guard_account_delete();
create trigger arcane_deny_account_soft_delete
    before update of deleted_at on auth.users
    for each row when (old.deleted_at is distinct from new.deleted_at and new.deleted_at is not null)
    execute function arcane_private.guard_account_delete();

create function arcane_private.delete_account(target_owner uuid, signed_session uuid) returns boolean
language plpgsql security definer set search_path = ''
as $delete$
declare
    receipt bytea;
begin
    if target_owner is null or signed_session is null then
        return false;
    end if;

    -- The two-key advisory namespace is disjoint from the gameplay owner locks.
    -- Close/open tooling takes the corresponding exclusive lock.
    perform pg_advisory_xact_lock_shared(1544040904, 3);
    if not has_function_privilege('arcane_account_executor', 'arcane_private.delete_account(uuid,uuid)', 'EXECUTE')
        or not has_function_privilege('arcane_runtime', 'arcane_private.active_session(uuid)', 'EXECUTE')
        or not has_table_privilege('arcane_runtime', 'arcane_private.player_state', 'INSERT')
        or not has_table_privilege('arcane_runtime', 'arcane_private.player_state', 'UPDATE')
        or not has_table_privilege('arcane_runtime', 'arcane_private.player_state', 'DELETE')
        or not has_table_privilege('arcane_runtime', 'arcane_private.journey_completion', 'INSERT')
        or not has_table_privilege('arcane_runtime', 'arcane_private.journey_completion', 'DELETE') then
        raise exception 'Account deletion is fenced' using errcode = '55P03';
    end if;

    perform pg_advisory_xact_lock(
        ('x' || substr(replace(target_owner::text, '-', ''), 1, 16))::bit(64)::bigint
    );
    receipt := sha256(convert_to('arcane-account-delete-v3/' || target_owner::text || '/' || signed_session::text, 'UTF8'));

    -- Lock in parent-to-child order and recheck the session after obtaining the lock.
    perform 1 from auth.users
    where id = target_owner and exists (select 1 from auth.sessions where id = signed_session and user_id = target_owner)
    for update;
    if not found then
        return exists (
            select 1 from arcane_private.account_deletion_receipt
            where fingerprint = receipt and completed_at > clock_timestamp() - interval '24 hours'
        );
    end if;
    perform 1 from auth.sessions where id = signed_session and user_id = target_owner for update;
    if not found then
        return false;
    end if;

    if exists (select 1 from storage.objects where owner_id = target_owner::text or owner = target_owner) then
        raise exception 'Delete owned Storage objects before deleting the account' using errcode = '55000';
    end if;

    -- A transaction-local setting is accepted only in the definer's effective role.
    -- It is cleared before returning and can never authorize an Auth HTTP backend.
    perform set_config('arcane.account_delete_owner', target_owner::text, true);
    delete from auth.users where id = target_owner;
    if not found then
        raise exception 'Active session without an Auth identity' using errcode = '23503';
    end if;
    perform set_config('arcane.account_delete_owner', '', true);

    insert into arcane_private.account_deletion_receipt(fingerprint) values (receipt)
        on conflict do nothing;
    delete from arcane_private.account_deletion_receipt where fingerprint in (
        select fingerprint from arcane_private.account_deletion_receipt
        where completed_at <= clock_timestamp() - interval '24 hours'
        order by completed_at
        limit 32 for update skip locked
    );
    return true;
end
$delete$;

revoke all on function arcane_private.delete_account(uuid, uuid)
    from public, anon, authenticated, service_role, supabase_auth_admin, arcane_runtime, arcane_account_executor;
-- The open operation grants EXECUTE only after the guarded pair is verified.
commit;
