$ErrorActionPreference = 'Stop'

$imageName = 'pm-mvp-app'
$containerName = 'pm-mvp-container'
$rootDir = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $rootDir 'data'

Set-Location $rootDir

if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir | Out-Null
}

$existing = docker ps -a --format '{{.Names}}' | Where-Object { $_ -eq $containerName }
if ($existing) {
    docker rm -f $containerName | Out-Null
}

docker build -t $imageName .

if (Test-Path '.env') {
    docker run -d --name $containerName -p 8000:8000 -v "${dataDir}:/app/data" --env-file .env $imageName | Out-Null
} else {
    docker run -d --name $containerName -p 8000:8000 -v "${dataDir}:/app/data" $imageName | Out-Null
}

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/health' -UseBasicParsing -TimeoutSec 2
        if ($response.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {
    }
    Start-Sleep -Seconds 1
}

if (-not $ready) {
    Write-Output 'Container started but app readiness check did not pass yet.'
}

Write-Output 'App is running at http://localhost:8000'
