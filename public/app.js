const SVG_NS = "http://www.w3.org/2000/svg";
const fieldMap = document.getElementById("fieldMap");

const endpoint = {
  state: "/api/state",
  stream: "/api/stream",
  mission: "/api/mission",
  events: "/api/events",
  telemetry(deviceId) {
    return `/api/devices/${deviceId}/telemetry`;
  }
};

const ui = {
  missionLabel: document.getElementById("missionLabel"),
  missionPhase: document.getElementById("missionPhase"),
  missionTimer: document.getElementById("missionTimer"),
  missionRemaining: document.getElementById("missionRemaining"),
  systemOnline: document.getElementById("systemOnline"),
  serverTime: document.getElementById("serverTime"),
  droneOnline: document.getElementById("droneOnline"),
  carOnline: document.getElementById("carOnline"),
  droneStatus: document.getElementById("droneStatus"),
  dronePosition: document.getElementById("dronePosition"),
  droneHeading: document.getElementById("droneHeading"),
  droneSpeed: document.getElementById("droneSpeed"),
  droneLink: document.getElementById("droneLink"),
  carStatus: document.getElementById("carStatus"),
  carPosition: document.getElementById("carPosition"),
  carSpeed: document.getElementById("carSpeed"),
  carProgress: document.getElementById("carProgress"),
  carLink: document.getElementById("carLink"),
  eventLog: document.getElementById("eventLog"),
  startSimulationButton: document.getElementById("startSimulationButton"),
  stopSimulationButton: document.getElementById("stopSimulationButton"),
  simulationStateText: document.getElementById("simulationStateText")
};

const scene = {
  carTrail: null,
  droneTrail: null,
  carMarker: null,
  droneMarker: null
};

const sim = {
  intervalId: null,
  startedAt: null,
  loopSeconds: 42,
  lastDroneStatus: "",
  lastCarStatus: ""
};

const view = {
  paddingX: 72,
  paddingY: 78,
  fieldWidth: 400,
  fieldHeight: 500
};

function mapX(x) {
  return view.paddingX + x;
}

function mapY(y) {
  return view.paddingY + (view.fieldHeight - y);
}

