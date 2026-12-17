# Run only on an ephemeral Windows CI runner. No release publication.
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true'){throw 'CI only'}
$root=Join-Path $env:RUNNER_TEMP 'opsis-installer-fixture'
if(Test-Path $root){throw 'unexpected existing fixture directory'}
$exe=Join-Path $root 'Opsis Media Suite.exe'
function Run-Setup([string]$version){
  $setup=(Resolve-Path "release-installer-ci/$version/OpsisMediaSuite-CI-$version.exe").Path
  # Retain the Codex unsigned-artifact and unchanged-byte gate in the canonical lifecycle.
  if((Get-AuthenticodeSignature -LiteralPath $setup).Status -ne 'NotSigned'){throw 'expected unsigned test installer'}
  $expectedHash=(Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
  $expectedLength=(Get-Item -LiteralPath $setup).Length
  Write-Host "Installer SHA256: $expectedHash; bytes: $expectedLength"
  if($expectedLength -le 0){throw 'empty installer'}
  $published=Join-Path 'rc-artifacts' "OpsisMediaSuite-Setup-$version.exe"
  if(Test-Path -LiteralPath $published){
    if((Get-FileHash -LiteralPath $published -Algorithm SHA256).Hash -ne $expectedHash -or (Get-Item -LiteralPath $published).Length -ne $expectedLength){throw 'published candidate differs from lifecycle fixture'}
  }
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
  if((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $expectedHash -or (Get-Item -LiteralPath $setup).Length -ne $expectedLength){throw 'installer bytes changed during QA'}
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
  $legacy=Start-Process -FilePath $legacySetup -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',"/DIR=`"$root`"",'/TASKS=','/LANG=english',"/LOG=`"$legacyLog`"") -PassThru -Wait
    if($legacy.ExitCode -eq 0){throw 'legacy record did not block elevated setup'}
    if(!(Select-String -Path $legacyLog -SimpleMatch 'OPSIS_LEGACY_MANUAL_MIGRATION_REQUIRED' -Quiet)){throw 'explicit legacy gate not reached'}
    if((Get-ItemProperty -Path $legacyKey).UninstallString -ne $legacyCommand){throw 'legacy record changed'}
    if((Get-FileHash (Join-Path $root 'resources/app.asar') -Algorithm SHA256).Hash -ne $baseAsarHash){throw 'legacy refusal changed existing ASAR'}
    if((Get-Content $marker -Raw).Trim() -ne 'preserve settings'){throw 'legacy refusal changed profile'}
    Write-Host 'PASS legacy migration refuses registry-driven execution and preserves installed bytes'
  }finally{if(Test-Path $legacyKey){Remove-Item $legacyKey -Recurse -Force}}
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
