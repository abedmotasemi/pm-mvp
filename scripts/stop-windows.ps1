$ErrorActionPreference = 'Stop'

$containerName = 'pm-mvp-container'
$existing = docker ps -a --format '{{.Names}}' | Where-Object { $_ -eq $containerName }

if ($existing) {
    docker rm -f $containerName | Out-Null
    Write-Output "Stopped and removed $containerName"
} else {
    Write-Output "Container $containerName not found"
}
