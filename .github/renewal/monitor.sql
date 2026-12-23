create extension if not exists pg_cron;
create table mlc_standalone.renewal_health (
  singleton boolean primary key default true check (singleton),
  revision bigint not null default -1,
  issued_ms bigint, due_ms bigint, expires_ms bigint,
  outcome text not null default 'unknown' check(outcome in ('unknown','verified','renewed','connected','recovered','blocked')),
  observed_at timestamptz, rotated_at timestamptz,
  checked_at timestamptz, severity text not null default 'unknown',
  recovery_requested boolean not null default false
);
alter table mlc_standalone.renewal_health enable row level security;
revoke all on mlc_standalone.renewal_health from public, anon, authenticated;
insert into mlc_standalone.renewal_health(singleton) values (true);

create function mlc_standalone.evaluate_renewal() returns void
language sql security invoker set search_path = '' as $$
  update mlc_standalone.renewal_health h
  set checked_at=now(),
      severity=case
        when outcome='blocked' then 'blocked'
        when revision<>c.version or due_ms is null then 'unknown'
        when t.ms>=expires_ms then 'expired'
        when t.ms>=least(due_ms+2700000,expires_ms-900000) then 'emergency'
        when t.ms>=least(due_ms+1800000,expires_ms-1800000) then 'critical'
        when t.ms>=least(due_ms+900000,expires_ms-2700000) then 'warning'
        when t.ms>=due_ms then 'due' else 'healthy' end,
      recovery_requested=outcome<>'blocked' and
          (revision<>c.version or due_ms is null or t.ms>=due_ms+300000)
  from mlc_standalone.connection c, (select extract(epoch from now())*1000 as ms) t
  where h.singleton and c.singleton;
$$;
revoke all on function mlc_standalone.evaluate_renewal() from public, anon, authenticated;
select mlc_standalone.evaluate_renewal();
select cron.schedule('mlc-renewal-watch-v1','*/5 * * * *','select mlc_standalone.evaluate_renewal()');
