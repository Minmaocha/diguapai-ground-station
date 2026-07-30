param(
    [string]$HostName = "10.249.4.253",
    [string]$UserName = "sunrise"
)

$ErrorActionPreference = "Stop"
$remote = "$UserName@$HostName"

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    throw "Missing local command: ssh"
}

& ssh -t $remote "systemctl --no-pager --full status ground-station.service"
if ($LASTEXITCODE -ne 0) {
    throw "Cannot fetch the remote service status."
}