function createSvg(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function formatDuration(ms) {
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

function formatPosition(position) {
  return `${Math.round(position.x)}, ${Math.round(position.y)}, ${Math.round(position.z || 0)} cm`;
}

function formatLink(device) {
  const parts = [];
  if (device.rssi != null) {
    parts.push(`RSSI ${Math.round(device.rssi)} dBm`);
  }
  if (device.latencyMs != null) {
    parts.push(`延迟 ${Math.round(device.latencyMs)} ms`);
  }
  return parts.length ? parts.join(" / ") : "--";
}

function setOnlineBadge(element, online) {
  element.textContent = online ? "在线" : "离线";
  element.className = `status-pill ${online ? "online" : "offline"}`;
}

function setSimulationState(text, running) {
  ui.simulationStateText.textContent = text;
  ui.startSimulationButton.disabled = running;
  ui.stopSimulationButton.disabled = !running;
}

function buildFieldScene() {
  fieldMap.innerHTML = "";

  const fieldGroup = createSvg("g");
  fieldMap.appendChild(fieldGroup);

  fieldGroup.appendChild(
    createSvg("rect", {
      x: mapX(0),
      y: mapY(500),
      width: 400,
      height: 500,
      rx: 8,
      fill: "#fcfcfd",
      stroke: "#1f2937",
      "stroke-width": 3
    })
  );

  for (let x = 50; x < 400; x += 50) {
    fieldGroup.appendChild(
      createSvg("line", {
        x1: mapX(x),
        y1: mapY(0),
        x2: mapX(x),
        y2: mapY(500),
        stroke: "rgba(31, 41, 55, 0.08)",
        "stroke-width": 1
      })
    );
  }

  for (let y = 50; y < 500; y += 50) {
    fieldGroup.appendChild(
      createSvg("line", {
        x1: mapX(0),
        y1: mapY(y),
        x2: mapX(400),
        y2: mapY(y),
        stroke: "rgba(31, 41, 55, 0.08)",
        "stroke-width": 1
      })
    );
  }

  fieldGroup.appendChild(
    createSvg("path", {
      d: [
        `M ${mapX(150)} ${mapY(200)}`,
        `L ${mapX(150)} ${mapY(350)}`,
        `A 75 75 0 0 1 ${mapX(300)} ${mapY(350)}`,
        `L ${mapX(300)} ${mapY(200)}`,
        `A 75 75 0 0 1 ${mapX(150)} ${mapY(200)}`
      ].join(" "),
      fill: "none",
      stroke: "#111827",
      "stroke-width": 8,
      "stroke-linecap": "round"
    })
  );

  fieldGroup.appendChild(
    createSvg("line", {
      x1: mapX(130),
      y1: mapY(200),
      x2: mapX(170),
      y2: mapY(200),
      stroke: "#111827",
      "stroke-width": 6,
      "stroke-linecap": "round"
    })
  );

  fieldGroup.append(
    createSvg("circle", {
      cx: mapX(75),
      cy: mapY(75),
      r: 25,
      fill: "none",
      stroke: "#111827",
      "stroke-width": 4
    }),
    createSvg("circle", {
      cx: mapX(75),
      cy: mapY(75),
      r: 15,
      fill: "none",
      stroke: "#111827",
      "stroke-width": 4
    })
  );

  [
    { x: 75, y: 75, label: "H" },
    { x: 150, y: 200, label: "A" },
    { x: 150, y: 350, label: "B" },
    { x: 300, y: 350, label: "C" },
    { x: 300, y: 200, label: "D" }
  ].forEach((point) => {
    fieldGroup.appendChild(
      createSvg("circle", {
        cx: mapX(point.x),
        cy: mapY(point.y),
        r: point.label === "H" ? 4 : 5.5,
        fill: "#111827"
      })
    );

    const text = createSvg("text", {
      x: mapX(point.x) + 10,
      y: mapY(point.y) + 8,
      fill: "#111827",
      "font-size": "26",
      "font-weight": "700"
    });
    text.textContent = point.label;
    fieldGroup.appendChild(text);
  });

  const note = createSvg("text", {
    x: mapX(0),
    y: mapY(0) + 58,
    fill: "rgba(17, 24, 39, 0.55)",
    "font-size": "16",
    "letter-spacing": "0.08em"
  });
  note.textContent = "单位：厘米 / 原点：左下角";
  fieldGroup.appendChild(note);

  scene.carTrail = createSvg("polyline", {
    fill: "none",
    stroke: "rgba(8, 145, 178, 0.58)",
    "stroke-width": 5,
    "stroke-linecap": "round",
    "stroke-linejoin": "round"
  });

  scene.droneTrail = createSvg("polyline", {
    fill: "none",
    stroke: "rgba(249, 115, 22, 0.54)",
    "stroke-width": 5,
    "stroke-dasharray": "10 8",
    "stroke-linecap": "round",
    "stroke-linejoin": "round"
  });

  fieldGroup.append(scene.carTrail, scene.droneTrail);

  scene.carMarker = buildCarMarker();
  scene.droneMarker = buildDroneMarker();
  fieldGroup.append(scene.carMarker, scene.droneMarker);
}

function buildCarMarker() {
  const group = createSvg("g");
  const body = createSvg("rect", {
    x: -22,
    y: -18,
    width: 44,
    height: 36,
    rx: 12,
    fill: "#ffffff",
    stroke: "#0891b2",
    "stroke-width": 3.5
  });

  const deck = createSvg("g");
  deck.append(
    createSvg("circle", {
      cx: 0,
      cy: 0,
      r: 12,
      fill: "none",
      stroke: "#334155",
      "stroke-width": 2.5
    }),
    createSvg("circle", {
      cx: 0,
      cy: 0,
      r: 6,
      fill: "none",
      stroke: "#334155",
      "stroke-width": 2.5
    }),
    createSvg("line", {
      x1: -12,
      y1: 0,
      x2: 12,
      y2: 0,
      stroke: "#334155",
      "stroke-width": 2.5
    }),
    createSvg("line", {
      x1: 0,
      y1: -12,
      x2: 0,
      y2: 12,
      stroke: "#334155",
      "stroke-width": 2.5
    })
  );

  group.append(body, deck);
  return group;
}

function buildDroneMarker() {
  const group = createSvg("g");

  [
    [-12, -12],
    [12, -12],
    [-12, 12],
    [12, 12]
  ].forEach(([x, y]) => {
    group.appendChild(
      createSvg("circle", {
        cx: x,
        cy: y,
        r: 7,
        fill: "#ffffff",
        stroke: "#f97316",
        "stroke-width": 2.5
      })
    );
  });

  group.append(
    createSvg("circle", {
      cx: 0,
      cy: 0,
      r: 8,
      fill: "#f97316",
      stroke: "#9a3412",
      "stroke-width": 2
    }),
    createSvg("line", {
      x1: -12,
      y1: -12,
      x2: 12,
      y2: 12,
      stroke: "#9a3412",
      "stroke-width": 2
    }),
    createSvg("line", {
      x1: -12,
      y1: 12,
      x2: 12,
      y2: -12,
      stroke: "#9a3412",
      "stroke-width": 2
    })
  );

  return group;
}

function updateMarker(marker, device, rotationOffset = 0) {
  const x = mapX(device.position.x);
  const y = mapY(device.position.y);
  const rotation = (device.headingDeg || 0) + rotationOffset;
  marker.setAttribute("transform", `translate(${x}, ${y}) rotate(${rotation})`);
}

function updateTrail(polyline, history) {
  const points = history.map((point) => `${mapX(point.x)},${mapY(point.y)}`).join(" ");
  polyline.setAttribute("points", points);
}

function renderEventLog(events) {
  ui.eventLog.innerHTML = "";
  events.slice(0, 12).forEach((event) => {
    const item = document.createElement("article");
    item.className = `event-item ${event.level || "info"}`;
    const time = new Date(event.timestamp).toLocaleTimeString("zh-CN", { hour12: false });
    item.innerHTML = `
      <div class="event-topline">
        <span>${event.source}</span>
        <span>${time}</span>
      </div>
      <div class="event-message">${event.message}</div>
    `;
    ui.eventLog.appendChild(item);
  });
}

function renderState(snapshot) {
  ui.missionLabel.textContent = snapshot.mission.label;
  ui.missionPhase.textContent = snapshot.mission.phase;
  ui.missionTimer.textContent = formatDuration(snapshot.mission.elapsedMs);
  ui.missionRemaining.textContent = `剩余 ${(snapshot.mission.remainingMs / 1000).toFixed(1)}s`;
  ui.serverTime.textContent = new Date(snapshot.serverTime).toLocaleTimeString("zh-CN", { hour12: false });

  const onlineCount = [snapshot.devices.drone, snapshot.devices.car].filter((device) => device.connected).length;
  ui.systemOnline.textContent = `${onlineCount} / 2`;

  setOnlineBadge(ui.droneOnline, snapshot.devices.drone.connected);
  setOnlineBadge(ui.carOnline, snapshot.devices.car.connected);

  ui.droneStatus.textContent = snapshot.devices.drone.status;
  ui.dronePosition.textContent = formatPosition(snapshot.devices.drone.position);
  ui.droneHeading.textContent = `${Math.round(snapshot.devices.drone.headingDeg || 0)}°`;
  ui.droneSpeed.textContent = `${Math.round(snapshot.devices.drone.speedCmps || 0)} cm/s`;
  ui.droneLink.textContent = formatLink(snapshot.devices.drone);

  ui.carStatus.textContent = snapshot.devices.car.status;
  ui.carPosition.textContent = formatPosition(snapshot.devices.car.position);
  ui.carSpeed.textContent = `${Math.round(snapshot.devices.car.speedCmps || 0)} cm/s`;
  ui.carProgress.textContent = `${Math.round((snapshot.devices.car.progress || 0) * 100)}%`;
  ui.carLink.textContent = formatLink(snapshot.devices.car);

  updateTrail(scene.carTrail, snapshot.history.car || []);
  updateTrail(scene.droneTrail, snapshot.history.drone || []);
  updateMarker(scene.carMarker, snapshot.devices.car, 90);
  updateMarker(scene.droneMarker, snapshot.devices.drone);
  renderEventLog(snapshot.eventLog || []);
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw new Error(`请求失败：${response.status}`);
  }
  return response.json().catch(() => ({}));
}

function simClamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function sampleTrack(progress) {
  const straight = 150;
  const arc = Math.PI * 75;
  const total = 300 + Math.PI * 150;
  const distance = (progress % 1) * total;

  if (distance <= straight) {
    return { x: 150, y: 200 + distance, headingDeg: 90 };
  }

  if (distance <= straight + arc) {
    const t = (distance - straight) / arc;
    const angle = Math.PI - Math.PI * t;
    return {
      x: 225 + 75 * Math.cos(angle),
      y: 350 + 75 * Math.sin(angle),
      headingDeg: 90 - 180 * t
    };
  }

  if (distance <= straight * 2 + arc) {
    const offset = distance - straight - arc;
    return { x: 300, y: 350 - offset, headingDeg: -90 };
  }

  const t = (distance - straight * 2 - arc) / arc;
  const angle = -Math.PI * t;
  return {
    x: 225 + 75 * Math.cos(angle),
    y: 200 + 75 * Math.sin(angle),
    headingDeg: -90 - 180 * t
  };
}

function buildCarFrame(elapsedSec) {
  const progress = simClamp(elapsedSec / sim.loopSeconds, 0, 1);
  const point = sampleTrack(progress);
  const taskDone = progress >= 1;
  return {
    ...point,
    progress,
    status: taskDone ? "已回到 A 点" : "循线行进",
    speedCmps: taskDone ? 0 : 120
  };
}

function buildDroneFrame(elapsedSec, carState) {
  const home = { x: 75, y: 75 };

  if (elapsedSec < 3) {
    return {
      position: { x: home.x, y: home.y, z: 50 + elapsedSec * 35 },
      status: "垂直起飞",
      speedCmps: 80,
      payloadState: "loaded"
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
      speedCmps: 135,
      payloadState: "loaded"
    };
  }

  if (elapsedSec < 20) {
    const dropping = elapsedSec > 15.5 && elapsedSec < 17.5;
    return {
      position: { x: carState.x, y: carState.y, z: 155 },
      status: dropping ? "抛投中" : "伴飞中",
      speedCmps: carState.speedCmps + 18,
      payloadState: dropping ? "releasing" : elapsedSec > 18 ? "released" : "loaded"
    };
  }

  if (elapsedSec < 30) {
    const mix = simClamp((elapsedSec - 20) / 10, 0, 1);
    return {
      position: {
        x: carState.x + (home.x - carState.x) * mix,
        y: carState.y + (home.y - carState.y) * mix,
        z: 150
      },
      status: "返航中",
      speedCmps: 140,
      payloadState: "released"
    };
  }

  if (elapsedSec < 34) {
    return {
      position: { x: home.x, y: home.y, z: 150 - (elapsedSec - 30) * 35 },
      status: "降落中",
      speedCmps: 65,
      payloadState: "released"
    };
  }

  return {
    position: { x: home.x, y: home.y, z: 0 },
    status: "任务完成",
    speedCmps: 0,
    payloadState: "released"
  };
}

async function pushSimulationFrame() {
  const elapsedSec = (Date.now() - sim.startedAt) / 1000;
  const car = buildCarFrame(elapsedSec);
  const drone = buildDroneFrame(elapsedSec, car);
  const missionActive = elapsedSec < sim.loopSeconds + 6;

  await postJson(endpoint.telemetry("car"), {
    mission: {
      mode: "drop",
      label: "抛投任务",
      phase: missionActive ? car.status : "待机",
      active: missionActive,
      startedAt: sim.startedAt
    },
    status: car.status,
    position: { x: car.x, y: car.y, z: 0 },
    headingDeg: car.headingDeg,
    speedCmps: car.speedCmps,
    batteryPct: 92 - elapsedSec * 0.2,
    loadState: elapsedSec > 17.5 ? "payload_received" : "empty",
    progress: car.progress,
    rssi: -46 + Math.sin(elapsedSec) * 3,
    latencyMs: 24 + Math.cos(elapsedSec) * 4
  });

  await postJson(endpoint.telemetry("drone"), {
    mission: {
      mode: "drop",
      label: "抛投任务",
      phase: missionActive ? drone.status : "待机",
      active: missionActive,
      startedAt: sim.startedAt
    },
    status: drone.status,
    flightPhase: drone.status,
    mode: "drop",
    position: drone.position,
    headingDeg: car.headingDeg,
    speedCmps: drone.speedCmps,
    batteryPct: 88 - elapsedSec * 0.35,
    payloadState: drone.payloadState,
    rssi: -40 + Math.cos(elapsedSec * 0.8) * 2,
    latencyMs: 18 + Math.sin(elapsedSec * 0.6) * 3
  });

  if (sim.lastCarStatus !== car.status) {
    sim.lastCarStatus = car.status;
    await postJson(endpoint.events, {
      source: "car",
      level: "info",
      message: `小车状态更新：${car.status}`
    });
  }

  if (sim.lastDroneStatus !== drone.status) {
    sim.lastDroneStatus = drone.status;
    await postJson(endpoint.events, {
      source: "drone",
      level: "info",
      message: `无人机状态更新：${drone.status}`
    });
  }

  if (elapsedSec > sim.loopSeconds + 6) {
    await stopSimulation("模拟结束");
  }
}

async function startSimulation() {
  if (sim.intervalId) {
    return;
  }

  sim.startedAt = Date.now();
  sim.lastDroneStatus = "";
  sim.lastCarStatus = "";
  setSimulationState("模拟运行中", true);

  await postJson(endpoint.events, {
    source: "ground",
    level: "info",
    message: "开始手动模拟实时传输：抛投任务。"
  });

  await postJson(endpoint.mission, {
    mode: "drop",
    label: "抛投任务",
    phase: "准备启动",
    active: true,
    startedAt: sim.startedAt
  });

  await pushSimulationFrame();
  sim.intervalId = window.setInterval(() => {
    pushSimulationFrame().catch(async (error) => {
      console.error(error);
      await stopSimulation("模拟异常停止");
    });
  }, 250);
}

async function stopSimulation(reason = "手动停止") {
  if (sim.intervalId) {
    clearInterval(sim.intervalId);
    sim.intervalId = null;
  }

  await postJson(endpoint.mission, {
    mode: "drop",
    label: "抛投任务",
    phase: reason,
    active: false
  }).catch(() => {});

  await postJson(endpoint.events, {
    source: "ground",
    level: "info",
    message: `${reason}。`
  }).catch(() => {});

  setSimulationState(reason, false);
}

function bindSimulationControls() {
  ui.startSimulationButton.addEventListener("click", () => {
    startSimulation().catch((error) => {
      console.error(error);
      setSimulationState("启动失败", false);
    });
  });

  ui.stopSimulationButton.addEventListener("click", () => {
    stopSimulation("手动停止模拟").catch((error) => {
      console.error(error);
      setSimulationState("停止失败", false);
    });
  });
}

async function fetchState() {
  const response = await fetch(endpoint.state);
  if (!response.ok) {
    throw new Error(`获取状态失败：${response.status}`);
  }
  return response.json();
}

function connectStream() {
  const source = new EventSource(endpoint.stream);
  source.addEventListener("state", (event) => renderState(JSON.parse(event.data)));
  source.addEventListener("tick", (event) => renderState(JSON.parse(event.data)));
  source.onerror = () => {
    source.close();
    window.setTimeout(connectStream, 1500);
  };
}

function showError(error) {
  console.error(error);
  ui.missionPhase.textContent = "连接异常";
  ui.eventLog.innerHTML = `
    <article class="event-item error">
      <div class="event-topline">
        <span>ground</span>
        <span>--:--:--</span>
      </div>
      <div class="event-message">${error.message}</div>
    </article>
  `;
  setSimulationState("连接异常", false);
}

async function main() {
  buildFieldScene();
  bindSimulationControls();
  setSimulationState("未启动", false);
  const snapshot = await fetchState();
  renderState(snapshot);
  connectStream();
}

main().catch(showError);
