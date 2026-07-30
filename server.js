const fs = require("fs");
const http = require("http");
const path = require("path");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number.parseInt(process.env.PORT || "8080", 10);
const PUBLIC_DIR = path.join(__dirname, "public");
const DEVICE_TIMEOUT_MS = 3_000;
const EVENT_LIMIT = 120;
const HISTORY_LIMIT = 180;
const COMMAND_LIMIT = 120;

const FIELD = {
  widthCm: 400,
  heightCm: 500,
  points: {
    H: { x: 75, y: 75 },
    A: { x: 150, y: 200 },
    B: { x: 150, y: 350 },
    C: { x: 300, y: 350 },
    D: { x: 300, y: 200 }
  },
  track: {
    leftX: 150,
    rightX: 300,
    lowerY: 200,
    upperY: 350,
    radius: 75
  },
  homeRingDiameterCm: 50,
  landingRingOuterDiameterCm: 50,
  landingRingInnerDiameterCm: 30
};

const state = createInitialState();
const sseClients = new Set();
let tickInterval = null;
let heartbeatInterval = null;

function createInitialState() {
  return {
    startedAt: Date.now(),
    field: FIELD,
    mission: {
      mode: "drop",
      label: "抛投任务",
      phase: "待机",
      active: false,
      startedAt: null,
      updatedAt: Date.now(),
      deadlineMs: 90_000
    },
    devices: {
      drone: {
        id: "drone",
        label: "无人机",
        status: "待机",
        position: { x: FIELD.points.H.x, y: FIELD.points.H.y, z: 0 },
        headingDeg: 0,
        speedCmps: 0,
        batteryPct: null,
        payloadState: "unknown",
        rssi: null,
        latencyMs: null,
        mode: "idle",
        flightPhase: "ground",
        lastSeen: null
      },
      car: {
        id: "car",
        label: "循线小车",
        status: "待机",
        position: { x: FIELD.points.A.x, y: FIELD.points.A.y, z: 0 },
        headingDeg: 0,
        speedCmps: 0,
        batteryPct: null,
        loadState: "empty",
        lap: 0,
        progress: 0,
        rssi: null,
        latencyMs: null,
        lastSeen: null
      }
    },
    history: {
      drone: [],
      car: []
    },
    commands: {
      nextId: 1,
      queues: {
        drone: [],
        car: []
      },
      acknowledged: {
        drone: 0,
        car: 0
      }
    },
    eventLog: []
  };
}

appendEvent("ground", "info", "地面站服务已启动，等待设备接入。");

function appendEvent(source, level, message, extra = {}) {
  state.eventLog.unshift({
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    source,
    level,
    message,
    timestamp: Date.now(),
    ...extra
  });
  state.eventLog = state.eventLog.slice(0, EVENT_LIMIT);
}

function pushHistory(deviceId, position) {
  state.history[deviceId].push({
    x: clampNumber(position.x, 0, FIELD.widthCm),
    y: clampNumber(position.y, 0, FIELD.heightCm),
    z: clampNumber(position.z || 0, 0, 300),
    timestamp: Date.now()
  });
  state.history[deviceId] = state.history[deviceId].slice(-HISTORY_LIMIT);
}

function clampNumber(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return min;
  }
  return Math.min(max, Math.max(min, number));
}

function asNullableNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function deriveMissionLabel(mode) {
  return (
    {
      drop: "抛投任务",
      landing: "动态起降",
      calibration: "联调标定"
    }[mode] || "自定义任务"
  );
}

function applyMissionPatch(patch = {}) {
  if (typeof patch.mode === "string" && patch.mode.trim()) {
    state.mission.mode = patch.mode.trim();
    state.mission.label = deriveMissionLabel(state.mission.mode);
  }
  if (typeof patch.label === "string" && patch.label.trim()) {
    state.mission.label = patch.label.trim();
  }
  if (typeof patch.phase === "string" && patch.phase.trim()) {
    state.mission.phase = patch.phase.trim();
  }
  if (typeof patch.active === "boolean") {
    state.mission.active = patch.active;
    if (patch.active && !state.mission.startedAt) {
      state.mission.startedAt = Date.now();
    }
    if (!patch.active) {
      state.mission.startedAt = null;
    }
  }
  if (Number.isFinite(Number(patch.startedAt))) {
    state.mission.startedAt = Number(patch.startedAt);
  }
  if (Number.isFinite(Number(patch.deadlineMs))) {
    state.mission.deadlineMs = Number(patch.deadlineMs);
  }
  state.mission.updatedAt = Date.now();
}

