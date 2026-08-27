import fs from "fs";
import path from "path";

const root = process.cwd();

// Copy frontend build to public/ for Vercel static serving
const publicDir = path.join(root, "public");
fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.cpSync(path.join(root, "dist", "public"), publicDir, { recursive: true });

// Write vercel-entry.js that imports pre-bundled code
const entryPath = path.join(root, "vercel-entry.js");
fs.writeFileSync(entryPath, `import app from "./dist/index.js";
export default app;
`);
console.log("Prepared Vercel deployment: vercel-entry.js + public/");
