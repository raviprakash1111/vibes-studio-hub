import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

console.log("Building for GitHub Pages...");
try {
  // Build the app
  process.env.GITHUB_PAGES = 'true';
  execSync('npm run build', { stdio: 'inherit', env: process.env });
  
  const clientDist = path.join(process.cwd(), 'dist', 'client');
  
  // Create 404.html for SPA routing
  console.log("Setting up SPA routing for GitHub Pages...");
  const indexHtml = path.join(clientDist, 'index.html');
  const errorHtml = path.join(clientDist, '404.html');
  fs.copyFileSync(indexHtml, errorHtml);
  
  // Create .nojekyll to prevent GitHub Pages from ignoring files starting with _
  const nojekyll = path.join(clientDist, '.nojekyll');
  fs.writeFileSync(nojekyll, '');
  
  console.log("Publishing to gh-pages branch...");
  execSync('npx gh-pages -d dist/client -t', { stdio: 'inherit' });
  
  console.log("Successfully deployed to GitHub Pages!");
  console.log("It may take a few minutes for the changes to appear online.");
} catch (error) {
  console.error("Failed to deploy to GitHub Pages:", error.message);
  process.exit(1);
}
