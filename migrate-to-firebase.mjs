import { executeQuery } from "./src/lib/db.server.ts";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, setDoc, doc } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDHXdiD2eMvODJExkDB2mrKTh3z6w-yoyE",
  authDomain: "vibes-studio-hub.firebaseapp.com",
  projectId: "vibes-studio-hub",
  storageBucket: "vibes-studio-hub.firebasestorage.app",
  messagingSenderId: "757862713787",
  appId: "1:757862713787:web:3618c34c1fb1b3aca91c9e",
  measurementId: "G-H1MVF514MD"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const tables = [
  "students",
  "bills",
  "dues_presets",
  "enquiries",
  "schedules",
  "attendance",
  "expenses",
  "trainers",
  "report_cards",
  "families"
];

async function migrateData() {
  console.log("Starting migration to Firebase...");

  for (const table of tables) {
    console.log(`\nMigrating table: ${table}`);
    try {
      const { data, error } = await executeQuery({ table, action: "select", select: "*" });
      
      if (error) {
        console.error(`Error fetching ${table} from local.db:`, error);
        continue;
      }

      if (!data || data.length === 0) {
        console.log(`No records found in ${table}. Skipping.`);
        continue;
      }

      console.log(`Found ${data.length} records. Uploading to Firestore...`);
      
      let successCount = 0;
      for (const record of data) {
        try {
          const id = record.id;
          if (!id) {
            console.warn("Record missing ID, skipping:", record);
            continue;
          }
          await setDoc(doc(db, table, id), record);
          successCount++;
        } catch (err) {
          console.error(`Failed to upload record to ${table}:`, err);
        }
      }
      console.log(`✅ Successfully migrated ${successCount}/${data.length} records to ${table}.`);

    } catch (err) {
      console.error(`Unexpected error migrating ${table}:`, err);
    }
  }

  console.log("\nMigration complete! You can safely delete local.db and this script.");
  process.exit(0);
}

migrateData();
