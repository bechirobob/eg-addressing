-- Runtime roles. Run with psql variables reader_password and sim_password (hex, generated on the
-- host and kept in mode 600 env files; never committed).
--
-- console_reader: the console. Read only, with a statement timeout, in read-only transactions.
-- registry_sim:   the simulator. Inserts and updates registry rows; it cannot delete, alter the
--                 schema or touch the reference layers.

create role console_reader login password :'reader_password';
create role registry_sim login password :'sim_password';

revoke all on schema public from public;
grant usage on schema public to console_reader, registry_sim;
grant select on all tables in schema public to console_reader, registry_sim;

grant insert, update on
  location_record, location_record_version, public_code_alias, intake_case, field_assignment,
  evidence_object, correction_case, dispute_case, publication_release, publication_release_item,
  audit_event, sim_state
to registry_sim;
grant usage on all sequences in schema public to registry_sim;

alter role console_reader set default_transaction_read_only = on;
alter role console_reader set statement_timeout = '8s';
alter role registry_sim set statement_timeout = '120s';
