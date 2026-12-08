$ErrorActionPreference = 'Stop'
foreach ($profileName in 'Release', 'Debug') {
    $exe = (Resolve-Path "artifacts/VNC-DPS-$profileName-x64.exe").Path
    $folder = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
    New-Item -ItemType Directory -Path $folder | Out-Null
    $process = $null
    try {
        # Start with only the executable in a clean working directory.
        $copy = Join-Path $folder 'app.exe'
        Copy-Item $exe $copy
        $socket = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
        $socket.Start()
        $port = $socket.LocalEndpoint.Port
        $socket.Stop()
        $process = Start-Process $copy -WorkingDirectory $folder -ArgumentList "--port=$port", '--window-hidden=true' -PassThru
        $base = "http://127.0.0.1:$port"
        $html = $null
        for ($i = 0; $i -lt 60; $i++) {
            if ($process.HasExited) { throw "$profileName exited with $($process.ExitCode)" }
            try { $html = (Invoke-WebRequest "$base/" -TimeoutSec 2).Content; break }
            catch { Start-Sleep -Milliseconds 500 }
        }
        if ($html -notmatch '<title>VNC DPS CLI</title>') { throw "$profileName did not serve its embedded UI" }
        foreach ($asset in [regex]::Matches($html, '(?:src|href)="(/assets/[^"]+)"')) {
            $url = $base + $asset.Groups[1].Value
            $resource = Invoke-WebRequest $url
            if ($resource.RawContentLength -lt 100) { throw "Invalid embedded asset at $url" }
            if ($url.EndsWith('.js') -and $profileName -eq 'Debug') {
                $map = Invoke-RestMethod "$url.map"
                if ($map.version -ne 3) { throw 'Missing debug source map' }
            }
        }
        Write-Host "$profileName started and served its embedded assets."
    } finally {
        if ($process -and !$process.HasExited) {
            $process.Kill($true)
            $process.WaitForExit()
        }
        Remove-Item -LiteralPath $folder -Recurse -Force
    }
}
