# 设备接入协议

## 1. 网络拓扑

- 地瓜派运行本项目后作为地面站服务器。
- 无人机飞控伴随计算单元、小车主控板通过 WiFi 接入同一局域网。
- 浏览器、平板或手机访问地瓜派 IP 打开页面。

推荐结构：

1. 地瓜派开启热点，SSID 例如 `ground-station`。
2. 无人机与小车连入热点。
3. 浏览器设备也连入该热点，访问 `http://<地瓜派IP>:8080`。

## 2. 坐标定义

- 坐标原点：场地左下角。
- `x` 轴正方向：向右。
- `y` 轴正方向：向上。
- 单位：厘米。
- `z`：相对地面高度，单位厘米。

赛题关键点：

- `H = (75, 75)`：无人机起降点。
- `A = (150, 200)`：小车起终点。
- `B = (150, 350)`。
- `C = (300, 350)`。
- `D = (300, 200)`。

## 3. 遥测上报

### 3.1 无人机

接口：

```text
POST /api/devices/drone/telemetry
Content-Type: application/json
```

示例：

```json
{
  "mission": {
    "mode": "drop",
    "label": "抛投任务",
    "phase": "伴飞中",
    "active": true,
    "startedAt": 1785300000000
  },
  "status": "伴飞中",
  "flightPhase": "escort",
  "mode": "drop",
  "position": { "x": 178, "y": 261, "z": 150 },
  "headingDeg": 90,
  "speedCmps": 130,
  "batteryPct": 84,
  "payloadState": "loaded",
  "rssi": -42,
  "latencyMs": 18
}
```

字段说明：

- `status`：页面主状态文案，建议直接传“起飞中、伴飞中、抛投中、返航中、降落中”等中文。
- `flightPhase`：更适合程序使用的状态值，例如 `takeoff`、`escort`、`release`、`return`、`landing`。
- `payloadState`：例如 `loaded`、`releasing`、`released`。
- `mission`：可选。设备端若能掌握任务状态，建议一起上报。

### 3.2 小车

接口：

```text
POST /api/devices/car/telemetry
Content-Type: application/json
```

示例：

```json
{
  "mission": {
    "mode": "drop",
    "label": "抛投任务",
    "phase": "循线行进",
    "active": true,
    "startedAt": 1785300000000
  },
  "status": "循线行进",
  "position": { "x": 150, "y": 278, "z": 0 },
  "headingDeg": 90,
  "speedCmps": 120,
  "batteryPct": 93,
  "loadState": "empty",
  "lap": 0,
  "progress": 0.21,
  "rssi": -48,
  "latencyMs": 24
}
```

字段说明：

- `loadState`：例如 `empty`、`payload_received`、`drone_onboard`。
- `progress`：建议使用 0 到 1 的一圈进度，用于页面估算小车完成度。

## 4. 事件上报

接口：

```text
POST /api/events
```

示例：

```json
{
  "source": "drone",
  "level": "info",
  "message": "识别到小车并进入伴飞状态"
}
```

用途：

- 页面事件流展示。
- 记录关键节点，例如“开始投放”“视觉丢失”“落点修正”等。

## 5. 地面站下发命令

接口：

```text
POST /api/commands
```

示例：

```json
{
  "target": "drone",
  "action": "return_home",
  "payload": {
    "reason": "manual_override"
  }
}
```

页面会将指令放入目标设备队列。

## 6. 设备拉取待执行命令

接口：

```text
GET /api/devices/drone/commands?after=0
GET /api/devices/car/commands?after=0
```

返回示例：

```json
{
  "ok": true,
  "commands": [
    {
      "id": 3,
      "target": "drone",
      "action": "return_home",
      "payload": {
        "reason": "manual_override"
      },
      "createdAt": 1785300004321
    }
  ],
  "serverTime": 1785300004999
}
```

建议设备端 200ms 到 500ms 轮询一次。

## 7. 命令确认

接口：

```text
POST /api/devices/drone/commands/ack
POST /api/devices/car/commands/ack
```

示例：

```json
{
  "lastCommandId": 3
}
```

地面站收到确认后，会从队列中清除已确认命令。

## 8. 刷新建议

- 遥测上报：100ms 到 200ms 一次可获得比较顺滑的页面效果。
- 事件上报：关键节点触发即可。
- 浏览器显示：地面站通过 `SSE` 推送，不需要浏览器轮询。

## 9. 联调建议

- 小车和无人机都上报统一坐标系，避免浏览器端二次转换误差。
- 如果飞控内部坐标是毫米或米，进入 HTTP 协议前统一换算为厘米。
- 若现场不能接外网，建议地瓜派本机保存校准参数，本项目仅承担显示与调度，不承担在线改代码功能。
