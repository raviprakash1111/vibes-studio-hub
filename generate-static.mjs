import server from "./dist/server/server.js";
import fs from "fs";
import path from "path";

async function generate() {
  console.log("Generating index.html...");
  const request = new Request("http://localhost/");
  const response = await server.fetch(request, {}, {});
  const html = await response.text();
  
  if (response.status !== 200) {
    console.error("Failed to render HTML:", html);
    process.exit(1);
  }

  const outPath = path.join(process.cwd(), "dist/client/index.html");
  fs.writeFileSync(outPath, html, "utf-8");
  console.log(`Successfully generated ${outPath}`);
}

generate().catch(console.error);
