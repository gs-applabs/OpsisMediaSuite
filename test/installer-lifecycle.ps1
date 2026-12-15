# Run only on an ephemeral Windows CI runner. No release publication.
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true'){throw 'CI only'}
$root=Join-Path $env:RUNNER_TEMP 'opsis-installer-fixture'
if(Test-Path $root){throw 'unexpected existing fixture directory'}
$exe=Join-Path $root 'Opsis Media Suite.exe'
function Run-Setup([string]$version){
  $setup=(Resolve-Path "release-installer-ci/$version/OpsisMediaSuite-CI-$version.exe").Path
  Get-FileHash $setup -Algorithm SHA256 | Format-List
  $p=Start-Process -FilePath $setup -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$root`"",'/TASKS=','/LANG=english') -PassThru -Wait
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
}
try{
  Run-Setup '2.4.2'
  $baseAsarHash=(Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash
  $env:OPSIS_PACKAGED_SELFTEST_EXE=$exe
  npm run selftest 2>&1 | Tee-Object installer-first.log
  if($LASTEXITCODE){throw 'initial installation selftest failed'}
  $marker=Join-Path $env:APPDATA 'waveframe/opsis-ci-preserve.txt'
  if(Test-Path $marker){throw 'unexpected existing profile marker'}
  New-Item -ItemType Directory -Force (Split-Path $marker) | Out-Null
  Set-Content $marker 'preserve settings'
  $candidate=(Get-Content package.json -Raw | ConvertFrom-Json).version
  if($candidate -notmatch '^3\.0\.0-rc\.[1-9][0-9]{0,3}$'){$candidate='3.0.0'}
  # Before the ordinary upgrade, intentionally fail a CI-only setup after the candidate payload is copied.
  # The failure must be the injected fault, not a random setup failure. No production installer has this flag.
  $fault=(Resolve-Path 'release-installer-ci/fault/OpsisMediaSuite-CI-fault.exe').Path
  $faultLog=Join-Path (Get-Location) 'installer-transaction-fault.log'
  $f=Start-Process -FilePath $fault -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$root`"",'/TASKS=','/LANG=english',"/LOG=`"$faultLog`"") -PassThru -Wait
  if($f.ExitCode -notin @(4,5)){throw "unexpected injected setup exit $($f.ExitCode)"}
  if(!(Select-String -Path $faultLog -SimpleMatch 'opsis-ci-intentional-missing-payload-7f6a0d.txt' -Quiet)){throw 'injected failure not reached'}
  $baseAsar=Join-Path $root 'resources/app.asar'
  if(!(Test-Path $baseAsar) -or (Get-FileHash $baseAsar -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'transactional rollback did not restore base ASAR; recovery rollback is not equivalent'}
  if(!(Test-Path $exe) -or (Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'transactional rollback removed executable or profile'}
  npm run selftest 2>&1 | Tee-Object installer-transaction-rollback.log
  if($LASTEXITCODE){throw 'transactional rollback base selftest failed'}
  Write-Host 'PASS injected mid-install fault restores exact synthetic base and profile'
  Run-Setup $candidate
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'upgrade removed profile marker'}
  npm run selftest 2>&1 | Tee-Object installer-upgrade.log
  if($LASTEXITCODE){throw 'upgrade selftest failed'}
  # what the installer actually unpacked, uninstaller included
  node test/trace-scan.js $root installed-trace-findings.txt
  if($LASTEXITCODE){throw 'trace scan of the installed files failed'}
  $u=Get-ChildItem $root -File -Filter 'unins*.exe'
  if(@($u).Count -ne 1){throw 'expected one uninstaller'}
  $p=Start-Process -FilePath $u.FullName -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') -Wait -PassThru
  if($p.ExitCode -ne 0){throw "uninstall exited $($p.ExitCode)"}
  for($i=0;$i -lt 30 -and (Test-Path $exe);$i++){Start-Sleep -Seconds 1}
  if((Test-Path $exe) -or (Test-Path (Join-Path $root 'resources/app.asar'))){throw 'uninstall left application executable/resources'}
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'uninstall removed profile marker'}
  # Explicit recovery rollback: remove the candidate and reinstall the pinned base fixture.
  # This is not a simulation of an interrupted Inno transaction.
  Run-Setup '2.4.2'
  if((Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'rollback base payload mismatch'}
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'rollback removed profile marker'}
  npm run selftest 2>&1 | Tee-Object installer-rollback.log
  if($LASTEXITCODE){throw 'rollback base selftest failed'}
  Write-Host 'PASS explicit recovery rollback to exact synthetic base payload and profile preservation'
  Run-Setup $candidate
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'reinstall removed profile marker'}
  Run-Setup $candidate
  if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'repair removed profile marker'}
  $u=Get-ChildItem $root -File -Filter 'unins*.exe'
  if(@($u).Count -ne 1){throw 'expected one uninstaller after repair'}
  $p=Start-Process -FilePath $u.FullName -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') -Wait -PassThru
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
