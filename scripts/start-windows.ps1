$ErrorActionPreference = 'Stop'

$imageName = 'pm-mvp-app'
$containerName = 'pm-mvp-container'
$rootDir = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $rootDir 'data'

Set-Location $rootDir

if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
}

docker build -t $imageName .
if ($LASTEXITCODE -ne 0) { throw 'Docker build failed' }

$existing = docker ps -a --format '{{.Names}}' | Where-Object { $_ -eq $containerName }
if ($existing) {
    docker rm -f $containerName | Out-Null
}

$runArgs = @('--name', $containerName, '-p', '127.0.0.1:8000:8000', '-v', "${dataDir}:/app/data")
if (Test-Path '.env') {
    $runArgs += @('--env-file', '.env')
}
docker run -d @runArgs $imageName | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Docker container failed to start' }

for ($i = 0; $i -lt 30; $i++) {
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/health' -UseBasicParsing -TimeoutSec 2
        if ($response.StatusCode -eq 200) {
            Write-Output 'App is running at http://localhost:8000'
            exit 0
        }
    } catch {
    }
    Start-Sleep -Seconds 1
}

Write-Output 'App did not become ready. Recent logs:'
docker logs --tail 20 $containerName
exit 1
