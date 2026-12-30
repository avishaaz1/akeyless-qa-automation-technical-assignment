#!/usr/bin/env node
// Cross-platform project entry point. Wrappers at the repo root call this file.
// Never print .env values, access keys, passwords or tokens.

import { spawn } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, realpathSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_PATH = path.join(ROOT, ".env");
const ENV_EXAMPLE_PATH = path.join(ROOT, ".env.example");
const PLAYWRIGHT_DIR = path.join(ROOT, "playwright-tests");
const DEMO_DIR = path.join(ROOT, "dynamic-secret-demo");
const COMPOSE_FILE = path.join(ROOT, "docker", "docker-compose.yml");
const IS_WINDOWS = process.platform === "win32";

const WAIT_TIMEOUT_MS = 120_000;
const WAIT_POLL_MS = 2_000;
const GATEWAY_CONFIG_PORT = 8000;
const GATEWAY_API_PORT = 8081;
const REPORT_PORT = 9323;
const REPORT_INDEX = path.join(PLAYWRIGHT_DIR, "playwright-report", "index.html");
const ALLOWED_LOGIN_MODES = ["api-key", "github", "manual"];

const PLACEHOLDER_VALUES = new Set([
  "replace-me",
  "changeme",
  "change-me",
  "your-github-username",
  "your-github-user",
  "p-xxxxxxxx",
  "p-xxxxxxxxxxxx",
  "replace-with-script-access-key",
]);

const TEST_REQUIRED_VARS = [
  "AKEYLESS_ACCESS_ID",
  "AKEYLESS_ACCESS_KEY",
  "CANDIDATE_PATH",
  "TASK2_ACCESS_ID",
  "TASK2_ACCESS_KEY",
];

const LAB_REQUIRED_VARS = [
  "GATEWAY_ACCESS_ID",
  "GATEWAY_ACCESS_KEY",
  "POSTGRES_DB",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "SCRIPT_ACCESS_ID",
  "SCRIPT_ACCESS_KEY",
  "DYNAMIC_SECRET_NAME",
  "AKEYLESS_GATEWAY_API_URL",
];

const GITHUB_REQUIRED_VARS = ["GITHUB_USERNAME", "GITHUB_PASSWORD", "GITHUB_OIDC_ACCESS_ID"];

const DOCKER_REQUIRED_VARS = [
  "GATEWAY_ACCESS_ID",
  "GATEWAY_ACCESS_KEY",
  "POSTGRES_DB",
  "POSTGRES_USER",
  "POSTGRES_PASSWORD",
  "SCRIPT_ACCESS_ID",
];

const COMMANDS = {
  setup: "Install dependencies, validate .env, start the lab unless --tests-only, then typecheck.",
  doctor: "Read-only checks of tools, .env names, Docker, reachability and installed dependencies.",
  "run-all": "Check the environment, start Docker if needed, cleanup, run the suite, then the demo.",
  test: "Run the full Playwright suite headless.",
  "test-headed": "Run the full Playwright suite headed.",
  cleanup: "Delete leftover PlaywrightSecret-* items in CANDIDATE_PATH.",
  "cleanup-dry-run": "List leftover PlaywrightSecret-* items in CANDIDATE_PATH without deleting.",
  "docker-up": "Start PostgreSQL and the Gateway with Docker Compose.",
  "docker-down": "Stop the lab containers. Volumes are kept unless --volumes is passed.",
  "docker-ps": "Show lab container status.",
  demo: "Run the dynamic-secret demo.",
  "demo-verify-expiry": "Run the demo and wait until the temporary DB user is revoked.",
  report: "Open the Playwright HTML report at http://localhost:9323/.",
  help: "Show this help.",
};

function log(message) {
  console.log(message);
}

function fail(message, exitCode = 1) {
  console.error(message);
  process.exit(exitCode);
}

function npmBin() {
  return IS_WINDOWS ? "npm.cmd" : "npm";
}

function npxBin() {
  return IS_WINDOWS ? "npx.cmd" : "npx";
}

