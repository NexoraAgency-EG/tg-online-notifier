import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const releaseDir = path.join(rootDir, "release");
const stageDir = path.join(releaseDir, "hosting-stage");
const outZip = path.join(releaseDir, "tg-online-notifier-hosting.zip");

const requiredFiles = ["app.js", "package.json", "package-lock.json", ".env.example", "dist"];
for (const rel of requiredFiles) {
  if (!fs.existsSync(path.join(rootDir, rel))) {
    console.error(`Missing required path: ${rel}. Run "npm run build" first.`);
    process.exit(1);
  }
}

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });
if (fs.existsSync(outZip)) {
  fs.rmSync(outZip, { force: true });
}

for (const item of ["app.js", "package.json", "package-lock.json", ".env.example"]) {
  fs.copyFileSync(path.join(rootDir, item), path.join(stageDir, item));
}
fs.cpSync(path.join(rootDir, "dist"), path.join(stageDir, "dist"), { recursive: true });

const setupNotes = [
  "tg-online-notifier — Shared Node.js Hosting Upload Bundle",
  "========================================================",
  "",
  "1. Upload the contents of this zip to your hosting app folder.",
  "2. Rename .env.example -> .env and fill in TG_API_ID, TG_API_HASH,",
  "   TG_SESSION_STRING (generate locally via 'npm run generate-session'),",
  "   TARGET_USERS, and optionally DASHBOARD_TOKEN.",
  "3. In your hosting Node.js Selector (cPanel / DirectAdmin / Passenger):",
  "   - Node.js version: 20.x or 22.x",
  "   - Application mode: Production",
  "   - Startup file: app.js",
  "4. Run 'npm ci --omit=dev' (or click 'Run NPM Install' in your panel).",
  "5. Start the app and check https://your-domain.com/health.",
  "",
].join("\n");

fs.writeFileSync(path.join(stageDir, "HOSTING_SETUP.txt"), setupNotes, "utf8");

if (process.platform === "win32") {
  const psCmd = [
    "$ProgressPreference = 'SilentlyContinue'",
    "Add-Type -AssemblyName System.IO.Compression.FileSystem",
    `[System.IO.Compression.ZipFile]::CreateFromDirectory('${stageDir}', '${outZip}')`,
  ].join("; ");
  execFileSync("powershell", ["-NoProfile", "-Command", psCmd], { stdio: "inherit" });
} else {
  execFileSync("zip", ["-r", outZip, "."], { cwd: stageDir, stdio: "inherit" });
}

fs.rmSync(stageDir, { recursive: true, force: true });

const sizeKb = (fs.statSync(outZip).size / 1024).toFixed(1);
console.log(`\n✅ Created shared hosting bundle: ${outZip} (${sizeKb} KB)\n`);
