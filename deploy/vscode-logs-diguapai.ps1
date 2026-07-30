param(
    [string]$HostName = "10.249.4.253",
    [string]$UserName = "sunrise"
)

$ErrorActionPreference = "Stop"
$remote = "$UserName@$HostName"

if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    throw "Missing local command: ssh"
}

& ssh -t $remote "journalctl -u ground-station.service -n 120 --no-pager"
if ($LASTEXITCODE -ne 0) {
    throw "Cannot read the remote service logs."
}
