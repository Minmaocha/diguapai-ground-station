param(
    [string]$HostName = "10.249.4.253",
    [string]$UserName = "sunrise",
    [string]$RemoteSourceDir = "/home/sunrise/ground-station-src",
    [string]$RemoteAppDir = "/opt/ground-station"
)

$ErrorActionPreference = "Stop"

function Assert-Command {
    param([string]$Name)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Missing local command: $Name"
    }
}

Assert-Command "ssh"
Assert-Command "scp"
Assert-Command "tar.exe"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$workDir = Join-Path $projectRoot "work"
$archive = Join-Path $workDir "diguapai-ground-station.tar.gz"
$remote = "$UserName@$HostName"
$items = @(
    "public",
    "docs",
    "deploy",
    "scripts",
    "package.json",
    "server.js",
    "README.md"
)

New-Item -ItemType Directory -Force -Path $workDir | Out-Null
if (Test-Path $archive) {
    Remove-Item $archive -Force
}

Push-Location $projectRoot
try {
    & tar.exe -czf $archive @items
    if ($LASTEXITCODE -ne 0) {
        throw "Local packaging failed."
    }
}
finally {
    Pop-Location
}

Write-Host "Connecting to Diguapai and preparing upload..."
& ssh $remote "rm -rf '$RemoteSourceDir' && mkdir -p '$RemoteSourceDir'"
if ($LASTEXITCODE -ne 0) {
    throw "Cannot connect to the board. Check IP, username, SSH key, or password."
}

Write-Host "Uploading project archive..."
& scp $archive "${remote}:$RemoteSourceDir/site.tar.gz"
if ($LASTEXITCODE -ne 0) {
    throw "Project upload failed."
}

$remoteInstall = "cd '$RemoteSourceDir' && tar -xzf site.tar.gz && chmod +x deploy/install-diguapai.sh && bash deploy/install-diguapai.sh '$RemoteAppDir'"

Write-Host "Installing and starting the service on Diguapai..."
& ssh -t $remote $remoteInstall
if ($LASTEXITCODE -ne 0) {
    throw "Remote deployment failed. Check the terminal output above."
}

Write-Host ""
Write-Host "Deployment complete."
Write-Host "Open: http://$HostName`:8080"
