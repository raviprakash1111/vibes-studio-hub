import { executeQuery } from "./src/lib/db.server";

async function runTest() {
  const res = await executeQuery({
    table: "students",
    action: "select",
    select: "name, batch, status",
    eq: [],
    order: [],
  });
  console.log("Students:", res.data);
}

runTest();
