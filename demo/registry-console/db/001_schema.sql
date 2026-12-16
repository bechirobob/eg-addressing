-- Registry console demonstration database.
--
-- A simplified physical projection of the NLI target model (docs/sda/data-model): the entity names
-- and every lifecycle value come from controlled-vocabularies.md. Everything in this database is
-- synthetic except the OpenStreetMap reference layers (ODbL) and the governed administrative
-- reference package. It is not a registry authority and must never be connected to one.

create extension if not exists postgis;
create extension if not exists unaccent;

-- Reference geography --------------------------------------------------------------------------

create table reference_package (
  package_id text primary key,
  package_version text not null,
  source text not null,
  authority_status text not null,
  sha256 text not null,
  loaded_at timestamptz not null default now()
);

create table province (
  code text primary key,
  name text not null,
  region text not null check (region in ('BI', 'RM', 'AN')),
  sort_order smallint not null,
  geom geometry(MultiPolygon, 4326),
  geom_simple geometry(MultiPolygon, 4326)
);

create table district (
  code text primary key,
  province_code text not null references province (code),
  name text not null,
  seat_name text not null,
  seat geometry(Point, 4326),
  geom geometry(MultiPolygon, 4326),
  geom_simple geometry(MultiPolygon, 4326)
);

create table municipality (
  code text primary key,
  district_code text not null references district (code),
  name text not null
);

create table locality (
  id bigint primary key,
  name text not null,
  locality_type text not null check (locality_type in ('informal_area', 'neighbourhood', 'quarter', 'settlement', 'village')),
  district_code text references district (code),
  geom geometry(Point, 4326) not null
);

create table road (
  id bigint primary key,
  name text,
  ref text,
  road_class text not null check (road_class in ('path', 'road', 'service-road', 'street', 'track', 'unknown')),
  osm_class text not null,
  geom geometry(LineString, 4326) not null
);

create table building (
  id bigint primary key,
  osm_type text,
  name text,
  lifecycle_state text not null default 'active' check (lifecycle_state in ('candidate', 'active', 'demolished', 'retired', 'revoked')),
  province_code text references province (code),
  district_code text references district (code),
  locality_id bigint references locality (id),
  road_id bigint references road (id),
  area_m2 real,
  eligible boolean not null default false,
  footprint geometry(MultiPolygon, 4326) not null,
  centroid geometry(Point, 4326) not null,
  entrance geometry(Point, 4326)
);

create table landmark (
  id bigint primary key,
  name text,
  landmark_type text not null check (landmark_type in ('school', 'clinic', 'market', 'religious-site', 'public-office', 'natural-feature', 'other')),
  osm_class text not null,
  geom geometry(Point, 4326) not null
);

-- People ---------------------------------------------------------------------------------------
-- Simulated staff. Team follows the authority that owns each lifecycle in the data model; access
-- role is one of the four roles the pilot API defines.

create table staff (
  id smallint primary key,
  full_name text not null,
  team text not null check (team in ('registry', 'field-operations', 'gis-data', 'publication')),
  access_role text not null check (access_role in ('admin', 'editor', 'viewer', 'agency_viewer')),
  district_code text references district (code),
  active boolean not null default true
);

-- Location registry ----------------------------------------------------------------------------

