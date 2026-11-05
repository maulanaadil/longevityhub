#!/usr/bin/env bun
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

const GATEWAY = process.env.LH_GATEWAY ?? "http://localhost:8080";
const STAFF_PASSWORD = process.env.SEED_DEV_PASSWORD ?? "Rahasia-Dev-123";
const MEMBER_PASSWORD = "Verify-Member-2026!";
const RUN_DIR = resolve(process.env.LH_RUN_DIR ?? ".verify/run");
const PORTS = { gateway: 8080, identity: 8081, member: 8082, dashboard: 3000 };

mkdirSync(join(RUN_DIR, "tokens"), { recursive: true });

const sh = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  return {
    ok: r.status === 0,
    out: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(),
  };
};

const listener = (port: number) => {
  const pid = sh("lsof", [
    "-nP",
    `-iTCP:${port}`,
    "-sTCP:LISTEN",
    "-t",
  ]).out.split("\n")[0];
  if (!pid) return null;
  const cwd = sh("lsof", ["-a", "-p", pid, "-d", "cwd", "-Fn"])
    .out.split("\n")
    .find((l) => l.startsWith("n"))
    ?.slice(1);
  return { pid, cwd: cwd ?? "?" };
};

const status = async (url: string) => {
  try {
    return (
      await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
      })
    ).status;
  } catch {
    return 0;
  }
};

const tokenFile = (who: string) => join(RUN_DIR, "tokens", `${who}.json`);
const tokenOf = (who: string) => {
  if (who === "anon") return undefined;
  if (!existsSync(tokenFile(who)))
    throw new Error(
      `No token for "${who}". Run: lh.ts staff <email> or lh.ts member`,
    );
  return JSON.parse(readFileSync(tokenFile(who), "utf8")).accessToken as string;
};

const api = async (
  method: string,
  path: string,
  body?: unknown,
  token?: string,
) => {
  const res = await fetch(`${GATEWAY}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  appendFileSync(
    join(RUN_DIR, "http.log"),
    `${new Date().toISOString()} ${method} ${path} → ${res.status}\n` +
      (body === undefined ? "" : `  request: ${JSON.stringify(body)}\n`) +
      `  response: ${text.slice(0, 4000)}\n`,
  );
  return { status: res.status, body: json };
};

const totp = (email: string) => {
  const r = sh("bun", [
    "run",
    "--cwd",
    "services/identity-service",
    "totp",
    email,
  ]);
  const code = r.out.match(/code\s+(\d{6})/)?.[1];
  if (!code) throw new Error(`TOTP failed for ${email}: ${r.out}`);
  return code;
};

const envValue = (file: string, key: string) =>
  existsSync(file)
    ? readFileSync(file, "utf8")
        .match(new RegExp(`^${key}=(.*)$`, "m"))?.[1]
        ?.trim()
    : undefined;

const doctor = async () => {
  const head = sh("git", ["rev-parse", "--short", "HEAD"]).out;
  const branch = sh("git", ["branch", "--show-current"]).out;
  console.log(`checkout   ${process.cwd()} @ ${branch} ${head}`);
  const containers = sh("docker", ["ps", "--format", "{{.Names}} {{.Status}}"]);
  console.log(
    `docker     ${
      containers.ok
        ? containers.out
            .split("\n")
            .filter((l) => /postgres|gcs/.test(l))
            .join(" | ") || "postgres/gcs NOT running"
        : "docker NOT reachable"
    }`,
  );
  let healthy =
    containers.ok &&
    /postgres.*healthy/.test(containers.out) &&
    /gcs/.test(containers.out);
  for (const [name, port] of Object.entries(PORTS)) {
    const owner = listener(port);
    const code = await status(
      name === "dashboard"
        ? `http://localhost:${port}/login`
        : `http://localhost:${port}/healthz`,
    );
    const ours = owner?.cwd.startsWith(process.cwd()) ?? false;
    healthy &&= code === 200 && ours;
    console.log(
      `${name.padEnd(10)} :${port} ${owner ? `pid ${owner.pid} cwd ${owner.cwd}${ours ? "" : "  ← NOT this checkout"}` : "not listening"} → ${code || "no answer"}`,
    );
  }
  const storageHost =
    envValue("services/member-service/.env", "STORAGE_PUBLIC_EMULATOR_HOST") ??
    "http://localhost:4443";
  const storageCode = await status(`${storageHost}/storage/v1/b`);
  healthy &&= storageCode === 200;
  console.log(
    `storage    ${storageHost} (signed upload host) → ${storageCode || "no answer, fix STORAGE_PUBLIC_EMULATOR_HOST"}`,
  );
  const attached = existsSync(join(RUN_DIR, "attached"));
  console.log(
    `run dir    ${RUN_DIR}${existsSync(join(RUN_DIR, "dev.pid")) ? " (stack started by this run)" : attached ? " (attached to an existing stack)" : ""}`,
  );
  console.log(healthy ? "READY" : "NOT READY");
  return healthy;
};

