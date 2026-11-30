$ErrorActionPreference='Stop'
# CI only: reuse installed tools, otherwise use a fixed upstream release
# independently of the Chocolatey service. Do not copy these into releases.
# Digest: Microsoft WinGet Gyan.FFmpeg/8.1.2 installer manifest.
function Test-FfmpegPair([string]$exe) {
  if(-not $exe -or -not (Test-Path -LiteralPath $exe -PathType Leaf)){return $false}
  $probe=Join-Path (Split-Path -Parent $exe) 'ffprobe.exe'
  if(-not (Test-Path -LiteralPath $probe -PathType Leaf)){return $false}
  $output=& $exe -version 2>&1 | Out-String
  if($LASTEXITCODE -ne 0 -or $output -notmatch '(?m)^ffmpeg version '){return $false}
  $output=& $probe -version 2>&1 | Out-String
  return ($LASTEXITCODE -eq 0 -and $output -match '(?m)^ffprobe version ')
}
$cmd=Get-Command ffmpeg.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
$exe=if($cmd){$cmd.Source}else{$null}
if(-not (Test-FfmpegPair $exe)){
  if(-not $env:RUNNER_TEMP -or $env:GITHUB_ACTIONS -ne 'true'){throw 'Pinned FFmpeg acquisition is restricted to GitHub CI'}
  $url='https://github.com/GyanD/codexffmpeg/releases/download/8.1.2/ffmpeg-8.1.2-full_build.zip'
  $sha='B8CDEFAB5F50590A076C27C2B56B0294A0E6154FADED28BA1BA05EBC4F801F57'
  $root=Join-Path $env:RUNNER_TEMP ('opsis-ffmpeg-'+[guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $root | Out-Null
  $zip=Join-Path $root 'ffmpeg.zip'
  $downloaded=$false
  for($attempt=1;$attempt -le 3;$attempt++){
    try{
      Invoke-WebRequest -Uri $url -OutFile $zip -TimeoutSec 180 -MaximumRedirection 5
      $downloaded=$true
      break
    }catch{
      Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
      if($attempt -eq 3){throw}
      Start-Sleep -Seconds (5*$attempt)
    }
  }
  if(-not $downloaded -or (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha){throw 'Pinned FFmpeg SHA-256 mismatch'}
  Expand-Archive -LiteralPath $zip -DestinationPath $root
  Remove-Item -LiteralPath $zip -Force
  $exe=Join-Path $root 'ffmpeg-8.1.2-full_build\bin\ffmpeg.exe'
  if(-not (Test-FfmpegPair $exe)){throw 'Pinned FFmpeg/FFprobe verification failed'}
}
$bin=Split-Path -Parent $exe
# Current step and subsequent steps both need the verified pair.
$env:PATH="$bin;$env:PATH"
if($env:GITHUB_PATH){$bin | Out-File -FilePath $env:GITHUB_PATH -Encoding utf8 -Append}
Write-Host "Verified FFmpeg: $exe"
& $exe -version
if($LASTEXITCODE){throw 'FFmpeg version check failed'}
& (Join-Path $bin 'ffprobe.exe') -version
if($LASTEXITCODE){throw 'FFprobe version check failed'}