create table location_record (
  id bigserial primary key,
  record_type text not null check (record_type in ('address', 'building', 'entrance', 'landmark', 'non-building-object', 'service-location', 'unit')),
  lifecycle_state text not null check (lifecycle_state in ('candidate', 'under-review', 'active', 'corrected', 'superseded', 'disputed', 'retired', 'revoked')),
  building_id bigint references building (id),
  district_code text not null references district (code),
  locality_id bigint references locality (id),
  road_id bigint references road (id),
  current_version smallint not null default 1,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create table location_record_version (
  id bigserial primary key,
  record_id bigint not null references location_record (id),
  version_no smallint not null,
  lifecycle_state text not null check (lifecycle_state in ('candidate', 'under-review', 'active', 'corrected', 'superseded', 'disputed', 'retired', 'revoked')),
  label text not null,
  point geometry(Point, 4326) not null,
  capture_method text not null check (capture_method in ('browser-gps', 'derived-from-source', 'field-device-gps', 'imported-geometry', 'manual-map-point', 'surveyed')),
  accuracy_m real,
  quality_state text not null check (quality_state in ('accepted-canonical', 'disputed', 'observed', 'quality-checked', 'rejected', 'reviewed', 'superseded', 'valid-with-warning')),
  classification text not null check (classification in ('government-internal', 'highly-restricted', 'public', 'public-after-release', 'restricted', 'security-internal')),
  change_reason text,
  recorded_from timestamptz not null,
  recorded_to timestamptz,
  unique (record_id, version_no)
);
-- recorded_to IS NULL is the only current-version marker (canonical model decision).
create unique index location_record_version_current on location_record_version (record_id) where recorded_to is null;

create table public_code_alias (
  id bigserial primary key,
  code text not null,
  record_id bigint not null references location_record (id),
  code_state text not null check (code_state in ('active-public', 'blocked', 'reserved-internal', 'retired', 'revoked', 'superseded')),
  issued_at timestamptz not null,
  state_changed_at timestamptz not null
);
create unique index public_code_alias_live on public_code_alias (code) where code_state in ('reserved-internal', 'active-public');

-- Intake, field work and evidence --------------------------------------------------------------

create table intake_case (
  id bigserial primary key,
  case_no text not null unique,
  source_class text not null check (source_class in ('citizen-submitted', 'derived-system', 'external-map-suggestion', 'fixture-training', 'gis-data-authority', 'imported-provisional', 'official-government', 'registry-authority', 'unverified-field', 'verified-field')),
  intake_state text not null check (intake_state in ('closed', 'duplicate-review', 'needs-field-check', 'promoted-to-canonical', 'rejected', 'submitted', 'under-review')),
  district_code text not null references district (code),
  building_id bigint references building (id),
  point geometry(Point, 4326) not null,
  capture_method text not null check (capture_method in ('browser-gps', 'derived-from-source', 'field-device-gps', 'imported-geometry', 'manual-map-point', 'surveyed')),
  accuracy_m real,
  contact_masked text,
  handler_id smallint references staff (id),
  record_id bigint references location_record (id),
  submitted_at timestamptz not null,
  updated_at timestamptz not null,
  closed_at timestamptz,
  next_step_at timestamptz
);

create table field_assignment (
  id bigserial primary key,
  assignment_no text not null unique,
  intake_case_id bigint not null references intake_case (id),
  agent_id smallint not null references staff (id),
  assignment_state text not null check (assignment_state in ('assigned', 'cancelled', 'evidence-approved', 'evidence-rejected', 'evidence-under-review', 'field-captured', 'in-progress', 'linked-to-canonical', 'needs-recapture')),
  attempt smallint not null default 1,
  district_code text not null references district (code),
  assigned_at timestamptz not null,
  due_at timestamptz not null,
  started_at timestamptz,
  captured_at timestamptz,
  reviewed_at timestamptz,
  reviewer_id smallint references staff (id),
  captured_point geometry(Point, 4326),
  accuracy_m real,
  quality_result text check (quality_result in ('passed', 'passed-with-warning', 'failed', 'not-applicable')),
  updated_at timestamptz not null,
  next_step_at timestamptz
);

create table evidence_object (
  id bigserial primary key,
  owner_kind text not null check (owner_kind in ('intake_case', 'field_assignment', 'correction_case')),
  owner_id bigint not null,
  evidence_kind text not null check (evidence_kind in ('gate-photo', 'plate-photo', 'street-photo', 'gps-track', 'document-scan')),
  sha256 text not null,
  size_bytes integer not null,
  classification text not null check (classification in ('government-internal', 'highly-restricted', 'public', 'public-after-release', 'restricted', 'security-internal')),
  retention_state text not null check (retention_state in ('active', 'disposed-metadata-retained', 'legal-hold', 'scheduled-disposal')),
  captured_at timestamptz not null
);

-- Corrections, disputes and publication --------------------------------------------------------

create table correction_case (
  id bigserial primary key,
  case_no text not null unique,
  record_id bigint not null references location_record (id),
  correction_type text not null check (correction_type in ('administrative-context', 'classification', 'duplicate', 'geometry', 'label')),
  case_state text not null check (case_state in ('submitted', 'under-review', 'needs-evidence', 'approved', 'rejected', 'resolved', 'closed')),
  source_class text not null check (source_class in ('citizen-submitted', 'registry-authority', 'verified-field', 'gis-data-authority')),
  handler_id smallint references staff (id),
  submitted_at timestamptz not null,
  updated_at timestamptz not null,
  closed_at timestamptz,
  next_step_at timestamptz
);

create table dispute_case (
  id bigserial primary key,
  case_no text not null unique,
  record_id bigint not null references location_record (id),
  dispute_type text not null check (dispute_type in ('authority', 'duplicate', 'geometry', 'name', 'publication')),
  case_state text not null check (case_state in ('submitted', 'under-review', 'needs-evidence', 'approved', 'rejected', 'resolved', 'closed')),
  handler_id smallint references staff (id),
  submitted_at timestamptz not null,
  updated_at timestamptz not null,
  closed_at timestamptz,
  next_step_at timestamptz
);

create table publication_release (
  id bigserial primary key,
  release_no text not null unique,
  projection_type text not null check (projection_type in ('operator-case-file', 'partner-api', 'public-lookup', 'signage-export', 'statistics')),
  release_state text not null check (release_state in ('approval-requested', 'approved', 'draft', 'published', 'suspended', 'withdrawn')),
  item_count integer not null default 0,
  manifest_sha256 text,
  cut_at timestamptz not null,
  requested_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  approved_by smallint references staff (id),
  updated_at timestamptz not null,
  next_step_at timestamptz
);

create table publication_release_item (
  release_id bigint not null references publication_release (id),
  record_version_id bigint not null references location_record_version (id),
  code_alias_id bigint not null references public_code_alias (id),
  projection_state text not null check (projection_state in ('included', 'redacted', 'superseded', 'withdrawn')),
  primary key (release_id, record_version_id)
);

-- Audit ----------------------------------------------------------------------------------------
-- Append-only. Every state change writes one row: the subject, the state it left, the state it
-- entered, who did it and, for authority decisions, the decision type.

create table audit_event (
  id bigserial primary key,
  at timestamptz not null,
  actor_kind text not null check (actor_kind in ('staff', 'resident', 'system', 'import')),
  actor_id smallint references staff (id),
  subject_kind text not null check (subject_kind in ('intake_case', 'field_assignment', 'location_record', 'public_code_alias', 'correction_case', 'dispute_case', 'publication_release')),
  subject_id bigint not null,
  subject_ref text not null,
  from_state text,
  to_state text not null,
  decision_type text check (decision_type in ('approve-geometry', 'approve-publication', 'correct-record', 'promote-record', 'resolve-dispute', 'supersede-record', 'withdraw-publication')),
  district_code text references district (code),
  detail jsonb
);

create table sim_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Indexes --------------------------------------------------------------------------------------

create index building_centroid_gix on building using gist (centroid);
create index building_footprint_gix on building using gist (footprint);
create index building_district_idx on building (district_code) where eligible;
create index road_geom_gix on road using gist (geom);
create index locality_geom_gix on locality using gist (geom);
create index landmark_geom_gix on landmark using gist (geom);
create index province_geom_gix on province using gist (geom);
create index district_geom_gix on district using gist (geom);

create index location_record_state_idx on location_record (lifecycle_state, district_code);
create index location_record_building_idx on location_record (building_id);
create index location_record_updated_idx on location_record (updated_at desc);
create index location_record_version_point_gix on location_record_version using gist (point) where recorded_to is null;
create index public_code_alias_record_idx on public_code_alias (record_id);
create index location_record_version_record_idx on location_record_version (record_id, version_no);
create index public_code_alias_code_idx on public_code_alias (code);

create index intake_case_state_idx on intake_case (intake_state, submitted_at desc);
create index intake_case_district_idx on intake_case (district_code, submitted_at desc);
create index intake_case_submitted_idx on intake_case (submitted_at desc);
create index intake_case_next_idx on intake_case (next_step_at) where next_step_at is not null;
create index intake_case_point_gix on intake_case using gist (point) where closed_at is null;
create index intake_case_record_idx on intake_case (record_id) where record_id is not null;

create index field_assignment_state_idx on field_assignment (assignment_state, assigned_at desc);
create index field_assignment_agent_idx on field_assignment (agent_id, assigned_at desc);
create index field_assignment_intake_idx on field_assignment (intake_case_id);
create index field_assignment_next_idx on field_assignment (next_step_at) where next_step_at is not null;

create index evidence_owner_idx on evidence_object (owner_kind, owner_id);
create index correction_state_idx on correction_case (case_state, submitted_at desc);
create index correction_record_idx on correction_case (record_id);
create index correction_next_idx on correction_case (next_step_at) where next_step_at is not null;
create index dispute_state_idx on dispute_case (case_state, submitted_at desc);
create index dispute_record_idx on dispute_case (record_id);
create index dispute_next_idx on dispute_case (next_step_at) where next_step_at is not null;
create index release_cut_idx on publication_release (cut_at desc);
create index release_next_idx on publication_release (next_step_at) where next_step_at is not null;
create index release_item_alias_idx on publication_release_item (code_alias_id);
create index release_item_version_idx on publication_release_item (record_version_id);

create index audit_event_at_idx on audit_event (at desc);
create index audit_event_subject_idx on audit_event (subject_kind, subject_id, at);
create index audit_event_actor_idx on audit_event (actor_id, at desc);
create index audit_event_district_idx on audit_event (district_code, at desc);
