-- Run once with psql and a private seller_id variable in the dedicated project.
begin;
create schema mlc_standalone;
revoke all on schema mlc_standalone from public, anon, authenticated, service_role;
create table mlc_standalone.connection (
  singleton boolean primary key default true check (singleton),
  seller text not null check(seller ~ '^[0-9]+$'),
  version integer not null default 0,
  envelope text,
  pairing jsonb
);
alter table mlc_standalone.connection enable row level security;
revoke all on mlc_standalone.connection from public, anon, authenticated, service_role;
insert into mlc_standalone.connection(seller) values (:'seller_id');
commit;
