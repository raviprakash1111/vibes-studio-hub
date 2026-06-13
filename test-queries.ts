import { executeQuery } from "./src/lib/db.server";

async function runTest() {
  console.log("Starting query tests...");

  try {
    console.log("Testing students query...");
    const res1 = await executeQuery({
      table: "students",
      action: "select",
      select: "id, name, phone, batch, status",
      eq: [],
      order: [{ column: "name", ascending: true }],
    });
    console.log("Students result error:", res1.error);
    console.log("Students count:", res1.data?.length);

    console.log("Testing schedules query...");
    const res2 = await executeQuery({
      table: "schedules",
      action: "select",
      select: "*",
      eq: [],
      order: [],
    });
    console.log("Schedules result error:", res2.error);
    console.log("Schedules count:", res2.data?.length);

    console.log("Testing trainers query...");
    const res3 = await executeQuery({
      table: "trainers",
      action: "select",
      select: "*",
      eq: [{ column: "status", value: "active" }],
      order: [],
    });
    console.log("Trainers result error:", res3.error);
    console.log("Trainers count:", res3.data?.length);

    console.log("Testing attendance query...");
    const res4 = await executeQuery({
      table: "attendance",
      action: "select",
      select: "*",
      eq: [{ column: "class_date", value: new Date().toISOString().slice(0, 10) }],
      order: [],
    });
    console.log("Attendance result error:", res4.error);
    console.log("Attendance count:", res4.data?.length);

    console.log("All query tests completed.");
  } catch (err) {
    console.error("Test execution failed with exception:", err);
  }
}

runTest();
