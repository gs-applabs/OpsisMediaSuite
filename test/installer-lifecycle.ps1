# Run only on an ephemeral Windows CI runner. No release publication.
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true'){throw 'CI only'}
$root=Join-Path $env:RUNNER_TEMP 'opsis-installer-fixture'
if(Test-Path $root){throw 'unexpected existing fixture directory'}
$exe=Join-Path $root 'Opsis Media Suite.exe'
# Start-Process -Wait also waits for every descendant, and a pipe waits for every process that holds it:
# one leftover process hung the whole job until it was cancelled without any evidence. Each step now waits
# only for its own process, for a bounded time, and says what is still alive when the time runs out.
function Show-Leftovers([string]$why){
  Write-Host "--- processes ($why) $(Get-Date -Format HH:mm:ss)"
  Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'Opsis|electron|unins|_iu|is-|ffmpeg|node|cmd|WerFault' -or $_.ExecutablePath -like "$root*" } |
    ForEach-Object { Write-Host "$($_.ProcessId) <$($_.ParentProcessId)> $($_.Name) $($_.CommandLine)" }
}
function Start-Bounded([string]$file,[string[]]$arguments,[string]$what,[int]$minutes){
  Write-Host "STEP $(Get-Date -Format HH:mm:ss) $what"
  $p=Start-Process -FilePath $file -ArgumentList $arguments -PassThru -NoNewWindow
  $null=$p.Handle # keeps ExitCode readable after the process ends
  if(!$p.WaitForExit($minutes*60000)){ Show-Leftovers "timeout: $what"; throw "$what did not finish within $minutes minutes" }
  if(@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$root*" }).Count){ Show-Leftovers "still running after: $what" }
  return $p
}
function Invoke-Selftest([string]$log){
  $err="$log.err"
  Write-Host "STEP $(Get-Date -Format HH:mm:ss) selftest -> $log"
  $p=Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c',"npm run selftest > $log 2> $err") -PassThru -NoNewWindow
  $null=$p.Handle
  $done=$p.WaitForExit([Math]::Max(600000,[int]$env:OPSIS_SELFTEST_TIMEOUT_MS+60000))
  Get-Content -LiteralPath $log,$err -ErrorAction SilentlyContinue | Write-Host
  if(!$done){ Show-Leftovers "timeout: selftest $log"; throw "selftest did not finish in time ($log)" }
  return $p.ExitCode
}
function Run-Setup([string]$version,[switch]$Repair){
  $setup=(Resolve-Path "release-installer-ci/$version/OpsisMediaSuite-CI-$version.exe").Path
  # Retain the Codex unsigned-artifact and unchanged-byte gate in the canonical lifecycle.
  if((Get-AuthenticodeSignature -LiteralPath $setup).Status -ne 'NotSigned'){throw 'expected unsigned test installer'}
  $expectedHash=(Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
  $expectedLength=(Get-Item -LiteralPath $setup).Length
  Write-Host "Installer SHA256: $expectedHash; bytes: $expectedLength"
  if($expectedLength -le 0){throw 'empty installer'}
  # the installed app must be able to download this file as an update
  $limit=[int64](node -p "require('./suite.js').INSTALLER_MAX_BYTES")
  if($expectedLength -gt $limit*0.8){throw "installer of $expectedLength bytes is too close to the self-update limit $limit"}
  $published=Join-Path 'rc-artifacts' "OpsisMediaSuite-Setup-$version.exe"
  if(Test-Path -LiteralPath $published){
    if((Get-FileHash -LiteralPath $published -Algorithm SHA256).Hash -ne $expectedHash -or (Get-Item -LiteralPath $published).Length -ne $expectedLength){throw 'published candidate differs from lifecycle fixture'}
  }
  $argsList=@('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$root`"",'/TASKS=','/LANG=english')
  if($Repair){
    $repairLog=Join-Path (Get-Location) 'installer-repair.log'
    $argsList+=@('/REPAIR=1',"/LOG=`"$repairLog`"")
  }
  $p=Start-Bounded $setup $argsList "installer step: setup" 8
  if($Repair -and !(Select-String -Path $repairLog -SimpleMatch 'OPSIS_REPAIR_MATCHED_REGISTRATION' -Quiet)){throw 'explicit repair gate not reached'}
  if($p.ExitCode -ne 0){throw "setup exited $($p.ExitCode)"}
  foreach($file in @('Opsis Media Suite.exe','resources/app.asar','resources/native-player/Opsis.NativePlayer.exe','resources/app.asar.unpacked/subtitle-sync-worker.js')){
    if(!(Test-Path (Join-Path $root $file))){throw "missing installed resource: $file"}
  }
  $info=(Get-Item (Join-Path $root 'Opsis Media Suite.exe')).VersionInfo
  if($info.ProductName -ne 'Opsis Media Suite'){throw "installed executable is branded '$($info.ProductName)'"}
  $env:OPSIS_ASAR=(Join-Path $root 'resources/app.asar')
  $env:OPSIS_EXPECTED_VERSION=$version
  node -e "const a=require('@electron/asar');const p=JSON.parse(a.extractFile(process.env.OPSIS_ASAR,'package.json'));if(p.version!==process.env.OPSIS_EXPECTED_VERSION)throw Error('installed version '+p.version);const entries=a.listPackage(process.env.OPSIS_ASAR).map(x=>x.replaceAll('\\','/'));if(entries.some(x=>x.includes('/dsp-dev/')||x.endsWith('/index-dsp-dev.html')))throw Error('experimental assets installed');console.log('PASS installed version '+p.version)"
  if($LASTEXITCODE){throw 'installed version verification failed'}
  node test/verify-installed-renderer.js
  if($LASTEXITCODE){throw 'installed renderer verification failed'}
  if((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $expectedHash -or (Get-Item -LiteralPath $setup).Length -ne $expectedLength){throw 'installer bytes changed during QA'}
}
try{
  Run-Setup '2.4.2'
  $baseAsarHash=(Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash
  $env:OPSIS_PACKAGED_SELFTEST_EXE=$exe
  if((Invoke-Selftest 'installer-first.log') -ne 0){throw 'initial installation selftest failed'}
  $marker=Join-Path $env:APPDATA 'waveframe/opsis-ci-preserve.txt'
  if(Test-Path $marker){throw 'unexpected existing profile marker'}
  New-Item -ItemType Directory -Force (Split-Path $marker) | Out-Null
  Set-Content $marker 'preserve settings'
  $candidate=(Get-Content package.json -Raw | ConvertFrom-Json).version
  # A registry-controlled legacy record must block before modifying installed
  # bytes or the existing user profile. This is a disposable runner fixture.
  $legacyKey='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\com.example.waveframe'
  if(Test-Path $legacyKey){throw 'unexpected pre-existing legacy record'}
  $legacyLog=Join-Path (Get-Location) 'installer-legacy-refusal.log'
  $legacyCommand='"'+(Join-Path $root 'nonexistent-legacy-uninstaller.exe')+'"'
  try{
    New-Item -Path $legacyKey -Force | Out-Null
    New-ItemProperty -Path $legacyKey -Name DisplayName -Value 'Waveframe fixture' -PropertyType String | Out-Null
    New-ItemProperty -Path $legacyKey -Name UninstallString -Value $legacyCommand -PropertyType String | Out-Null
    $legacySetup=(Resolve-Path "release-installer-ci/$candidate/OpsisMediaSuite-CI-$candidate.exe").Path
  $legacy=Start-Bounded $legacySetup @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$root`"",'/TASKS=','/LANG=english',"/LOG=`"$legacyLog`"") "installer step: legacySetup" 8
    if($legacy.ExitCode -eq 0){throw 'legacy record did not block elevated setup'}
    if(!(Select-String -Path $legacyLog -SimpleMatch 'OPSIS_LEGACY_MANUAL_MIGRATION_REQUIRED' -Quiet)){throw 'explicit legacy gate not reached'}
    if((Get-ItemProperty -Path $legacyKey).UninstallString -ne $legacyCommand){throw 'legacy record changed'}
    if((Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'legacy refusal changed existing ASAR'}
    if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'legacy refusal changed profile'}
    Write-Host 'PASS legacy migration refuses registry-driven execution and preserves installed bytes'
  }finally{if(Test-Path $legacyKey){Remove-Item $legacyKey -Recurse -Force}}
  # A repair request must not silently perform a version-changing upgrade.
  $repairSetup=(Resolve-Path "release-installer-ci/$candidate/OpsisMediaSuite-CI-$candidate.exe").Path
  $repairRefusalLog=Join-Path (Get-Location) 'installer-repair-refusal.log'
  $r=Start-Bounded $repairSetup @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-','/REPAIR=1',"/DIR=`"$root`"",'/TASKS=','/LANG=english',"/LOG=`"$repairRefusalLog`"") "installer step: refuse version-changing repair" 8
  if($r.ExitCode -eq 0 -or !(Select-String -Path $repairRefusalLog -SimpleMatch 'OPSIS_REPAIR_REGISTRATION_MISMATCH' -Quiet)){throw 'repair version mismatch not refused'}
  if((Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'refused repair changed payload'}
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'refused repair changed profile'}
  # Before the ordinary upgrade, intentionally fail a CI-only setup after the candidate payload is copied.
  # The failure must be the injected fault, not a random setup failure. No production installer has this flag.
  $fault=(Resolve-Path 'release-installer-ci/fault/OpsisMediaSuite-CI-fault.exe').Path
  $faultLog=Join-Path (Get-Location) 'installer-transaction-fault.log'
  $f=Start-Bounded $fault @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$root`"",'/TASKS=','/LANG=english',"/LOG=`"$faultLog`"") "installer step: fault" 8
  if($f.ExitCode -notin @(4,5)){throw "unexpected injected setup exit $($f.ExitCode)"}
  if(!(Select-String -Path $faultLog -SimpleMatch 'opsis-ci-intentional-missing-payload-7f6a0d.txt' -Quiet)){throw 'injected failure not reached'}
  $baseAsar=Join-Path $root 'resources/app.asar'
  if(!(Test-Path $baseAsar) -or (Get-FileHash $baseAsar -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'transactional rollback did not restore base ASAR; recovery rollback is not equivalent'}
  if(!(Test-Path $exe) -or (Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'transactional rollback removed executable or profile'}
  if((Invoke-Selftest 'installer-transaction-rollback.log') -ne 0){throw 'transactional rollback base selftest failed'}
  Write-Host 'PASS injected mid-install fault restores exact synthetic base and profile'
  Run-Setup $candidate
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'upgrade removed profile marker'}
  if((Invoke-Selftest 'installer-upgrade.log') -ne 0){throw 'upgrade selftest failed'}
  # what the installer actually unpacked, uninstaller included
  node test/trace-scan.js $root installed-trace-findings.txt
  if($LASTEXITCODE){throw 'trace scan of the installed files failed'}
  $u=Get-ChildItem $root -File -Filter 'unins*.exe'
  if(@($u).Count -ne 1){throw 'expected one uninstaller'}
  $p=Start-Bounded $u.FullName @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') "installer step: u.FullName" 8
  if($p.ExitCode -ne 0){throw "uninstall exited $($p.ExitCode)"}
  for($i=0;$i -lt 30 -and (Test-Path $exe);$i++){Start-Sleep -Seconds 1}
  if((Test-Path $exe) -or (Test-Path (Join-Path $root 'resources/app.asar'))){throw 'uninstall left application executable/resources'}
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'uninstall removed profile marker'}
  # Explicit recovery rollback: remove the candidate and reinstall the pinned base fixture.
  # This is not a simulation of an interrupted Inno transaction.
  Run-Setup '2.4.2'
  if((Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'rollback base payload mismatch'}
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'rollback removed profile marker'}
  if((Invoke-Selftest 'installer-rollback.log') -ne 0){throw 'rollback base selftest failed'}
  Write-Host 'PASS explicit recovery rollback to exact synthetic base payload and profile preservation'
  Run-Setup $candidate
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'reinstall removed profile marker'}
  $candidateAsarHash=(Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash
  [IO.File]::WriteAllText((Join-Path $root 'resources/app.asar'),'damaged CI payload')
  Run-Setup $candidate -Repair
  if((Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash -ne $candidateAsarHash){throw 'repair did not restore exact candidate ASAR'}
  Run-Setup $candidate -Repair
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'repair removed profile marker'}
  $u=Get-ChildItem $root -File -Filter 'unins*.exe'
  if(@($u).Count -ne 1){throw 'expected one uninstaller after repair'}
  $p=Start-Bounded $u.FullName @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') "installer step: u.FullName" 8
  if($p.ExitCode -ne 0){throw 'reinstall uninstall failed'}
  for($i=0;$i -lt 30 -and (Test-Path $exe);$i++){Start-Sleep -Seconds 1}
  if(Test-Path $exe){throw 'reinstall uninstall left executable'}
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'reinstall uninstall removed profile marker'}
  Remove-Item $marker
  Write-Host 'PASS install / synthetic base upgrade / uninstall / reinstall / repair / profile preservation'
}finally{
  # Self-test uses separate disposable profiles. Do not remove normal app data.
  Remove-Item Env:OPSIS_PACKAGED_SELFTEST_EXE -ErrorAction SilentlyContinue
}