function updateDeviceTelemetry(deviceId, payload = {}) {
  const device = state.devices[deviceId];
  if (!device) {
    return false;
  }

  if (payload.mission) {
    applyMissionPatch(payload.mission);
  }

  if (typeof payload.status === "string" && payload.status.trim()) {
    if (device.status !== payload.status.trim()) {
      appendEvent(deviceId, "info", `${device.label}状态切换为“${payload.status.trim()}”。`);
    }
    device.status = payload.status.trim();
  }

  if (deviceId === "drone") {
    if (typeof payload.flightPhase === "string" && payload.flightPhase.trim()) {
      device.flightPhase = payload.flightPhase.trim();
    }
    if (typeof payload.mode === "string" && payload.mode.trim()) {
      device.mode = payload.mode.trim();
    }
    if (typeof payload.payloadState === "string" && payload.payloadState.trim()) {
      device.payloadState = payload.payloadState.trim();
    }
  }

  if (deviceId === "car") {
    if (typeof payload.loadState === "string" && payload.loadState.trim()) {
      device.loadState = payload.loadState.trim();
    }
    if (Number.isFinite(Number(payload.lap))) {
      device.lap = Number(payload.lap);
    }
    if (Number.isFinite(Number(payload.progress))) {
      device.progress = clampNumber(payload.progress, 0, 1);
    }
  }

  if (payload.position && typeof payload.position === "object") {
    device.position = {
      x: clampNumber(payload.position.x, 0, FIELD.widthCm),
      y: clampNumber(payload.position.y, 0, FIELD.heightCm),
      z: clampNumber(payload.position.z || 0, 0, 300)
    };
    pushHistory(deviceId, device.position);
  }

  if (Number.isFinite(Number(payload.headingDeg))) {
    device.headingDeg = Number(payload.headingDeg);
  }
  if (Number.isFinite(Number(payload.speedCmps))) {
    device.speedCmps = Math.max(0, Number(payload.speedCmps));
  }

  device.batteryPct = asNullableNumber(payload.batteryPct);
  device.rssi = asNullableNumber(payload.rssi);
  device.latencyMs = asNullableNumber(payload.latencyMs);
  device.lastSeen = Date.now();
  return true;
}

function isDeviceOnline(device) {
  return Boolean(device.lastSeen && Date.now() - device.lastSeen < DEVICE_TIMEOUT_MS);
}

function buildSnapshot() {
  const mission = {
    ...state.mission,
    elapsedMs: state.mission.active && state.mission.startedAt ? Date.now() - state.mission.startedAt : 0,
    remainingMs:
      state.mission.active && state.mission.startedAt
        ? Math.max(0, state.mission.deadlineMs - (Date.now() - state.mission.startedAt))
        : state.mission.deadlineMs
  };

  return {
    serverTime: Date.now(),
    field: state.field,
    mission,
    devices: {
      drone: {
        ...state.devices.drone,
        connected: isDeviceOnline(state.devices.drone)
      },
      car: {
        ...state.devices.car,
        connected: isDeviceOnline(state.devices.car)
      }
    },
    history: state.history,
    commands: {
      nextId: state.commands.nextId,
      acknowledged: state.commands.acknowledged,
      queueSizes: {
        drone: state.commands.queues.drone.length,
        car: state.commands.queues.car.length
      }
    },
    eventLog: state.eventLog
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS"
  });
  res.end(body);
}

function sendText(res, statusCode, payload, contentType = "text/plain; charset=utf-8") {
  res.writeHead(statusCode, {
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store"
  });
  res.end(payload);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function broadcastSnapshot(event = "state") {
  const payload = `event: ${event}\ndata: ${JSON.stringify(buildSnapshot())}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

function serveStatic(req, res) {
  const rawPath = new URL(req.url, `http://${req.headers.host || `127.0.0.1:${PORT}`}`).pathname;
  const requestPath = rawPath === "/" ? "/index.html" : rawPath;
  const safePath = path.normalize(requestPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendText(res, 404, "Not Found");
      return;
    }

    const ext = path.extname(filePath);
    const contentType =
      {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml"
      }[ext] || "application/octet-stream";

    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store"
    });
    res.end(content);
  });
}

function queueCommand(target, action, payload) {
  const command = {
    id: state.commands.nextId++,
    target,
    action,
    payload: payload || {},
    createdAt: Date.now()
  };
  state.commands.queues[target].push(command);
  state.commands.queues[target] = state.commands.queues[target].slice(-COMMAND_LIMIT);
  appendEvent("ground", "command", `向${target === "drone" ? "无人机" : "小车"}下发指令：${action}`);
  return command;
}

