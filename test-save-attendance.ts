import { executeQuery } from "./src/lib/db.server";

async function runTest() {
  console.log("Simulating save attendance...");

  try {
    // 1. Get students
    const stdRes = await executeQuery({
      table: "students",
      action: "select",
      select: "id, name, batch",
      eq: [],
      order: [],
    });
    const students = stdRes.data || [];
    console.log("Found students:", students.length);

    if (students.length === 0) {
      console.log("No students to mark attendance for.");
      return;
    }

    const testDate = "2026-06-07";
    const batch = students[0].batch;

    // 2. Query existing
    const existingRes = await executeQuery({
      table: "attendance",
      action: "select",
      select: "*",
      eq: [
        { column: "class_date", value: testDate },
        { column: "batch", value: batch },
      ],
      order: [],
    });
    const existing = existingRes.data || [];
    console.log("Found existing records:", existing.length);

    // 3. Prepare upsert records
    const records = students.slice(0, 3).map((s: any) => {
      const match = existing.find((rec: any) => rec.student_id === s.id);
      return {
        id: match?.id,
        student_id: s.id,
        batch: s.batch || batch,
        class_date: testDate,
        status: "present",
      };
    });

    console.log("Upserting records:", records);

    const upsertRes = await executeQuery({
      table: "attendance",
      action: "upsert",
      data: records,
    });

    console.log("Upsert result error:", upsertRes.error);
    console.log("Upsert result data:", upsertRes.data);
  } catch (err) {
    console.error("Test crash:", err);
  }
}

runTest();
