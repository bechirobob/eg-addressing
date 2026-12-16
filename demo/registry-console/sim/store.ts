// Write-through store for the simulator. Rows live in memory as plain objects keyed like their
// columns; changed rows are flushed in batches as upserts, in foreign-key order. Rows already in
// the database go before new rows in each statement so a superseded version or code alias gives
// up its "current" slot before its successor claims it.

import type pg from "pg";

export type LngLat = [number, number];
export type Row = Record<string, unknown> & { id?: number };

interface Spec {
  table: string;
  cols: string[];
  points?: string[];
  json?: string[];
  mode: "upsert" | "insert";
}

export const SPECS = {
  location_record: {
    table: "location_record",
    cols: ["id", "record_type", "lifecycle_state", "building_id", "district_code", "locality_id", "road_id", "current_version", "created_at", "updated_at"],
    mode: "upsert",
  },
  location_record_version: {
    table: "location_record_version",
    cols: ["id", "record_id", "version_no", "lifecycle_state", "label", "point", "capture_method", "accuracy_m", "quality_state", "classification", "change_reason", "recorded_from", "recorded_to"],
    points: ["point"],
    mode: "upsert",
  },
  public_code_alias: {
    table: "public_code_alias",
    cols: ["id", "code", "record_id", "code_state", "issued_at", "state_changed_at"],
    mode: "upsert",
  },
  intake_case: {
    table: "intake_case",
    cols: ["id", "case_no", "source_class", "intake_state", "district_code", "building_id", "point", "capture_method", "accuracy_m", "contact_masked", "handler_id", "record_id", "submitted_at", "updated_at", "closed_at", "next_step_at"],
    points: ["point"],
    mode: "upsert",
  },
  field_assignment: {
    table: "field_assignment",
    cols: ["id", "assignment_no", "intake_case_id", "agent_id", "assignment_state", "attempt", "district_code", "assigned_at", "due_at", "started_at", "captured_at", "reviewed_at", "reviewer_id", "captured_point", "accuracy_m", "quality_result", "updated_at", "next_step_at"],
    points: ["captured_point"],
    mode: "upsert",
  },
  evidence_object: {
    table: "evidence_object",
    cols: ["id", "owner_kind", "owner_id", "evidence_kind", "sha256", "size_bytes", "classification", "retention_state", "captured_at"],
    mode: "insert",
  },
  correction_case: {
    table: "correction_case",
    cols: ["id", "case_no", "record_id", "correction_type", "case_state", "source_class", "handler_id", "submitted_at", "updated_at", "closed_at", "next_step_at"],
    mode: "upsert",
  },
  dispute_case: {
    table: "dispute_case",
    cols: ["id", "case_no", "record_id", "dispute_type", "case_state", "handler_id", "submitted_at", "updated_at", "closed_at", "next_step_at"],
    mode: "upsert",
  },
  publication_release: {
    table: "publication_release",
    cols: ["id", "release_no", "projection_type", "release_state", "item_count", "manifest_sha256", "cut_at", "requested_at", "approved_at", "published_at", "approved_by", "updated_at", "next_step_at"],
    mode: "upsert",
  },
  publication_release_item: {
    table: "publication_release_item",
    cols: ["release_id", "record_version_id", "code_alias_id", "projection_state"],
    mode: "insert",
  },
  audit_event: {
    table: "audit_event",
    cols: ["id", "at", "actor_kind", "actor_id", "subject_kind", "subject_id", "subject_ref", "from_state", "to_state", "decision_type", "district_code", "detail"],
    json: ["detail"],
    mode: "insert",
  },
} satisfies Record<string, Spec>;

export type Kind = keyof typeof SPECS;
const ORDER = Object.keys(SPECS) as Kind[];
const BATCH = 400;

export class Store {
  #dirty = new Map<Kind, Set<Row>>(ORDER.map((kind) => [kind, new Set()]));
  #persisted = new WeakSet<Row>();
  #ids = new Map<Kind, number>();
  rowsWritten = 0;
  readonly db: pg.Pool | pg.PoolClient;

  constructor(db: pg.Pool | pg.PoolClient) {
    this.db = db;
  }

  setNextId(kind: Kind, next: number) {
    this.#ids.set(kind, next);
  }

  nextId(kind: Kind): number {
    const id = this.#ids.get(kind) ?? 1;
    this.#ids.set(kind, id + 1);
    return id;
  }

  markPersisted(row: Row) {
    this.#persisted.add(row);
  }

  touch(kind: Kind, row: Row) {
    this.#dirty.get(kind)!.add(row);
  }

  pending(): number {
    let n = 0;
    for (const set of this.#dirty.values()) n += set.size;
    return n;
  }

  async flush() {
    for (const kind of ORDER) {
      const set = this.#dirty.get(kind)!;
      if (set.size === 0) continue;
      const rows = [...set].sort((a, b) => Number(this.#persisted.has(b)) - Number(this.#persisted.has(a)));
      set.clear();
      for (let i = 0; i < rows.length; i += BATCH) await this.#write(SPECS[kind], rows.slice(i, i + BATCH));
      for (const row of rows) this.#persisted.add(row);
      this.rowsWritten += rows.length;
    }
  }

  async #write(spec: Spec, rows: Row[]) {
    const values: unknown[] = [];
    const tuples = rows.map((row) => {
      const cells = spec.cols.map((col) => {
        let value = row[col] ?? null;
        if (spec.points?.includes(col)) {
          const point = value as LngLat | null;
          values.push(point ? `SRID=4326;POINT(${point[0]} ${point[1]})` : null);
          return `$${values.length}::geometry`;
        }
        if (spec.json?.includes(col)) {
          values.push(value === null ? null : JSON.stringify(value));
          return `$${values.length}::jsonb`;
        }
        if (value instanceof Date && Number.isNaN(value.getTime())) value = null;
        values.push(value);
        return `$${values.length}`;
      });
      return `(${cells.join(", ")})`;
    });
    let sql = `insert into ${spec.table} (${spec.cols.join(", ")}) values ${tuples.join(", ")}`;
    if (spec.mode === "upsert") {
      sql += ` on conflict (id) do update set ${spec.cols
        .filter((c) => c !== "id")
        .map((c) => `${c} = excluded.${c}`)
        .join(", ")}`;
    }
    await this.db.query(sql, values);
  }
}

/** Select list that returns every column of a table, points as [lng, lat]. */
export function selectList(kind: Kind, alias = ""): string {
  const spec: Spec = SPECS[kind];
  const p = alias ? `${alias}.` : "";
  return spec.cols
    .map((col) => (spec.points?.includes(col) ? `case when ${p}${col} is null then null else json_build_array(st_x(${p}${col}), st_y(${p}${col})) end as ${col}` : `${p}${col}`))
    .join(", ");
}
