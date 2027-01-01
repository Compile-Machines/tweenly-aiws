/**
 * A pretend backend, to work on the website without Docker, databases or the engine.
 *
 *   node infra/mock/server.ts            a guest, and free once logged in
 *   node infra/mock/server.ts pro        everybody has Pro
 *   node infra/mock/server.ts used       today's limit is used up
 *   node infra/mock/server.ts off        uploads are switched off
 *   node infra/mock/server.ts fail       every new video fails halfway
 *
 * Then `npm run dev` in ui/. Everything is kept in memory and gone when this stops. Uploads are thrown away: every
 * result is the same sample clip. /admin is not included. The answers look like those of the BFF (bff/src/controllers).
 */
import { randomBytes } from "node:crypto";
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Chunk, Job, JobChangeEvent, JobDetail, JobMode, JobStatus, PreprocessStep } from "../../ui/src/interface/Job";
import type { ProRequest } from "../../ui/src/interface/ProRequest";
import type { PlanName, Usage } from "../../ui/src/interface/Usage";
import type { Site } from "../../ui/src/lib/site";

const PORT = Number(process.env.PORT ?? 5000);
const SITUATIONS = ["normal", "pro", "used", "off", "fail"];
const situation = process.argv[2] ?? "normal";
if (!SITUATIONS.includes(situation)) {
  console.error(`Unknown situation "${situation}". Use one of: ${SITUATIONS.join(", ")}`);
  process.exit(1);
}

/** How long a new video takes, and how often its progress moves. */
const WORK_MS = 10_000;
const TICK_MS = 400;
const PRICE = 499;
const PRO_DAYS = 30;
const PLANS: Usage["plans"] = {
  guest: { dailySeconds: 30, maxClipSeconds: 10, maxFactor: 2, maxActive: 1 },
  free: { dailySeconds: 180, maxClipSeconds: 30, maxFactor: 4, maxActive: 2 },
  pro: { dailySeconds: 1800, maxClipSeconds: 180, maxFactor: 8, maxActive: 5 },
};

// samples/: the same 4 seconds, before and after the real engine
const sample = (name: string) => new URL(`./samples/${name}.mp4`, import.meta.url);
const SAMPLE = { width: 640, height: 360, fps: 30, seconds: 4, frames: 120, chunks: 2 };

// ---- What is remembered ----

interface StoredJob {
  id: number;
  owner: string;
  status: JobStatus;
  mode: JobMode;
  factor: number;
  preprocess: PreprocessStep[];
  progress: number;
  error: string | null;
  fileName: string;
  sizeBytes: number;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  workMs: number;
  fails: boolean;
  /** There from the start: doesn't count for the limits. */
  example: boolean;
}

interface User {
  id: number;
  email: string;
  name: string | null;
}

