#!/usr/bin/env bash
set -euo pipefail
# Ephemeral local PostgreSQL only. No Supabase keys, grants, or production endpoints.
export PATH="$(pg_config --bindir):$PATH"
base=$(mktemp -d)
trap 'pg_ctl -D "$base/data" -m immediate stop >/dev/null || true; rm -rf "$base"' EXIT
initdb -D "$base/data" -A trust >/dev/null
pg_ctl -D "$base/data" -o "-c listen_addresses='' -k $base" -w start
{
  cat <<'SQL'
create role anon;
create role authenticated;
create schema mlc_standalone;
create table mlc_standalone.connection (singleton boolean,version int);
insert into mlc_standalone.connection values (true,3);
SQL
  sed '/^create extension/d; /^select cron.schedule/d' .github/renewal/monitor.sql
  cat <<'SQL'
do $$
declare t bigint:=(extract(epoch from now())*1000)::bigint;
  v record;
begin
  if not exists(select from mlc_standalone.renewal_health where severity='unknown' and recovery_requested) then raise exception 'startup'; end if;
  for v in select * from (values (-1,'healthy'),(0,'due'),(15,'warning'),(30,'critical'),(45,'emergency'),(60,'expired')) as f(age,level) loop
    update mlc_standalone.renewal_health set revision=3,outcome='verified',due_ms=t-60000*v.age-1,expires_ms=t+60000*(60-v.age)-1;
    perform mlc_standalone.evaluate_renewal();
    if not exists(select from mlc_standalone.renewal_health where severity=v.level and recovery_requested=(v.age>=5)) then raise exception 'failed %',v; end if;
  end loop;
  update mlc_standalone.renewal_health set outcome='blocked';
  perform mlc_standalone.evaluate_renewal();
  if not exists(select from mlc_standalone.renewal_health where severity='blocked' and not recovery_requested) then raise exception 'replay'; end if;
end $$;
SQL
} | psql -X -h "$base" -d postgres -v ON_ERROR_STOP=1
