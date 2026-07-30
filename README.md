# 地瓜派网页版地面站

这是一个针对 2026 赛题“陆空协同无人机系统（D 题）”设计的轻量网页版地面站，目标是直接部署在地瓜派等 Linux 开发板上，通过 WiFi 与无人机、小车通信，并把比赛过程实时显示在浏览器里。

## 功能对应题目要求

- 图形化显示 400cm × 500cm 场地、A/B/C/D 点、起降点 H、循线轨迹。
- 实时显示无人机与小车的位置、速度、航向、电量、链路质量。
- 以文字方式显示无人机状态，例如起飞、伴飞、抛投、动态降落、返航。
- 支持设备通过 WiFi 上报遥测数据。
- 支持地面站向无人机、小车下发任务指令，设备可轮询获取并确认。

## 目录说明

- `server.js`：零依赖后端，负责状态汇聚、SSE 推送、命令队列与静态页面服务。
- `public/`：前端页面与场地可视化。
- `scripts/mock-devices.js`：模拟无人机和小车的遥测，方便本地联调。
- `docs/protocol.md`：设备接入协议。
- `deploy/`：地瓜派部署用的 `systemd` 服务模板与安装脚本。

## 本地启动

1. 确保设备安装 Node.js 20 或更高版本。
2. 在项目目录运行：

```bash
npm start
```

3. 在浏览器打开：

```text
http://<地瓜派IP>:8080
```

## 模拟联调

启动服务后，可在第二个终端运行：

```bash
npm run mock:drop
```

或：

```bash
npm run mock:landing
```

页面会自动出现无人机和小车的联动轨迹。

## 地瓜派部署建议

- 地瓜派作为热点或接入路由器均可，只要无人机、小车与浏览器处于同一局域网。
- 建议为地面站固定 IP，例如 `192.168.8.1` 或 `192.168.31.10`。
- 遥测上报频率建议 5Hz 到 10Hz；如果摄像头识别链路稳定，可提高到 20Hz。
- 浏览器端推荐使用 6 英寸以上屏幕，满足题目要求。

## 设备上报最小示例

无人机向：

```text
POST /api/devices/drone/telemetry
```

发送：

```json
{
  "status": "伴飞中",
  "position": { "x": 180, "y": 255, "z": 150 },
  "headingDeg": 90,
  "speedCmps": 130,
  "batteryPct": 86,
  "payloadState": "loaded",
  "rssi": -45,
  "latencyMs": 23
}
```

小车向：

```text
POST /api/devices/car/telemetry
```

发送：

```json
{
  "status": "循线行进",
  "position": { "x": 150, "y": 265, "z": 0 },
  "headingDeg": 90,
  "speedCmps": 120,
  "batteryPct": 91,
  "loadState": "empty",
  "lap": 0,
  "progress": 0.14
}
```

更多字段说明见 [docs/protocol.md](./docs/protocol.md)。