function handleApi(req, res, url) {
  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      service: "ground-station",
      uptimeSec: Math.round((Date.now() - state.startedAt) / 1000),
      serverTime: Date.now()
    });
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/state") {
    sendJson(res, 200, buildSnapshot());
    return true;
  }

  if (req.method === "GET" && url.pathname === "/api/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*"
    });
    res.write(`event: state\ndata: ${JSON.stringify(buildSnapshot())}\n\n`);
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/events") {
    parseBody(req)
      .then((body) => {
        appendEvent(body.source || "external", body.level || "info", body.message || "收到外部事件", {
          details: body.details || null
        });
        if (body.mission) {
          applyMissionPatch(body.mission);
        }
        broadcastSnapshot();
        sendJson(res, 200, { ok: true });
      })
      .catch((error) => sendJson(res, 400, { ok: false, error: error.message }));
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/commands") {
    parseBody(req)
      .then((body) => {
        const target = body.target === "car" ? "car" : "drone";
        if (!body.action || typeof body.action !== "string") {
          sendJson(res, 400, { ok: false, error: "action is required" });
          return;
        }
        const command = queueCommand(target, body.action.trim(), body.payload || {});
        broadcastSnapshot();
        sendJson(res, 200, { ok: true, command });
      })
      .catch((error) => sendJson(res, 400, { ok: false, error: error.message }));
    return true;
  }

  const telemetryMatch = url.pathname.match(/^\/api\/devices\/(drone|car)\/telemetry$/);
  if (req.method === "POST" && telemetryMatch) {
    parseBody(req)
      .then((body) => {
        updateDeviceTelemetry(telemetryMatch[1], body);
        broadcastSnapshot();
        sendJson(res, 200, { ok: true, serverTime: Date.now() });
      })
      .catch((error) => sendJson(res, 400, { ok: false, error: error.message }));
    return true;
  }

  const pullCommandsMatch = url.pathname.match(/^\/api\/devices\/(drone|car)\/commands$/);
  if (req.method === "GET" && pullCommandsMatch) {
    const deviceId = pullCommandsMatch[1];
    const after = Number.parseInt(url.searchParams.get("after") || "0", 10);
    const commands = state.commands.queues[deviceId].filter((command) => command.id > after);
    sendJson(res, 200, { ok: true, commands, serverTime: Date.now() });
    return true;
  }

  const ackCommandsMatch = url.pathname.match(/^\/api\/devices\/(drone|car)\/commands\/ack$/);
  if (req.method === "POST" && ackCommandsMatch) {
    parseBody(req)
      .then((body) => {
        const deviceId = ackCommandsMatch[1];
        const lastCommandId = Number.parseInt(body.lastCommandId || "0", 10);
        state.commands.acknowledged[deviceId] = Math.max(state.commands.acknowledged[deviceId], lastCommandId);
        state.commands.queues[deviceId] = state.commands.queues[deviceId].filter((command) => command.id > lastCommandId);
        appendEvent(deviceId, "ack", `${state.devices[deviceId].label}已确认指令至 #${lastCommandId}。`);
        broadcastSnapshot();
        sendJson(res, 200, { ok: true });
      })
      .catch((error) => sendJson(res, 400, { ok: false, error: error.message }));
    return true;
  }

  if (req.method === "POST" && url.pathname === "/api/mission") {
    parseBody(req)
      .then((body) => {
        applyMissionPatch(body);
        appendEvent("ground", "info", `任务配置更新为 ${state.mission.label} / ${state.mission.phase}。`);
        broadcastSnapshot();
        sendJson(res, 200, { ok: true, mission: state.mission });
      })
      .catch((error) => sendJson(res, 400, { ok: false, error: error.message }));
    return true;
  }

  return false;
}

const server = http.createServer((req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || `127.0.0.1:${PORT}`}`);
    if (url.pathname.startsWith("/api/")) {
      const handled = handleApi(req, res, url);
      if (!handled) {
        sendJson(res, 404, { ok: false, error: "Not Found" });
      }
      return;
    }
    serveStatic(req, res);
  } catch (error) {
    sendJson(res, 500, { ok: false, error: error.message });
  }
});

function ensureTimers() {
  if (!tickInterval) {
    tickInterval = setInterval(() => {
      broadcastSnapshot("tick");
    }, 1_000);
  }
  if (!heartbeatInterval) {
    heartbeatInterval = setInterval(() => {
      for (const client of sseClients) {
        client.write(": heartbeat\n\n");
      }
    }, 15_000);
  }
}

function clearTimers() {
  if (tickInterval) {
    clearInterval(tickInterval);
    tickInterval = null;
  }
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
}

function startServer(options = {}) {
  const host = options.host || HOST;
  const port = Number.parseInt(String(options.port || PORT), 10);
  if (server.listening) {
    return server;
  }
  ensureTimers();
  server.listen(port, host, () => {
    console.log(`Ground station ready at http://${host}:${port}`);
  });
  return server;
}

function stopServer() {
  return new Promise((resolve, reject) => {
    clearTimers();
    if (!server.listening) {
      resolve();
      return;
    }
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

if (require.main === module) {
  startServer();
}

module.exports = {
  buildSnapshot,
  startServer,
  state,
  stopServer
};