const waitReady = async (seconds: number) => {
  for (let i = 0; i < seconds; i++) {
    const codes = await Promise.all([
      status(`http://localhost:${PORTS.gateway}/healthz`),
      status(`http://localhost:${PORTS.identity}/healthz`),
      status(`http://localhost:${PORTS.member}/healthz`),
      status(`http://localhost:${PORTS.dashboard}/login`),
    ]);
    if (codes.every((c) => c === 200)) return true;
    await Bun.sleep(1000);
  }
  return false;
};

const launch = async () => {
  if (listener(PORTS.gateway)) {
    writeFileSync(join(RUN_DIR, "attached"), "");
    console.log(
      "A stack is already listening on :8080; attaching without starting or stopping anything.",
    );
    return doctor();
  }
  const infra = sh("docker", [
    "compose",
    "up",
    "-d",
    "--wait",
    "postgres",
    "gcs",
  ]);
  if (!infra.ok)
    throw new Error(
      `docker compose failed (is OrbStack/Docker running?)\n${infra.out}`,
    );
  for (const step of [
    ["run", "db:migrate"],
    ["run", "seed"],
  ]) {
    const r = sh("bun", step);
    writeFileSync(join(RUN_DIR, `${step[1]!.replace(":", "-")}.log`), r.out);
    if (!r.ok) throw new Error(`bun ${step.join(" ")} failed, see ${RUN_DIR}`);
  }
  const log = openSync(join(RUN_DIR, "dev.log"), "a");
  const dev = spawn("bunx", ["turbo", "run", "dev", "--ui=stream"], {
    detached: true,
    stdio: ["ignore", log, log],
  });
  dev.unref();
  writeFileSync(join(RUN_DIR, "dev.pid"), String(dev.pid));
  const ready = await waitReady(180);
  if (!ready)
    throw new Error(
      `Stack not ready after 180 s, see ${join(RUN_DIR, "dev.log")}`,
    );
  console.log(`Started stack (process group ${dev.pid}).`);
  return doctor();
};

const cleanup = () => {
  const pidFile = join(RUN_DIR, "dev.pid");
  if (!existsSync(pidFile)) {
    console.log("This run did not start the stack; nothing to stop.");
    return;
  }
  const pgid = Number(readFileSync(pidFile, "utf8"));
  try {
    process.kill(-pgid, "SIGTERM");
    console.log(`Stopped process group ${pgid}.`);
  } catch {
    console.log(`Process group ${pgid} already gone.`);
  }
  rmSync(pidFile);
  console.log(`Evidence kept in ${RUN_DIR}`);
};

const staff = async (email: string) => {
  const first = await api("POST", "/v1/auth/sign-in", {
    identifier: email,
    password: STAFF_PASSWORD,
    totpCode: totp(email),
  });
  if (first.status !== 200 || first.body.mfaPending)
    throw new Error(`Staff sign-in failed: ${JSON.stringify(first.body)}`);
  writeFileSync(tokenFile(email), JSON.stringify(first.body));
  console.log(`Signed in ${email}; use "${email}" as <who>.`);
};

const member = async (hubCode: string) => {
  const hubs = await api("GET", "/v1/hubs");
  const hub = hubs.body.items.find((h: { code: string }) => h.code === hubCode);
  if (!hub) throw new Error(`Hub ${hubCode} not found; run the seed`);
  const stamp = String(Date.now());
  const phone = `0812${stamp.slice(-8)}`;
  const nik = `3174${stamp.slice(-12)}`;
  const signUp = await api("POST", "/v1/auth/sign-up", {
    phone,
    password: MEMBER_PASSWORD,
  });
  if (signUp.status !== 201)
    throw new Error(`Sign-up failed: ${JSON.stringify(signUp.body)}`);
  const who = `member-${phone}`;
  writeFileSync(
    tokenFile(who),
    JSON.stringify({ ...signUp.body, phone, nik, hubId: hub.id }),
  );
  console.log(JSON.stringify({ who, phone, nik, hubId: hub.id }));
};

const parseBody = (arg?: string) =>
  arg === undefined
    ? undefined
    : JSON.parse(
        arg.startsWith("@") ? readFileSync(arg.slice(1), "utf8") : arg,
      );

const call = async (
  who: string,
  method: string,
  path: string,
  bodyArg?: string,
) => {
  const res = await api(
    method.toUpperCase(),
    path,
    parseBody(bodyArg),
    tokenOf(who),
  );
  console.log(JSON.stringify({ status: res.status, body: res.body }, null, 2));
  if (res.status >= 400 && !process.env.LH_ALLOW_ERROR) process.exitCode = 1;
};

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  mp4: "video/mp4",
  mov: "video/quicktime",
};

