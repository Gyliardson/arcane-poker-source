-- Run on the dedicated Arcane Poker database before repairing migration history.
-- Catalog reads only. Every row must pass before the operator marks the migration applied.
with runtime as (
    select oid, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
    from pg_catalog.pg_roles where rolname = 'arcane_runtime'
),
game_tables as (
    select c.oid, c.relname, c.relrowsecurity
    from pg_catalog.pg_class c
    where c.relnamespace = to_regnamespace('arcane_private')
      and c.relname in ('player_state', 'journey_completion')
      and c.relkind = 'r'
),
session_check as (
    select p.oid, p.prosecdef, p.provolatile, p.prorettype, p.proconfig, p.prosrc
    from pg_catalog.pg_proc p
    where p.oid = to_regprocedure('arcane_private.active_session(uuid)')
),
api_roles as (
    select oid from pg_catalog.pg_roles where rolname in ('anon', 'authenticated', 'service_role')
),
owner_policies as (
    select t.relname, p.polname, p.polcmd, p.polpermissive, p.polroles,
           pg_get_expr(p.polqual, p.polrelid) as using_rule,
           pg_get_expr(p.polwithcheck, p.polrelid) as write_rule
    from pg_catalog.pg_policy p join game_tables t on t.oid = p.polrelid
),
checks(check_name, passed) as (
    select 'runtime_role', exists (
        select 1 from runtime r
        where r.rolcanlogin and not (r.rolsuper or r.rolcreatedb or r.rolcreaterole or r.rolinherit or r.rolbypassrls)
          and not exists (select 1 from pg_catalog.pg_auth_members m where m.member = r.oid)
    )
    union all
    select 'game_tables_and_rls', (select count(*) = 2 and bool_and(relrowsecurity) from game_tables)
    union all
    select 'owner_policies', (select count(*) = 2 from owner_policies) and (
        select count(*) = 2
        from owner_policies p cross join runtime r
        where (p.relname, p.polname) in (('player_state', 'player_state_owner'), ('journey_completion', 'journey_completion_owner'))
          and p.polcmd = '*' and p.polpermissive and p.polroles = array[r.oid]
          and p.using_rule = '(owner_id = (NULLIF(current_setting(''arcane.owner_id''::text, true), ''''::text))::uuid)'
          and p.write_rule = p.using_rule
    )
    union all
    select 'owner_foreign_keys', (
        select count(distinct t.oid) = 2
        from game_tables t join pg_catalog.pg_constraint c on c.conrelid = t.oid
        join pg_catalog.pg_attribute owner_column on owner_column.attrelid = t.oid and owner_column.attname = 'owner_id'
        join pg_catalog.pg_attribute auth_column on auth_column.attrelid = c.confrelid and auth_column.attname = 'id'
        where c.contype = 'f' and c.confrelid = to_regclass('auth.users') and c.confdeltype = 'c'
          and c.convalidated and c.conkey = array[owner_column.attnum] and c.confkey = array[auth_column.attnum]
    )
    union all
    select 'session_function', exists (
        select 1 from session_check f
        where f.prosecdef and f.provolatile = 's' and f.prorettype = 'boolean'::regtype
          and f.proconfig @> array['search_path=""']
          and btrim(regexp_replace(f.prosrc, '\s+', ' ', 'g')) =
              'select exists ( select 1 from auth.sessions where id = session_uuid and user_id = nullif(current_setting(''arcane.owner_id'', true), '''')::uuid );'
    )
    union all
    select 'grants', (select count(*) = 3 from api_roles) and exists (
        select 1 from runtime r cross join session_check f
        where has_schema_privilege(r.oid, to_regnamespace('arcane_private'), 'USAGE')
          and not has_schema_privilege(r.oid, to_regnamespace('arcane_private'), 'CREATE')
          and has_function_privilege(r.oid, f.oid, 'EXECUTE')
          and (select count(*) from game_tables t
               where has_table_privilege(r.oid, t.oid, 'SELECT')
                 and has_table_privilege(r.oid, t.oid, 'INSERT')
                 and has_table_privilege(r.oid, t.oid, 'DELETE')
                 and has_table_privilege(r.oid, t.oid, 'UPDATE') = (t.relname = 'player_state')
                 and not has_table_privilege(r.oid, t.oid, 'TRUNCATE, REFERENCES, TRIGGER')) = 2
          and not has_table_privilege(r.oid, to_regclass('auth.sessions'), 'SELECT, INSERT, UPDATE, DELETE')
          and not exists (
              select 1 from api_roles a
              where has_schema_privilege(a.oid, to_regnamespace('arcane_private'), 'USAGE, CREATE')
                 or has_function_privilege(a.oid, f.oid, 'EXECUTE')
                 or exists (select 1 from game_tables t
                            where has_table_privilege(a.oid, t.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'))
          )
    )
)
select check_name, coalesce(passed, false) as passed from checks order by check_name;