interface ApiKey {
  id: number;
  owner: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

const jobs = new Map<number, StoredJob>();
const users = new Map<string, User>();
const payments = new Map<string, ProRequest>();
const streams = new Map<ServerResponse, string>();
const seen = new Set<string>();
let keys: ApiKey[] = [];
let lastId = 100;
const nextId = () => ++lastId;

/** What goes back to the browser when something is not allowed. */
class Refused extends Error {
  status: number;
  code: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const finished = (status: JobStatus) => status === "completed" || status === "failed" || status === "cancelled";

const addJob = (owner: string, values: Partial<StoredJob>) => {
  const now = Date.now();
  const job: StoredJob = {
    id: nextId(),
    owner,
    status: "queued",
    mode: "flow",
    factor: 2,
    preprocess: [],
    progress: 0,
    error: null,
    fileName: "video.mp4",
    sizeBytes: 500_000,
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    workMs: WORK_MS,
    fails: false,
    example: false,
    ...values,
  };
  jobs.set(job.id, job);
  return job;
};

/** Every new guest finds one video of each kind. */
const addExamples = (owner: string) => {
  if (seen.has(owner)) return;
  seen.add(owner);
  const at = (minutesAgo: number, seconds = 20) => {
    const createdAt = Date.now() - minutesAgo * 60_000;
    return { example: true, createdAt, startedAt: createdAt + 500, finishedAt: createdAt + seconds * 1000 };
  };
  addJob(owner, { ...at(2880), fileName: "wrong-file.mov", status: "cancelled", progress: 30 });
  addJob(owner, { ...at(1500), fileName: "old-camera-recording.avi", status: "failed", progress: 50, error: "The video could not be read." });
  addJob(owner, { ...at(90), fileName: "flying-squirrel.mp4", status: "completed", progress: 100, factor: 4 });
  addJob(owner, { ...at(0), fileName: "a-very-long-holiday-video-with-a-very-long-name-2026.mp4", factor: 2, workMs: 5 * 60_000, finishedAt: null });
};

// ---- Videos ----

const completedChunks = (job: StoredJob) => (job.status === "completed" ? SAMPLE.chunks : Math.floor((Math.min(job.progress, 99) / 100) * SAMPLE.chunks));

const view = (job: StoredJob): Job => {
  const done = job.status === "completed";
  const iso = (time: number | null) => (time == null ? null : new Date(time).toISOString());
  return {
    id: job.id,
    status: job.status,
    mode: job.mode,
    factor: job.factor,
    preprocess: job.preprocess,
    progress: job.progress,
    error: job.error,
    source: {
      fileName: job.fileName,
      width: SAMPLE.width,
      height: SAMPLE.height,
      fps: SAMPLE.fps,
      frameCount: SAMPLE.frames,
      durationMs: SAMPLE.seconds * 1000,
      hasAudio: false,
      sizeBytes: job.sizeBytes,
      url: done ? `/api/jobs/${job.id}/source` : null,
    },
    output: {
      fps: SAMPLE.fps * job.factor,
      frameCount: (SAMPLE.frames - 1) * job.factor + 1,
      sizeBytes: done ? statSync(sample("after")).size : null,
      downloadUrl: done ? `/api/jobs/${job.id}/download` : null,
      removed: false,
    },
    chunks: { total: SAMPLE.chunks, completed: completedChunks(job) },
    timing: {
      createdAt: new Date(job.createdAt).toISOString(),
      startedAt: iso(job.startedAt),
      finishedAt: iso(job.finishedAt),
      totalMs: done && job.finishedAt ? job.finishedAt - job.createdAt : null,
    },
  };
};

const detail = (job: StoredJob): JobDetail => {
  const frameCount = SAMPLE.frames / SAMPLE.chunks;
  const chunkList = Array.from({ length: SAMPLE.chunks }, (_, index): Chunk => {
    const part = Math.max(0, Math.min(1, (job.progress / 100) * SAMPLE.chunks - index));
    const completed = index < completedChunks(job);
    const stopped = finished(job.status) && !completed;
    return {
      index,
      startFrame: index * frameCount,
      frameCount,
      framesDone: completed ? frameCount : Math.floor(part * frameCount),
      status: completed ? "completed" : stopped ? (job.status === "failed" ? "failed" : "pending") : part > 0 ? "processing" : "pending",
      worker: completed || part > 0 ? "pretend-1" : null,
      durationMs: completed ? job.workMs / SAMPLE.chunks : null,
    };
  });
  return { ...view(job), chunkList };
};

const tell = (job: StoredJob, status: JobChangeEvent["status"] = job.status) => {
  const events: JobChangeEvent[] = [{ id: job.id, status, progress: job.progress, completedChunks: completedChunks(job), totalChunks: SAMPLE.chunks }];
  for (const [res, owner] of streams) if (owner === job.owner) res.write(`event: job-changed\ndata: ${JSON.stringify(events)}\n\n`);
};

// The pretend engine: moves every running video a little further
setInterval(() => {
  const now = Date.now();
  for (const job of jobs.values()) {
    if (finished(job.status)) continue;
    job.startedAt ??= now;
    const part = (now - job.startedAt) / job.workMs;
    if (job.fails && part >= 0.5) {
      job.status = "failed";
      job.error = "The pretend engine was started with \"fail\".";
      job.finishedAt = now;
    } else if (part >= 1) {
      job.status = "completed";
      job.progress = 100;
      job.finishedAt = now;
    } else {
      job.progress = Math.floor(part * 100);
      job.status = part > 0.9 ? "merging" : part > 0.05 ? "processing" : "queued";
    }
    tell(job);
  }
}, TICK_MS);

// ---- Who is asking, and what they may do ----

/** The login token is just the email, so it still works after a restart. */
const TOKEN = "pretend.";
const userFor = (email: string, name: string | null = null) => {
  const known = users.get(email);
  if (known) return known;
  const user = { id: nextId(), email, name };
  users.set(email, user);
  return user;
};

const identify = (req: IncomingMessage, query: URLSearchParams) => {
  // <video> and links can't send headers, so they put it in the address
  const token = req.headers.authorization?.replace(/^Bearer /, "") ?? query.get("token") ?? "";
  const guest = `g:${String(req.headers["x-guest-id"] ?? query.get("guest") ?? "nobody")}`;
  const user = token.startsWith(TOKEN) ? userFor(Buffer.from(token.slice(TOKEN.length), "base64url").toString()) : null;
  const owner = user ? `u:${user.email}` : guest;
  return { user, guest, owner };
};

const usageOf = (owner: string): Usage => {
  const plan: PlanName = situation === "pro" ? "pro" : owner.startsWith("u:") ? "free" : "guest";
  const limits = PLANS[plan];
  const mine = [...jobs.values()].filter((job) => job.owner === owner && !job.example);
  const counted = mine.filter((job) => job.status !== "failed" && job.status !== "cancelled");
  const usedSeconds = situation === "used" ? limits.dailySeconds : Math.min(limits.dailySeconds, counted.length * SAMPLE.seconds);
  return {
    plan,
    limits,
    usedSeconds,
    remainingSeconds: limits.dailySeconds - usedSeconds,
    resetsAt: usedSeconds > 0 ? new Date(Date.now() + 5 * 3_600_000).toISOString() : null,
    activeJobs: mine.filter((job) => !finished(job.status)).length,
    proUntil: plan === "pro" ? new Date(Date.now() + 20 * 86_400_000).toISOString() : null,
    plans: PLANS,
    billingEnabled: true,
    blocked: situation === "off" ? { code: "paused", message: "New videos are paused right now. Please try again later." } : null,
    signupsOn: true,
    plansOff: [],
    proPriceLabel: `₱${PRICE} / ${PRO_DAYS} days`,
    api: { on: true, dailySeconds: 600, usedSeconds: 0, remainingSeconds: 600 },
  };
};

/** What the public pages show. With "off", everything is switched off, with a message from the admin. */
const site = (): Site => {
  const on = situation !== "off";
  return {
    plans: { guest: { on, ...PLANS.guest }, free: { on, ...PLANS.free }, pro: { on, ...PLANS.pro } },
    api: { on, dailySeconds: 600 },
    signupsOn: true,
    billingOn: on,
    proPriceLabel: `₱${PRICE} / ${PRO_DAYS} days`,
    message: on ? null : "New videos are paused right now. Please try again later.",
    removesOldFiles: true,
  };
};

const qr = (label: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="#fff"/><rect x="20" y="20" width="200" height="200" fill="none" stroke="#000" stroke-width="8" stroke-dasharray="16 8"/><text x="120" y="112" font-family="sans-serif" font-size="20" text-anchor="middle">${label}</text><text x="120" y="142" font-family="sans-serif" font-size="16" text-anchor="middle">not a real QR</text></svg>`)}`;

// ---- The addresses ----

interface Call {
  req: IncomingMessage;
  res: ServerResponse;
  query: URLSearchParams;
  id: number;
  user: User | null;
  guest: string;
  owner: string;
}
/** Returns what is sent as JSON, or nothing when it answered by itself. */
type Handler = (call: Call) => unknown;

const readBody = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
  const parts: Buffer[] = [];
  for await (const part of req) parts.push(part as Buffer);
  try {
    return JSON.parse(Buffer.concat(parts).toString()) as Record<string, unknown>;
  } catch {
    return {};
  }
};

const myJob = ({ id, owner }: Call) => {
  const job = jobs.get(id);
  if (!job || job.owner !== owner) throw new Refused(404, "Job not found");
  return job;
};

/** Sends a clip, in parts when the browser asks for a part: that makes jumping around in it work. */
const sendVideo = ({ req, res }: Call, name: "before" | "after", downloadAs?: string) => {
  const file = sample(name);
  const { size } = statSync(file);
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) return void res.writeHead(416, { "content-range": `bytes */${size}` }).end();
  res.writeHead(range ? 206 : 200, {
    "content-type": "video/mp4",
    "accept-ranges": "bytes",
    "content-length": end - start + 1,
    ...(range ? { "content-range": `bytes ${start}-${end}/${size}` } : {}),
    ...(downloadAs ? { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(downloadAs)}` } : {}),
  });
  createReadStream(file, { start, end }).pipe(res);
};

const upload = async ({ req, query, owner }: Call) => {
  // Read it all, so the website shows real upload progress, but keep only the start: the file name is in there
  let head = "";
  let sizeBytes = 0;
  for await (const part of req) {
    if (head.length < 2000) head += (part as Buffer).toString("utf8");
    sizeBytes += (part as Buffer).length;
  }
  const { limits, blocked, activeJobs, remainingSeconds } = usageOf(owner);
  const factor = Number(query.get("factor") ?? 2);
  if (blocked) throw new Refused(403, blocked.message, blocked.code);
  if (activeJobs >= limits.maxActive) throw new Refused(409, "You already have a video processing. Wait for it to finish.", "too_many_running");
  if (factor > limits.maxFactor) throw new Refused(403, `Your plan goes up to ${limits.maxFactor}x.`, "plan_limit");
  if (remainingSeconds <= 0) throw new Refused(429, "You've used today's allowance.", "quota_exceeded");
  const job = addJob(owner, {
    factor,
    mode: (query.get("mode") ?? "flow") as JobMode,
    preprocess: (query.get("preprocess") ?? "").split(",").filter(Boolean) as PreprocessStep[],
    fileName: /filename="([^"]*)"/.exec(head)?.[1] || "video.mp4",
    sizeBytes,
    fails: situation === "fail",
  });
  tell(job);
  return { message: "Job created", job: view(job) };
};

const openStream = ({ req, res, owner }: Call) => {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  res.write(": hello\n\n");
  streams.set(res, owner);
  const ping = setInterval(() => res.write("event: ping\ndata: {}\n\n"), 25_000);
  req.on("close", () => {
    clearInterval(ping);
    streams.delete(res);
  });
};

/** Logging in or signing up: the guest's videos move into the account, as in the real thing. */
const startSession = (signUp: boolean): Handler => async ({ req, guest }) => {
  const body = await readBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!email || !body.password) throw new Refused(400, "Email and password are required");
  if (signUp && users.has(email)) throw new Refused(409, "An account with this email already exists");
  if (body.password === "wrong-password") throw new Refused(401, "Wrong email or password");
  const user = userFor(email, String(body.name ?? "").trim() || null);
  const moving = [...jobs.values()].filter((job) => job.owner === guest);
  for (const job of moving) job.owner = `u:${email}`;
  return { token: TOKEN + Buffer.from(email).toString("base64url"), user, moved: moving.length };
};

const pay: Handler = async ({ req, user }) => {
  if (!user) throw new Refused(401, "Create a free account first, then upgrade.");
  const { method, reference } = await readBody(req);
  const clean = String(reference ?? "").replace(/[\s-]/g, "");
  if (!/^[A-Za-z0-9]{6,40}$/.test(clean)) throw new Refused(400, "That doesn't look like a reference number. Copy it from your receipt.");
  const request: ProRequest = {
    id: nextId(),
    email: user.email,
    method: method === "maya" ? "maya" : "gcash",
    reference: clean,
    amount: PRICE * 100,
    days: PRO_DAYS,
    status: "pending",
    createdAt: new Date().toISOString(),
    decidedAt: null,
  };
  payments.set(user.email, request);
  return { request };
};

const routes: Record<string, Handler> = {
  "GET /api/health": () => ({ message: "All services are up", status: "UP", services: { bff: "UP", jobService: "UP", mediaService: "UP" }, liveScreens: streams.size }),
  "GET /api/usage": ({ owner }) => usageOf(owner),
  "GET /api/site": site,
  "POST /api/auth/login": startSession(false),
  "POST /api/auth/register": startSession(true),

  "GET /api/jobs": ({ owner }) => ({ jobs: [...jobs.values()].filter((job) => job.owner === owner).sort((a, b) => b.id - a.id).map(view) }),
  "GET /api/jobs/stream": openStream,
  "POST /api/jobs": upload,
  "GET /api/jobs/:id": (call) => ({ job: detail(myJob(call)) }),
  "GET /api/jobs/:id/source": (call) => {
    if (myJob(call).status !== "completed") throw new Refused(409, "The video is not ready yet");
    sendVideo(call, "before");
  },
  "GET /api/jobs/:id/download": (call) => {
    const job = myJob(call);
    if (job.status !== "completed") throw new Refused(409, "The video is not ready yet");
    sendVideo(call, "after", `${job.fileName.replace(/\.[^.]+$/, "")}_${job.factor}x.mp4`);
  },
  "PATCH /api/jobs/:id/cancel": (call) => {
    const job = myJob(call);
    if (finished(job.status)) throw new Refused(409, "This video is already finished");
    job.status = "cancelled";
    job.finishedAt = Date.now();
    tell(job);
    return { job: view(job) };
  },
  "DELETE /api/jobs/:id": (call) => {
    const job = myJob(call);
    jobs.delete(job.id);
    tell(job, "deleted");
    return { message: "Job deleted" };
  },

  "GET /api/keys": ({ owner }) => ({ keys: keys.filter((key) => key.owner === owner) }),
  "POST /api/keys": async ({ req, owner, user }) => {
    if (!user) throw new Refused(403, "Log in to use the API");
    const name = String((await readBody(req)).name ?? "").trim();
    if (!name || name.length > 60) throw new Refused(400, "Give the key a name of at most 60 characters");
    const key = `tw_pretend_${randomBytes(16).toString("hex")}`;
    keys.push({ id: nextId(), owner, name, prefix: key.slice(0, 14), createdAt: new Date().toISOString(), lastUsedAt: null });
    return { key };
  },
  "DELETE /api/keys/:id": ({ id, owner }) => {
    keys = keys.filter((key) => key.id !== id || key.owner !== owner);
    return { ok: true };
  },

  "GET /api/billing/payment": ({ user }) => {
    if (!user) throw new Refused(401, "Create a free account first, then upgrade.");
    return {
      priceLabel: `₱${PRICE} / ${PRO_DAYS} days`,
      methods: [
        { id: "gcash", label: "GCash", qr: qr("GCash") },
        { id: "maya", label: "Maya", qr: qr("Maya") },
      ],
      message: null,
      latest: payments.get(user.email) ?? null,
    };
  },
  "POST /api/billing/requests": pay,
};

const sendJson = (res: ServerResponse, status: number, body: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

const server = createServer((req, res) => {
  void (async () => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const id = Number(/^\/api\/\w+\/(\d+)/.exec(url.pathname)?.[1] ?? 0);
    const route = `${req.method} ${url.pathname.replace(/\/\d+(?=\/|$)/, "/:id")}`;
    const handler = routes[route];
    if (!handler) {
      console.log(`not pretended: ${route}`);
      const admin = url.pathname.startsWith("/api/admin");
      return sendJson(res, 404, { message: admin ? "The pretend backend has no /admin" : `The pretend backend has no ${route}` });
    }
    const who = identify(req, url.searchParams);
    if (!who.user && who.guest !== "g:nobody") addExamples(who.guest);
    try {
      const body = await handler({ req, res, query: url.searchParams, id, ...who });
      if (!res.headersSent) sendJson(res, req.method === "POST" ? 201 : 200, body ?? {});
    } catch (err) {
      if (res.headersSent) return res.destroy();
      if (err instanceof Refused) return sendJson(res, err.status, { message: err.message, code: err.code });
      console.error(err);
      sendJson(res, 500, { message: "The pretend backend has a bug, see its window" });
    }
  })();
});

server.on("error", (err: NodeJS.ErrnoException) => {
  console.error(err.code === "EADDRINUSE" ? `Port ${PORT} is in use. Is the real backend, or another pretend one, still running?` : err);
  process.exit(1);
});
// Only reachable from this PC
server.listen(PORT, "localhost", () => {
  console.log(`Pretend backend (${situation}) on http://localhost:${PORT}. Ctrl+C stops it.`);
  console.log("Now run `npm run dev` in ui/ and open http://localhost:5173/interpolate");
});
