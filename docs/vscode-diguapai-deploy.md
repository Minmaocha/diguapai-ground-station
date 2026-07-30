# VSCode 部署到地瓜派

这套网站已经整理成可以直接通过 VSCode 部署到地瓜派的形式，不需要你手动拼一长串 `scp` 和 `ssh` 命令。

现在这套任务同时兼容：

- Windows 版 VSCode
- Ubuntu / WSL 版 VSCode

## 已经配好的文件

- `.vscode/tasks.json`
- `.vscode/extensions.json`
- `deploy/vscode-deploy-diguapai.ps1`
- `deploy/vscode-status-diguapai.ps1`
- `deploy/vscode-logs-diguapai.ps1`
- `deploy/vscode-deploy-diguapai.sh`
- `deploy/vscode-status-diguapai.sh`
- `deploy/vscode-logs-diguapai.sh`

默认远程参数已经写好：

- Host: `10.249.4.253`
- User: `sunrise`
- SSH Port: `22`

## 本机需要具备的命令

- `ssh`
- `scp`
- `tar`

Windows 一般自带 OpenSSH；Ubuntu 和 WSL 通常也默认具备这些命令。

## 在 VSCode 里怎么部署

打开这个项目后：

1. 打开 `Terminal`
2. 选择 `Run Task`
3. 运行 `Diguapai: Deploy Website`

这个任务会自动完成：

1. 本地打包当前网站
2. 上传到地瓜派
3. 在地瓜派解压项目
4. 执行部署脚本
5. 注册并启动 `ground-station.service`

部署成功后访问：

```text
http://10.249.4.253:8080
```

## 任务是怎么区分系统的

- 在 Windows 版 VSCode 里，任务会自动调用 `.ps1` 脚本
- 在 Ubuntu / WSL 版 VSCode 里，任务会自动调用 `.sh` 脚本

## 既然你已经能手动 SSH 登录

你已经验证过这条命令能成功：

```bash
ssh sunrise@10.249.4.253
```

这说明密码登录已经通了。接下来最直接的办法就是在 VSCode 里运行：

```text
Diguapai: Deploy Website
```

然后在终端里输入一次 SSH 密码，部署就会继续执行。

## 查看状态和日志

VSCode 里还配好了两个常用任务：

- `Diguapai: Service Status`
- `Diguapai: View Logs`

它们分别用来：

- 查看 `ground-station.service` 当前状态
- 查看最近的运行日志

## 如果你想直接 Remote SSH 到板子上改

你也可以直接用 VSCode 的 `Remote - SSH` 连接：

```text
sunrise@10.249.4.253
```

然后在远程窗口里执行：

```bash
chmod +x deploy/install-diguapai.sh
./deploy/install-diguapai.sh /opt/ground-station
```

## 这套部署默认使用的远程目录

- 上传中转目录：`/home/sunrise/ground-station-src`
- 最终运行目录：`/opt/ground-station`

也就是说：

- 上传包会先到 `ground-station-src`
- 最终开机自启服务跑在 `/opt/ground-station`

## 现在你最该做的下一步

直接在 VSCode 里运行：

```text
Diguapai: Deploy Website
```

如果你愿意，我下一步可以继续帮你补：

1. `Diguapai: Restart Service`
2. 一个单独的远程配置文件，后面换 IP 或用户名时不用改脚本