const upload = async (
  who: string,
  uploadUrlPath: string,
  file: string,
  extraArg?: string,
) => {
  const bytes = readFileSync(file);
  const contentType = CONTENT_TYPES[file.split(".").pop()!.toLowerCase()];
  if (!contentType) throw new Error(`Unsupported file type: ${file}`);
  const token = tokenOf(who);
  const target = await api(
    "POST",
    uploadUrlPath,
    {
      ...parseBody(extraArg),
      fileName: file.split("/").pop(),
      contentType,
      sizeBytes: bytes.length,
    },
    token,
  );
  if (target.status !== 201)
    throw new Error(`upload-url failed: ${JSON.stringify(target.body)}`);
  const put = await fetch(target.body.uploadUrl, {
    method: target.body.method,
    headers: target.body.headers,
    body: bytes,
  }).catch((e) => {
    throw new Error(
      `storage unreachable at ${new URL(target.body.uploadUrl).origin}: ${(e as Error).message}`,
    );
  });
  appendFileSync(
    join(RUN_DIR, "http.log"),
    `${new Date().toISOString()} ${target.body.method} <storage> → ${put.status}\n`,
  );
  if (!put.ok)
    throw new Error(`storage upload failed: ${put.status} ${await put.text()}`);
  const id = target.body.documentId ?? target.body.proofId;
  await call(
    who,
    "POST",
    uploadUrlPath.replace(/upload-url$/, `${id}/confirm`),
  );
};

const shot = async (
  who: string,
  route: string,
  name: string,
  viewport = "1440,900",
) => {
  if (!/^\/(?!\/)/.test(route))
    throw new Error(`Route must be a path on the dashboard: ${route}`);
  if (!existsSync(tokenFile(who)))
    throw new Error(`No token for "${who}". Run: lh.ts staff <email>`);
  const { accessToken, refreshToken } = JSON.parse(
    readFileSync(tokenFile(who), "utf8"),
  );
  const session = { lh_at: accessToken, lh_rt: refreshToken };
  const url = `http://localhost:${PORTS.dashboard}${route}`;
  const page = await fetch(url, {
    redirect: "manual",
    headers: {
      cookie: Object.entries(session)
        .map(([key, value]) => `${key}=${value}`)
        .join("; "),
    },
  });
  if (page.status !== 200)
    throw new Error(
      `${route} answered ${page.status} for ${who} (${page.headers.get("location") ?? "no redirect"}); a screenshot would not show that page.`,
    );
  const state = join(RUN_DIR, "tokens", `${who}.state.json`);
  writeFileSync(
    state,
    JSON.stringify({
      cookies: Object.entries(session).map(([key, value]) => ({
        name: key,
        value,
        domain: "localhost",
        path: "/",
        expires: -1,
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
      })),
      origins: [],
    }),
  );
  const out = join(RUN_DIR, `${name}.png`);
  const r = spawnSync(
    "bunx",
    [
      "playwright@1.64",
      "screenshot",
      "--full-page",
      `--load-storage=${state}`,
      `--viewport-size=${viewport}`,
      url,
      out,
    ],
    { cwd: "/tmp", encoding: "utf8" },
  );
  rmSync(state);
  if (r.status !== 0)
    throw new Error(`Screenshot failed: ${r.error?.message ?? r.stderr}`);
  console.log(out);
};

const [command, ...args] = process.argv.slice(2);
const commands: Record<string, () => Promise<unknown> | unknown> = {
  doctor: async () => {
    if (!(await doctor())) process.exitCode = 1;
  },
  launch,
  cleanup,
  staff: () => staff(args[0]!),
  member: () => member(args[0] ?? "JKT01"),
  call: () => call(args[0]!, args[1]!, args[2]!, args[3]),
  upload: () => upload(args[0]!, args[1]!, args[2]!, args[3]),
  shot: () => shot(args[0]!, args[1]!, args[2]!, args[3]),
};

const run = commands[command ?? ""];
if (!run) {
  console.log(`Usage (from the repo root, with LH_RUN_DIR set):
  lh.ts doctor                          read-only: infra, ports, owning checkout, health
  lh.ts launch                          start infra + migrate + seed + dev stack, or attach to a running one
  lh.ts cleanup                         stop only the stack this run started; evidence stays
  lh.ts staff <email>                   sign a seeded staff user in (password + TOTP)
  lh.ts member [HUB_CODE]               sign up a fresh member; prints <who>
  lh.ts call <who|anon> <METHOD> <path> [json|@file]
  lh.ts upload <who> <upload-url path> <file> [extra json]   e.g. /v1/me/registration/documents/upload-url ktp.jpg '{"type":"KTP"}'
  lh.ts shot <who> <route> <name> [W,H]  screenshot a dashboard route signed in as <who>; default viewport 1440,900`);
  process.exitCode = 2;
} else {
  try {
    await run();
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  }
}
