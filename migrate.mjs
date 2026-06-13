import { createClient } from "@supabase/supabase-js";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY in environment variables.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const dbPath = join(process.cwd(), "local.db");
const db = new DatabaseSync(dbPath);

const TABLES = [
  "trainers",
  "families",
  "students",
  "bills",
  "enquiries",
  "expenses",
  "dues_presets",
  "schedules",
  "attendance",
  "report_cards"
];

async function migrate() {
  for (const table of TABLES) {
    console.log(`Fetching data for ${table}...`);
    const { data, error } = await supabase.from(table).select("*");
    
    if (error) {
      console.error(`Error fetching ${table}:`, error.message);
      continue;
    }

    if (!data || data.length === 0) {
      console.log(`No data found for ${table}.`);
      continue;
    }

    console.log(`Found ${data.length} records for ${table}. Inserting into local.db...`);

    let insertedCount = 0;
    for (const row of data) {
      // Convert boolean to 1/0, handle nulls
      const cleanRow = {};
      for (const [key, val] of Object.entries(row)) {
        if (typeof val === "boolean") {
          cleanRow[key] = val ? 1 : 0;
        } else if (val === undefined) {
          cleanRow[key] = null;
        } else {
          cleanRow[key] = val;
        }
      }

      const columns = Object.keys(cleanRow);
      if (columns.length === 0) continue;

      const placeholders = columns.map(() => "?").join(", ");
      
      // Use INSERT OR REPLACE to avoid duplicate key errors while keeping existing data if not conflicting
      const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`;
      try {
        const stmt = db.prepare(sql);
        stmt.run(...columns.map(col => cleanRow[col]));
        insertedCount++;
      } catch (e) {
        console.error(`Error inserting into ${table} for id ${row.id}:`, e.message);
      }
    }
    console.log(`Successfully inserted/replaced ${insertedCount} records in ${table}.`);
  }
  
  console.log("Migration completed.");
}

migrate().catch(console.error);
