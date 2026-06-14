// DEPRECATED: This local SQLite implementation has been replaced with Firebase Firestore.
// It is kept for historical reference and local data migration scripts.
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import crypto from "node:crypto";

const dbPath = join(process.cwd(), "local.db");
const db = new DatabaseSync(dbPath);

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    age INTEGER,
    batch TEXT,
    joining_date TEXT NOT NULL,
    monthly_fee REAL NOT NULL DEFAULT 0,
    admission_fee REAL NOT NULL DEFAULT 0,
    admission_paid INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'continuing',
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS bills (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    bill_month TEXT NOT NULL,
    amount REAL NOT NULL,
    payment_date TEXT NOT NULL,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    notes TEXT,
    created_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS dues_presets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    q TEXT NOT NULL DEFAULT '',
    batch_filter TEXT NOT NULL DEFAULT 'all',
    month_filter TEXT NOT NULL DEFAULT 'all',
    sort_by TEXT NOT NULL DEFAULT 'amount_desc',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS enquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    source TEXT,
    group_name TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS schedules (
    id TEXT PRIMARY KEY,
    batch TEXT NOT NULL,
    day_of_week INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    batch TEXT NOT NULL,
    class_date TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_student_batch_date ON attendance(student_id, batch, class_date);
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    amount REAL NOT NULL,
    expense_date TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS trainers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    specialties TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    comp_type TEXT NOT NULL DEFAULT 'fixed',
    rate REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

try {
  db.exec("ALTER TABLE schedules ADD COLUMN trainer_id TEXT REFERENCES trainers(id) ON DELETE SET NULL;");
} catch (e) {
  // Column already exists
}

db.exec(`
  CREATE TABLE IF NOT EXISTS report_cards (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    evaluation_date TEXT NOT NULL,
    technique INTEGER NOT NULL,
    musicality INTEGER NOT NULL,
    memory INTEGER NOT NULL,
    focus INTEGER NOT NULL,
    comments TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    parent_phone TEXT,
    parent_email TEXT,
    discount_type TEXT NOT NULL DEFAULT 'percentage',
    discount_value REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

try {
  db.exec("ALTER TABLE students ADD COLUMN family_id TEXT REFERENCES families(id) ON DELETE SET NULL;");
} catch (e) {
  // Column already exists
}

try {
  db.exec("ALTER TABLE enquiries ADD COLUMN group_name TEXT;");
} catch (e) {
  // Column already exists
}

// Helper to sanitize row data for SQLite (convert booleans to 0/1, keep nulls/undefined correctly)
function sanitizeForDb(obj: any): any {
  const clean: any = {};
  Object.keys(obj).forEach((key) => {
    let val = obj[key];
    if (typeof val === "boolean") {
      val = val ? 1 : 0;
    } else if (val === undefined) {
      val = null;
    }
    clean[key] = val;
  });
  return clean;
}

// Helper to convert row data back to client format (convert 0/1 back to boolean for specific columns)
function mapFromDb(table: string, row: any): any {
  if (!row) return row;
  const mapped = { ...row };

  if (table === "students" && "admission_paid" in mapped) {
    mapped.admission_paid = mapped.admission_paid === 1;
  }

  return mapped;
}

/** Tables that carry created_at / updated_at timestamps managed by the app. */
const TIMESTAMPED_TABLES = new Set([
  "students",
  "dues_presets",
  "enquiries",
  "schedules",
  "attendance",
  "expenses",
  "trainers",
  "report_cards",
  "families",
]);

export async function executeQuery(state: any): Promise<{ data: any; error: any }> {
  try {
    const { table, action, select, eq = [], order = [], single, maybeSingle, data, upsertOptions } = state;

    if (action === "select") {
      let isJoin = false;
      let joinFields: string[] = [];
      let sql = "";
      const params: any[] = [];

      let joinTable = "";
      if (table === "bills" && select.includes("students")) {
        isJoin = true;
        joinTable = "students";

        // Extract fields inside students(...)
        const match = select.match(/students\(([^)]+)\)/);
        if (match) {
          joinFields = match[1].split(",").map((s: string) => s.trim());
        } else {
          joinFields = ["name", "batch", "phone"]; // default fallback
        }

        // Clean up the bills columns
        const cleanSelect = select.replace(/students\([^)]+\)/, "").trim().replace(/,\s*$/, "").replace(/^,\s*/, "");
        const selectCols: string[] = [];

        if (cleanSelect === "*" || cleanSelect === "") {
          selectCols.push("bills.*");
        } else {
          cleanSelect.split(",").forEach((col: string) => {
            const trimmed = col.trim();
            if (trimmed) selectCols.push(`bills.${trimmed}`);
          });
        }

        // Add join fields with prefix
        joinFields.forEach((field) => {
          selectCols.push(`students.${field} AS student_join_${field}`);
        });

        sql = `SELECT ${selectCols.join(", ")} FROM bills LEFT JOIN students ON bills.student_id = students.id`;
      } else if (table === "students" && select.includes("families")) {
        isJoin = true;
        joinTable = "families";

        // Extract fields inside families(...)
        const match = select.match(/families\(([^)]+)\)/);
        if (match) {
          joinFields = match[1].split(",").map((s: string) => s.trim());
        } else {
          joinFields = ["name", "discount_type", "discount_value"];
        }

        // Clean up the students columns
        const cleanSelect = select.replace(/families\([^)]+\)/, "").trim().replace(/,\s*$/, "").replace(/^,\s*/, "");
        const selectCols: string[] = [];

        if (cleanSelect === "*" || cleanSelect === "") {
          selectCols.push("students.*");
        } else {
          cleanSelect.split(",").forEach((col: string) => {
            const trimmed = col.trim();
            if (trimmed) selectCols.push(`students.${trimmed}`);
          });
        }

        // Add join fields with prefix
        joinFields.forEach((field) => {
          selectCols.push(`families.${field} AS family_join_${field}`);
        });

        sql = `SELECT ${selectCols.join(", ")} FROM students LEFT JOIN families ON students.family_id = families.id`;
      } else {
        // Simple select
        let cleanSelect = select.replace(/\s+/g, "");
        if (cleanSelect === "") cleanSelect = "*";
        sql = `SELECT ${cleanSelect} FROM ${table}`;
      }

      // WHERE clauses
      const whereParts: string[] = [];
      eq.forEach((filter: any) => {
        const colPrefix = isJoin ? `${table}.` : "";
        whereParts.push(`${colPrefix}${filter.column} = ?`);
        let val = filter.value;
        if (typeof val === "boolean") {
          val = val ? 1 : 0;
        }
        params.push(val);
      });

      if (whereParts.length > 0) {
        sql += ` WHERE ${whereParts.join(" AND ")}`;
      }

      // ORDER BY clauses
      const orderParts: string[] = [];
      order.forEach((ord: any) => {
        const colPrefix = isJoin ? `${table}.` : "";
        orderParts.push(`${colPrefix}${ord.column} ${ord.ascending ? "ASC" : "DESC"}`);
      });

      if (orderParts.length > 0) {
        sql += ` ORDER BY ${orderParts.join(", ")}`;
      }

      const stmt = db.prepare(sql);
      let rows = stmt.all(...params);

      // Map rows
      rows = rows.map((row: any) => {
        let mapped = mapFromDb(table, row);

        if (isJoin) {
          const joinedObj: any = {};
          let hasAnyNonNull = false;
          if (joinTable === "students") {
            joinFields.forEach((field) => {
              const key = `student_join_${field}`;
              if (key in mapped) {
                if (mapped[key] !== null) {
                  hasAnyNonNull = true;
                }
                joinedObj[field] = mapped[key];
                delete mapped[key];
              }
            });
            mapped.students = hasAnyNonNull ? joinedObj : null;
          } else if (joinTable === "families") {
            joinFields.forEach((field) => {
              const key = `family_join_${field}`;
              if (key in mapped) {
                if (mapped[key] !== null) {
                  hasAnyNonNull = true;
                }
                joinedObj[field] = mapped[key];
                delete mapped[key];
              }
            });
            mapped.families = hasAnyNonNull ? joinedObj : null;
          }
        }

        return mapped;
      });

      if (single || maybeSingle) {
        if (rows.length === 0) {
          if (single) {
            return { data: null, error: { message: "Row not found" } };
          }
          return { data: null, error: null };
        }
        return { data: rows[0], error: null };
      }

      return { data: rows, error: null };
    }

    else if (action === "insert") {
      const nowStr = new Date().toISOString();

      const insertOne = (rowObj: any) => {
        const id = rowObj.id || crypto.randomUUID();
        const rowData = { ...rowObj, id };

        if (!rowData.created_at) {
          rowData.created_at = nowStr;
        }
        if (TIMESTAMPED_TABLES.has(table)) {
          if (!rowData.updated_at) {
            rowData.updated_at = nowStr;
          }
        }

        const sanitized = sanitizeForDb(rowData);
        const columns = Object.keys(sanitized);
        const placeholders = columns.map(() => "?").join(", ");
        const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`;

        const stmt = db.prepare(sql);
        stmt.run(...columns.map(col => sanitized[col]));

        return mapFromDb(table, rowData);
      };

      if (Array.isArray(data)) {
        const results = data.map(obj => insertOne(obj));
        return { data: results, error: null };
      } else {
        const result = insertOne(data);
        return { data: result, error: null };
      }
    }

    else if (action === "update") {
      const nowStr = new Date().toISOString();
      const rowData = { ...data };
      if (TIMESTAMPED_TABLES.has(table)) {
        rowData.updated_at = nowStr;
      }

      const sanitized = sanitizeForDb(rowData);
      const setParts: string[] = [];
      const params: any[] = [];

      Object.keys(sanitized).forEach((col) => {
        // Do not update the id column
        if (col !== "id") {
          setParts.push(`${col} = ?`);
          params.push(sanitized[col]);
        }
      });

      const whereParts: string[] = [];
      eq.forEach((filter: any) => {
        whereParts.push(`${filter.column} = ?`);
        let val = filter.value;
        if (typeof val === "boolean") {
          val = val ? 1 : 0;
        }
        params.push(val);
      });

      if (whereParts.length === 0) {
        return { data: null, error: { message: "Update must have filters" } };
      }

      const sql = `UPDATE ${table} SET ${setParts.join(", ")} WHERE ${whereParts.join(" AND ")}`;
      const stmt = db.prepare(sql);
      stmt.run(...params);

      return { data: null, error: null };
    }

    else if (action === "delete") {
      const whereParts: string[] = [];
      const params: any[] = [];
      eq.forEach((filter: any) => {
        whereParts.push(`${filter.column} = ?`);
        let val = filter.value;
        if (typeof val === "boolean") {
          val = val ? 1 : 0;
        }
        params.push(val);
      });

      if (whereParts.length === 0) {
        return { data: null, error: { message: "Delete must have filters" } };
      }

      const sql = `DELETE FROM ${table} WHERE ${whereParts.join(" AND ")}`;
      const stmt = db.prepare(sql);
      stmt.run(...params);

      return { data: null, error: null };
    }

    else if (action === "upsert") {
      const onConflictKey = upsertOptions?.onConflict || "id";
      const nowStr = new Date().toISOString();

      const upsertOne = (rowObj: any) => {
        // Check if record exists by onConflictKey
        const conflictVal = rowObj[onConflictKey];
        let existingId = rowObj.id;

        if (!existingId) {
          if (table === "attendance" && rowObj.student_id && rowObj.batch && rowObj.class_date) {
            const checkSql = `SELECT id FROM attendance WHERE student_id = ? AND batch = ? AND class_date = ?`;
            const checkStmt = db.prepare(checkSql);
            const checkRes = checkStmt.get(rowObj.student_id, rowObj.batch, rowObj.class_date) as any;
            if (checkRes) {
              existingId = checkRes.id;
            }
          } else if (conflictVal) {
            const checkSql = `SELECT id FROM ${table} WHERE ${onConflictKey} = ?`;
            const checkStmt = db.prepare(checkSql);
            const checkRes = checkStmt.get(conflictVal) as any;
            if (checkRes) {
              existingId = checkRes.id;
            }
          }
        }

        if (existingId) {
          // Perform update
          const updateData = { ...rowObj, id: existingId };
          if (TIMESTAMPED_TABLES.has(table)) {
            updateData.updated_at = nowStr;
          }

          const sanitized = sanitizeForDb(updateData);
          const setParts: string[] = [];
          const params: any[] = [];

          Object.keys(sanitized).forEach((col) => {
            if (col !== "id") {
              setParts.push(`${col} = ?`);
              params.push(sanitized[col]);
            }
          });

          params.push(existingId);
          const sql = `UPDATE ${table} SET ${setParts.join(", ")} WHERE id = ?`;
          const stmt = db.prepare(sql);
          stmt.run(...params);

          return mapFromDb(table, updateData);
        } else {
          // Perform insert
          const id = rowObj.id || crypto.randomUUID();
          const rowData = { ...rowObj, id };
          if (!rowData.created_at) {
            rowData.created_at = nowStr;
          }
          if (TIMESTAMPED_TABLES.has(table)) {
            if (!rowData.updated_at) {
              rowData.updated_at = nowStr;
            }
          }

          const sanitized = sanitizeForDb(rowData);
          const columns = Object.keys(sanitized);
          const placeholders = columns.map(() => "?").join(", ");
          const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`;

          const stmt = db.prepare(sql);
          stmt.run(...columns.map(col => sanitized[col]));

          return mapFromDb(table, rowData);
        }
      };

      if (Array.isArray(data)) {
        const results = data.map(obj => upsertOne(obj));
        return { data: results, error: null };
      } else {
        const result = upsertOne(data);
        return { data: result, error: null };
      }
    }

    return { data: null, error: { message: `Unknown action: ${action}` } };
  } catch (err: any) {
    console.error("Local database error:", err);
    return { data: null, error: { message: err.message || "Local database error" } };
  }
}
