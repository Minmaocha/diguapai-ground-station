const http = require("http");

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8080";
const mode = process.argv[2] === "landing" ? "landing" : "drop";

const TRACK = {
  straight: 150,
  arc: Math.PI * 75,
  total: 300 + Math.PI * 150
};

const loopSeconds = mode === "landing" ? 44 : 42;
const startAt = Date.now();
let lastDroneStatus = "";
let lastCarStatus = "";

function postJson(path, payload) {
  const url = new URL(path, baseUrl);
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body)
        }
      },
      (res) => {
        res.resume();
        res.on("end", resolve);
      }
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function sampleTrack(progress) {
  const distance = (progress % 1) * TRACK.total;

  if (distance <= TRACK.straight) {
    return {
      x: 150,
      y: 200 + distance,
      headingDeg: 90
    };
  }

  if (distance <= TRACK.straight + TRACK.arc) {
    const t = (distance - TRACK.straight) / TRACK.arc;
    const angle = Math.PI - Math.PI * t;
    return {
      x: 225 + 75 * Math.cos(angle),
      y: 350 + 75 * Math.sin(angle),
      headingDeg: 90 - 180 * t
    };
  }

  if (distance <= TRACK.straight * 2 + TRACK.arc) {
    const offset = distance - TRACK.straight - TRACK.arc;
    return {
      x: 300,
      y: 350 - offset,
      headingDeg: -90
    };
  }

  const t = (distance - TRACK.straight * 2 - TRACK.arc) / TRACK.arc;
  const angle = -Math.PI * t;
  return {
    x: 225 + 75 * Math.cos(angle),
    y: 200 + 75 * Math.sin(angle),
    headingDeg: -90 - 180 * t
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function droneProfile(elapsedSec, carState) {
  const home = { x: 75, y: 75 };
  if (elapsedSec < 3) {
    return {
      position: { x: home.x, y: home.y, z: 50 + elapsedSec * 35 },
      status: "垂直起飞",
      mode,
      flightPhase: "takeoff",
      payloadState: "loaded",
      speedCmps: 80
    };
  }

  if (elapsedSec < 10) {
    const mix = (elapsedSec - 3) / 7;
    return {
      position: {
        x: home.x + (carState.x - home.x) * mix,
        y: home.y + (carState.y - home.y) * mix,
        z: 150
      },
      status: "巡航追踪",
      mode,
      flightPhase: "cruise",
      payloadState: "loaded",
      speedCmps: 135
    };
  }

  if (mode === "drop" && elapsedSec < 20) {
    const dropping = elapsedSec > 15.5 && elapsedSec < 17.5;
    return {
      position: { x: carState.x, y: carState.y, z: 155 },
      status: dropping ? "抛投中" : "伴飞中",
      mode,
      flightPhase: "escort",
      payloadState: dropping ? "releasing" : elapsedSec > 18 ? "released" : "loaded",
      speedCmps: carState.speedCmps + 18
    };
  }

  if (mode === "landing" && elapsedSec < 18) {
    if (elapsedSec < 14) {
      return {
        position: { x: carState.x, y: carState.y, z: 145 },
        status: "伴飞中",
        mode,
        flightPhase: "escort",
        payloadState: "n/a",
        speedCmps: carState.speedCmps + 14
      };
    }

    return {
      position: { x: carState.x, y: carState.y, z: 150 - (elapsedSec - 14) * 32 },
      status: "动态降落",
      mode,
      flightPhase: "landing",
      payloadState: "n/a",
      speedCmps: carState.speedCmps
    };
  }

  if (mode === "landing" && elapsedSec < 23) {
    return {
      position: { x: carState.x, y: carState.y, z: 8 },
      status: "停留平台",
      mode,
      flightPhase: "landed",
      payloadState: "n/a",
      speedCmps: carState.speedCmps
    };
  }

  if (mode === "landing" && elapsedSec < 27) {
    return {
      position: { x: carState.x, y: carState.y, z: 30 + (elapsedSec - 23) * 30 },
      status: "平台起飞",
      mode,
      flightPhase: "takeoff",
      payloadState: "n/a",
      speedCmps: 100
    };
  }

  if (elapsedSec < 30) {
    const mix = clamp((elapsedSec - (mode === "landing" ? 27 : 20)) / (mode === "landing" ? 3 : 10), 0, 1);
    return {
      position: {
        x: carState.x + (home.x - carState.x) * mix,
        y: carState.y + (home.y - carState.y) * mix,
        z: 150
      },
      status: "返航中",
      mode,
      flightPhase: "return",
      payloadState: mode === "drop" ? "released" : "n/a",
      speedCmps: 140
    };
  }

  if (elapsedSec < 34) {
    return {
      position: { x: home.x, y: home.y, z: 150 - (elapsedSec - 30) * 35 },
      status: "降落中",
      mode,
      flightPhase: "landing",
      payloadState: mode === "drop" ? "released" : "n/a",
      speedCmps: 65
    };
  }

  return {
    position: { x: home.x, y: home.y, z: 0 },
    status: "任务完成",
    mode,
    flightPhase: "ground",
    payloadState: mode === "drop" ? "released" : "n/a",
    speedCmps: 0
  };
}

function carProfile(elapsedSec) {
  const progress = clamp(elapsedSec / loopSeconds, 0, 1);
  const point = sampleTrack(progress);
  const taskDone = progress >= 1;
  return {
    ...point,
    progress,
    lap: taskDone ? 1 : 0,
    status: taskDone ? "已回到 A 点" : "循线行进",
    speedCmps: taskDone ? 0 : 120,
    loadState:
      mode === "drop"
        ? elapsedSec > 17.5
          ? "payload_received"
          : "empty"
        : elapsedSec > 18 && elapsedSec < 23
          ? "drone_onboard"
          : "empty"
  };
}

async function pushTelemetry() {
  const elapsedSec = (Date.now() - startAt) / 1000;
  const car = carProfile(elapsedSec);
  const drone = droneProfile(elapsedSec, car);
  const missionActive = elapsedSec < loopSeconds + 5;

  await postJson("/api/devices/car/telemetry", {
    mission: {
      mode,
      label: mode === "drop" ? "抛投任务" : "动态起降",
      phase: missionActive ? car.status : "待机",
      active: missionActive,
      startedAt: startAt
    },
    status: car.status,
    position: { x: car.x, y: car.y, z: 0 },
    headingDeg: car.headingDeg,
    speedCmps: car.speedCmps,
    batteryPct: 92 - elapsedSec * 0.2,
    loadState: car.loadState,
    lap: car.lap,
    progress: car.progress,
    rssi: -40 - (elapsedSec % 8),
    latencyMs: 24 + (elapsedSec % 5) * 3
  });

  await postJson("/api/devices/drone/telemetry", {
    mission: {
      mode,
      label: mode === "drop" ? "抛投任务" : "动态起降",
      phase: drone.status,
      active: missionActive,
      startedAt: startAt
    },
    status: drone.status,
    flightPhase: drone.flightPhase,
    mode: drone.mode,
    position: drone.position,
    headingDeg: car.headingDeg,
    speedCmps: drone.speedCmps,
    batteryPct: 88 - elapsedSec * 0.35,
    payloadState: drone.payloadState,
    rssi: -35 - (elapsedSec % 6),
    latencyMs: 18 + (elapsedSec % 4) * 4
  });

  if (lastCarStatus !== car.status) {
    lastCarStatus = car.status;
    await postJson("/api/events", {
      source: "car",
      level: "info",
      message: `小车状态更新：${car.status}`
    });
  }

  if (lastDroneStatus !== drone.status) {
    lastDroneStatus = drone.status;
    await postJson("/api/events", {
      source: "drone",
      level: "info",
      message: `无人机状态更新：${drone.status}`
    });
  }

  if (elapsedSec > loopSeconds + 6) {
    clearInterval(timer);
    await postJson("/api/events", {
      source: "ground",
      level: "info",
      message: "模拟遥测已结束。"
    });
  }
}

postJson("/api/events", {
  source: "ground",
  level: "info",
  message: `开始模拟 ${mode === "drop" ? "抛投任务" : "动态起降"}。`
}).catch(() => {});

const timer = setInterval(() => {
  pushTelemetry().catch((error) => {
    console.error(error.message);
    clearInterval(timer);
  });
}, 250);

pushTelemetry().catch((error) => {
  console.error(error.message);
  clearInterval(timer);
});