function canonicalPath(targetPath) {
  try {
    return realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

function samePath(left, right) {
  const a = canonicalPath(left);
  const b = canonicalPath(right);
  return IS_WINDOWS ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function assertRepositoryRoot() {
  const required = [
    ".env.example",
    path.join("docker", "docker-compose.yml"),
    "playwright-tests",
    "dynamic-secret-demo",
    path.join("scripts", "project.mjs"),
  ];
  for (const relativePath of required) {
    if (!existsSync(path.join(ROOT, relativePath))) {
      fail(`This script must live in the repository root. Missing: ${relativePath}`);
    }
  }
  if (!samePath(process.cwd(), ROOT)) {
    fail(`Run this command from the repository root:\n  ${ROOT}\nCurrent folder:\n  ${path.resolve(process.cwd())}`);
  }
}

function parseArgs(argv) {
  const flags = new Set();
  const positional = [];
  for (const arg of argv) {
    if (arg.startsWith("--")) {
      flags.add(arg);
    } else {
      positional.push(arg);
    }
  }
  return { command: positional[0] ?? "help", flags };
}

function spawnSpec(command, args) {
  // Windows needs cmd.exe to run npm.cmd / npx.cmd. shell:true is avoided so arguments stay intact.
  if (IS_WINDOWS && command.toLowerCase().endsWith(".cmd")) {
    return { command: "cmd.exe", args: ["/d", "/s", "/c", command, ...args] };
  }
  return { command, args };
}

function run(command, args, options = {}) {
  return new Promise((resolve) => {
    const spec = spawnSpec(command, args);
    const child = spawn(spec.command, spec.args, {
      cwd: options.cwd ?? ROOT,
      stdio: "inherit",
      shell: false,
      env: options.env ?? process.env,
    });
    child.on("error", (error) => {
      console.error(`Could not start ${command}: ${error.message}`);
      resolve(1);
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });
}

function runCapture(command, args, options = {}) {
  return new Promise((resolve) => {
    const spec = spawnSpec(command, args);
    const child = spawn(spec.command, spec.args, {
      cwd: options.cwd ?? ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
      env: options.env ?? process.env,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", () => resolve({ code: 1, stdout, stderr }));
    child.on("exit", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

function parseEnvFile(filePath) {
  const values = {};
  if (!existsSync(filePath)) {
    return values;
  }
  const text = readFileSync(filePath, "utf8");
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) {
      continue;
    }
    const separator = line.indexOf("=");
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function isIncomplete(value) {
  if (value === undefined) {
    return true;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return true;
  }
  if (trimmed.startsWith("<") && trimmed.endsWith(">")) {
    return true;
  }
  if (PLACEHOLDER_VALUES.has(trimmed.toLowerCase())) {
    return true;
  }
  return trimmed.includes("<") && trimmed.includes(">");
}

function normalizeLoginMode(value) {
  return (value ?? "").trim().toLowerCase();
}

function fileLoginMode(fileEnv) {
  return normalizeLoginMode(fileEnv.LOGIN_MODE) || "api-key";
}

function loginModeConflict(fileEnv) {
  const fromFile = fileLoginMode(fileEnv);
  const fromShell = process.env.LOGIN_MODE ? normalizeLoginMode(process.env.LOGIN_MODE) : "";
  if (fromShell && fromShell !== fromFile) {
    return { fromFile, fromShell };
  }
  return null;
}

function reportLoginModeConflict(conflict) {
  log(
    `FAIL: LOGIN_MODE conflict. The shell has LOGIN_MODE=${conflict.fromShell}, but .env has LOGIN_MODE=${conflict.fromFile}.`
  );
  log("Unset the shell LOGIN_MODE variable, or set it to the same value as .env.");
}

function resolveLoginMode(fileEnv) {
  const mode = fileLoginMode(fileEnv);
  if (!ALLOWED_LOGIN_MODES.includes(mode)) {
    fail(`LOGIN_MODE must be one of: ${ALLOWED_LOGIN_MODES.join(", ")}`);
  }
  const conflict = loginModeConflict(fileEnv);
  if (conflict) {
    reportLoginModeConflict(conflict);
    process.exit(1);
  }
  return mode;
}

function requiredVars(testsOnly, loginMode) {
  const names = testsOnly ? [...TEST_REQUIRED_VARS] : [...TEST_REQUIRED_VARS, ...LAB_REQUIRED_VARS];
  if (loginMode === "github") {
    names.push(...GITHUB_REQUIRED_VARS);
  }
  return names;
}

function missingEnvNames(env, testsOnly, loginMode) {
  return requiredVars(testsOnly, loginMode).filter((name) => isIncomplete(env[name]));
}

function printMissingEnv(missing) {
  log("Incomplete .env variables (names only):");
  for (const name of missing) {
    log(`- ${name}`);
  }
}

async function checkTool(name, command, args, validate) {
  const result = await runCapture(command, args);
  const output = `${result.stdout} ${result.stderr}`.trim();
  if (result.code !== 0) {
    return { ok: false, detail: `${name} is not available` };
  }
  if (validate && !validate(output)) {
    return { ok: false, detail: `${name} is installed but does not meet the requirement` };
  }
  return { ok: true, detail: `${name} is available` };
}

function nodeMajor(versionText) {
  const match = versionText.match(/v?(\d+)/);
  return match ? Number(match[1]) : 0;
}

async function checkTools(needDocker) {
  const results = [];
  results.push(await checkTool("Git", "git", ["--version"]));
  const nodeCheck = await checkTool("Node.js", "node", ["-v"], (output) => nodeMajor(output) >= 20);
  if (!nodeCheck.ok && nodeMajor(process.version) >= 20) {
    results.push({ ok: true, detail: "Node.js is available" });
  } else {
    results.push({
      ok: nodeMajor(process.version) >= 20,
      detail: nodeMajor(process.version) >= 20 ? "Node.js 20+ is available" : "Node.js 20+ is required",
    });
  }
  results.push(await checkTool("npm", npmBin(), ["-v"]));
  if (needDocker) {
    results.push(await checkTool("Docker", "docker", ["version"]));
    results.push(await checkTool("Docker Compose", "docker", ["compose", "version"]));
  }
  return results;
}

function printCheckResults(results) {
  for (const result of results) {
    log(`${result.ok ? "OK" : "FAIL"}: ${result.detail}`);
  }
}

function ensureEnvFile() {
  if (existsSync(ENV_PATH)) {
    return { created: false };
  }
  if (!existsSync(ENV_EXAMPLE_PATH)) {
    fail("Missing .env.example. Cannot create .env.");
  }
  copyFileSync(ENV_EXAMPLE_PATH, ENV_PATH);
  return { created: true };
}

function depsInstalled() {
  return {
    playwright: existsSync(path.join(PLAYWRIGHT_DIR, "node_modules", "@playwright", "test")),
    demo: existsSync(path.join(DEMO_DIR, "node_modules", "tsx")),
  };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function canConnect(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const finish = (ok) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1500);
    socket.on("connect", () => finish(true));
    socket.on("timeout", () => finish(false));
    socket.on("error", () => finish(false));
  });
}

async function postgresHealth() {
  const result = await runCapture("docker", ["inspect", "--format", "{{.State.Health.Status}}", "lab-postgres"]);
  return result.stdout.trim();
}

async function containerRunning(name) {
  const result = await runCapture("docker", ["inspect", "--format", "{{.State.Running}}", name]);
  return result.stdout.trim() === "true";
}

async function waitForLab() {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const health = await postgresHealth();
    const gatewayUp = (await canConnect(GATEWAY_CONFIG_PORT)) || (await canConnect(GATEWAY_API_PORT));
    if (health === "healthy" && gatewayUp) {
      log("OK: PostgreSQL is healthy and the Gateway is reachable.");
      return true;
    }
    await wait(WAIT_POLL_MS);
  }
  log("FAIL: timed out waiting for PostgreSQL health and Gateway reachability.");
  return false;
}

function composeArgs(extra) {
  return ["compose", "-f", COMPOSE_FILE, "--env-file", ENV_PATH, ...extra];
}

function childEnv(fileEnv, extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.PLAYWRIGHT_BROWSERS_PATH;
  // dotenv does not override a variable that is already set, so the child must receive the .env mode.
  env.LOGIN_MODE = fileLoginMode(fileEnv);
  return env;
}

function loadValidatedEnv(testsOnly) {
  if (!existsSync(ENV_PATH)) {
    fail("Missing .env. Run setup first.");
  }
  const fileEnv = parseEnvFile(ENV_PATH);
  const loginMode = resolveLoginMode(fileEnv);
  return { fileEnv, loginMode, missing: missingEnvNames(fileEnv, testsOnly, loginMode) };
}

async function dockerUp() {
  if (!existsSync(ENV_PATH)) {
    fail("Missing .env. Run setup first.");
  }
  const fileEnv = parseEnvFile(ENV_PATH);
  const dockerMissing = DOCKER_REQUIRED_VARS.filter((name) => isIncomplete(fileEnv[name]));
  if (dockerMissing.length > 0) {
    printMissingEnv(dockerMissing);
    return 1;
  }
  log("Starting PostgreSQL and the Gateway from the repository root...");
  const code = await run("docker", composeArgs(["up", "-d"]), { cwd: ROOT });
  if (code !== 0) {
    return code;
  }
  return (await waitForLab()) ? 0 : 1;
}

async function dockerDown(flags) {
  if (!existsSync(ENV_PATH)) {
    fail("Missing .env. Run setup first.");
  }
  const extra = flags.has("--volumes") ? ["down", "-v"] : ["down"];
  if (flags.has("--volumes")) {
    log("Stopping the lab and deleting volumes because --volumes was requested.");
  } else {
    log("Stopping the lab. Volumes are kept.");
  }
  return run("docker", composeArgs(extra), { cwd: ROOT });
}

async function dockerPs() {
  if (!existsSync(ENV_PATH)) {
    fail("Missing .env. Run setup first.");
  }
  return run("docker", composeArgs(["ps"]), { cwd: ROOT });
}

async function npmCi(projectDir) {
  log(`Installing dependencies in ${path.basename(projectDir)}...`);
  return run(npmBin(), ["ci"], { cwd: projectDir });
}

async function installChromium() {
  log("Ensuring Playwright Chromium is installed...");
  return run(npxBin(), ["playwright", "install", "chromium"], { cwd: PLAYWRIGHT_DIR });
}

async function typecheckProjects(includeDemo) {
  log("Typechecking playwright-tests...");
  const playwrightCode = await run(npmBin(), ["run", "typecheck"], { cwd: PLAYWRIGHT_DIR });
  if (!includeDemo) {
    return playwrightCode;
  }
  log("Typechecking dynamic-secret-demo...");
  const demoCode = await run(npmBin(), ["run", "typecheck"], { cwd: DEMO_DIR });
  return playwrightCode !== 0 ? playwrightCode : demoCode;
}

async function runNpmScript(projectDir, script, fileEnv, extraEnv = {}) {
  return run(npmBin(), ["run", script], { cwd: projectDir, env: childEnv(fileEnv, extraEnv) });
}

async function openReport() {
  if (!existsSync(REPORT_INDEX)) {
    log("FAIL: no Playwright HTML report was found.");
    log("Run one of these commands first:");
    log("  node scripts/project.mjs run-all");
    log("  node scripts/project.mjs test");
    return 1;
  }
  log("Opening the Playwright HTML report at http://localhost:9323/");
  log("Stop the report server with Ctrl+C.");
  return run(npxBin(), ["playwright", "show-report", "--host", "localhost", "--port", String(REPORT_PORT)], {
    cwd: PLAYWRIGHT_DIR,
  });
}

function printHelp() {
  log("Usage: node scripts/project.mjs <command> [flags]");
  log("Run every command from the repository root.");
  log("");
  for (const [name, description] of Object.entries(COMMANDS)) {
    log(`  ${name.padEnd(20)} ${description}`);
  }
  log("");
  log("Flags:");
  log("  --tests-only     setup: skip Docker and the dynamic-secret demo");
  log("  --no-report      run-all: do not open the Playwright HTML report");
  log("  --volumes        docker-down: also delete Compose volumes");
}

async function doctor(testsOnly) {
  log("Doctor: read-only environment checks.");
  const toolResults = await checkTools(!testsOnly);
  printCheckResults(toolResults);

  if (!existsSync(ENV_PATH)) {
    log("FAIL: .env is missing.");
    return 1;
  }
  log("OK: .env exists.");

  const fileEnv = parseEnvFile(ENV_PATH);
  const conflict = loginModeConflict(fileEnv);
  if (conflict) {
    reportLoginModeConflict(conflict);
  } else {
    log(`OK: LOGIN_MODE is ${fileLoginMode(fileEnv)}.`);
  }

  const loginMode = fileLoginMode(fileEnv);
  const missing = missingEnvNames(fileEnv, testsOnly, loginMode);
  if (missing.length > 0) {
    log("FAIL: .env is incomplete.");
    printMissingEnv(missing);
  } else {
    log("OK: required .env variable names are filled.");
  }

  const deps = depsInstalled();
  log(deps.playwright ? "OK: playwright-tests dependencies are installed." : "FAIL: playwright-tests dependencies are missing.");
  if (!testsOnly) {
    log(deps.demo ? "OK: dynamic-secret-demo dependencies are installed." : "FAIL: dynamic-secret-demo dependencies are missing.");
  }

  let labOk = true;
  if (!testsOnly) {
    const postgresRunning = await containerRunning("lab-postgres");
    const gatewayRunning = await containerRunning("lab-akeyless-gateway");
    const health = postgresRunning ? await postgresHealth() : "missing";
    const postgresReachable = await canConnect(Number(fileEnv.POSTGRES_PORT || 5432));
    const gatewayReachable = (await canConnect(GATEWAY_CONFIG_PORT)) || (await canConnect(GATEWAY_API_PORT));
    log(postgresRunning ? `OK: lab-postgres is running (${health}).` : "FAIL: lab-postgres is not running.");
    log(gatewayRunning ? "OK: lab-akeyless-gateway is running." : "FAIL: lab-akeyless-gateway is not running.");
    log(postgresReachable ? "OK: PostgreSQL port is reachable." : "FAIL: PostgreSQL port is not reachable.");
    log(gatewayReachable ? "OK: Gateway port is reachable." : "FAIL: Gateway port is not reachable.");
    labOk = postgresRunning && gatewayRunning && health === "healthy" && postgresReachable && gatewayReachable;
  }

  const toolsOk = toolResults.every((result) => result.ok);
  const depsOk = deps.playwright && (testsOnly || deps.demo);
  const modeOk = !conflict && ALLOWED_LOGIN_MODES.includes(loginMode);
  return toolsOk && missing.length === 0 && depsOk && labOk && modeOk ? 0 : 1;
}

async function setup(flags) {
  const testsOnly = flags.has("--tests-only");
  log(testsOnly ? "Setup: tests only." : "Setup: full project.");

  const toolResults = await checkTools(!testsOnly);
  printCheckResults(toolResults);
  if (toolResults.some((result) => !result.ok)) {
    return 1;
  }

  const envState = ensureEnvFile();
  if (envState.created) {
    log("Created .env from .env.example.");
    log("Fill in the placeholder values in .env, then run setup again.");
    log("Existing .env files are never overwritten.");
    return 1;
  }
  log("OK: .env already exists and was left unchanged.");

  const fileEnv = parseEnvFile(ENV_PATH);
  const loginMode = resolveLoginMode(fileEnv);
  const missing = missingEnvNames(fileEnv, testsOnly, loginMode);
  if (missing.length > 0) {
    log("Fill the missing or placeholder variables in .env, then run setup again.");
    printMissingEnv(missing);
    return 1;
  }
  log("OK: required .env variable names are filled.");

  const playwrightInstall = await npmCi(PLAYWRIGHT_DIR);
  if (playwrightInstall !== 0) {
    return playwrightInstall;
  }
  if (!testsOnly) {
    const demoInstall = await npmCi(DEMO_DIR);
    if (demoInstall !== 0) {
      return demoInstall;
    }
  }

  const chromium = await installChromium();
  if (chromium !== 0) {
    return chromium;
  }

  if (!testsOnly) {
    const dockerCode = await dockerUp();
    if (dockerCode !== 0) {
      return dockerCode;
    }
  }

  const typecheckCode = await typecheckProjects(!testsOnly);
  if (typecheckCode !== 0) {
    return typecheckCode;
  }

  log("");
  log("Setup completed.");
  log("Next commands:");
  log("  node scripts/project.mjs doctor");
  log("  node scripts/project.mjs test");
  log("  node scripts/project.mjs cleanup-dry-run");
  if (!testsOnly) {
    log("  node scripts/project.mjs demo");
    log("  node scripts/project.mjs run-all --no-report");
  }
  return 0;
}

async function runAll(flags) {
  const summary = [];
  const record = (step, code) => {
    summary.push({ step, code });
    return code;
  };

  log("Run all: checking the environment first.");
  const tools = await checkTools(true);
  printCheckResults(tools);
  if (record("tools", tools.every((result) => result.ok) ? 0 : 1) !== 0) {
    printSummary(summary);
    return 1;
  }

  if (!existsSync(ENV_PATH)) {
    log("FAIL: .env is missing. Run setup first.");
    record("env", 1);
    printSummary(summary);
    return 1;
  }

  const fileEnv = parseEnvFile(ENV_PATH);
  const conflict = loginModeConflict(fileEnv);
  if (conflict) {
    reportLoginModeConflict(conflict);
    record("env", 1);
    printSummary(summary);
    return 1;
  }

  const loginMode = resolveLoginMode(fileEnv);
  const missing = missingEnvNames(fileEnv, false, loginMode);
  if (missing.length > 0) {
    printMissingEnv(missing);
    record("env", 1);
    printSummary(summary);
    return 1;
  }
  record("env", 0);

  const deps = depsInstalled();
  if (!deps.playwright || !deps.demo) {
    log("FAIL: dependencies are missing. Run setup first.");
    record("dependencies", 1);
    printSummary(summary);
    return 1;
  }
  record("dependencies", 0);

  const labReady =
    (await containerRunning("lab-postgres")) &&
    (await containerRunning("lab-akeyless-gateway")) &&
    (await postgresHealth()) === "healthy" &&
    ((await canConnect(GATEWAY_CONFIG_PORT)) || (await canConnect(GATEWAY_API_PORT)));
  let labOk = true;
  if (!labReady) {
    labOk = record("docker-up", await dockerUp()) === 0;
  } else {
    log("OK: lab containers are already running.");
    record("docker-up", 0);
  }

  record("cleanup", await runNpmScript(PLAYWRIGHT_DIR, "cleanup", fileEnv));
  record("test", await run(npmBin(), ["test"], { cwd: PLAYWRIGHT_DIR, env: childEnv(fileEnv) }));
  if (!labOk) {
    log("FAIL: skipping the dynamic-secret demo because the lab is not ready.");
    record("demo", 1);
  } else {
    record("demo", await runNpmScript(DEMO_DIR, "start", fileEnv));
  }

  if (!flags.has("--no-report")) {
    record("report", await runNpmScript(PLAYWRIGHT_DIR, "report", fileEnv));
  }

  printSummary(summary);
  return summary.some((item) => item.code !== 0) ? 1 : 0;
}

function printSummary(summary) {
  log("");
  log("Summary:");
  for (const item of summary) {
    log(`- ${item.step}: ${item.code === 0 ? "passed" : `failed (${item.code})`}`);
  }
}

async function requireReadyEnv(testsOnly) {
  const loaded = loadValidatedEnv(testsOnly);
  if (loaded.missing.length > 0) {
    printMissingEnv(loaded.missing);
    return null;
  }
  return loaded;
}

async function main() {
  const parsed = parseArgs(process.argv.slice(2));
  const command = parsed.flags.has("--help") ? "help" : parsed.command;
  const flags = parsed.flags;
  if (!COMMANDS[command]) {
    printHelp();
    process.exit(1);
  }

  assertRepositoryRoot();

  let code = 0;
  switch (command) {
    case "help":
      printHelp();
      break;
    case "setup":
      code = await setup(flags);
      break;
    case "doctor":
      code = await doctor(flags.has("--tests-only"));
      break;
    case "run-all":
      code = await runAll(flags);
      break;
    case "test": {
      const loaded = await requireReadyEnv(true);
      code = loaded ? await run(npmBin(), ["test"], { cwd: PLAYWRIGHT_DIR, env: childEnv(loaded.fileEnv) }) : 1;
      break;
    }
    case "test-headed": {
      const loaded = await requireReadyEnv(true);
      code = loaded ? await runNpmScript(PLAYWRIGHT_DIR, "test:headed", loaded.fileEnv) : 1;
      break;
    }
    case "cleanup": {
      const loaded = await requireReadyEnv(true);
      code = loaded ? await runNpmScript(PLAYWRIGHT_DIR, "cleanup", loaded.fileEnv) : 1;
      break;
    }
    case "cleanup-dry-run": {
      const loaded = await requireReadyEnv(true);
      code = loaded ? await runNpmScript(PLAYWRIGHT_DIR, "cleanup:dry-run", loaded.fileEnv) : 1;
      break;
    }
    case "docker-up":
      code = await dockerUp();
      break;
    case "docker-down":
      code = await dockerDown(flags);
      break;
    case "docker-ps":
      code = await dockerPs();
      break;
    case "demo": {
      const loaded = await requireReadyEnv(false);
      code = loaded ? await runNpmScript(DEMO_DIR, "start", loaded.fileEnv) : 1;
      break;
    }
    case "demo-verify-expiry": {
      const loaded = await requireReadyEnv(false);
      code = loaded ? await runNpmScript(DEMO_DIR, "start", loaded.fileEnv, { VERIFY_EXPIRY: "true" }) : 1;
      break;
    }
    case "report":
      code = await openReport();
      break;
    default:
      printHelp();
      code = 1;
  }
  process.exit(code);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Unexpected error");
  process.exit(1);
});
