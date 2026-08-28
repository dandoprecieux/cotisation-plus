import fs from "fs";
import path from "path";

const root = process.cwd();

// Copy frontend build to public/ for Vercel static serving
const publicDir = path.join(root, "public");
fs.rmSync(publicDir, { recursive: true, force: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.cpSync(path.join(root, "dist", "public"), publicDir, { recursive: true });

console.log("Prepared Vercel deployment: public/");