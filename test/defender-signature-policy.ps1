$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/../.github/scripts/update-defender-signatures.ps1"
$script:attempts=0
$script:pauses=@()
$fixedClockUtc=[DateTime]::UtcNow
$healthy={ [pscustomobject]@{AMServiceEnabled=$true;AntivirusEnabled=$true;AntivirusSignatureVersion='1.2.3.4';AntivirusSignatureLastUpdated=$fixedClockUtc.AddMinutes(-20)} }
Update-OpsisDefenderSignatures -Update { $script:attempts++; if($script:attempts -eq 1){throw 'RPC fixture'} } -Status $healthy -Pause {param($s) $script:pauses+= $s} -Now {$fixedClockUtc}
if($script:attempts -ne 2 -or $script:pauses.Count -ne 1 -or $script:pauses[0] -ne 15){throw 'Retry contract failed'}
foreach($status in @(
    { [pscustomobject]@{AMServiceEnabled=$false;AntivirusEnabled=$true;AntivirusSignatureVersion='1';AntivirusSignatureLastUpdated=$fixedClockUtc} },
    { [pscustomobject]@{AMServiceEnabled=$true;AntivirusEnabled=$true;AntivirusSignatureVersion='1';AntivirusSignatureLastUpdated=$fixedClockUtc.AddHours(-25)} },
    { [pscustomobject]@{AMServiceEnabled=$true;AntivirusEnabled=$true;AntivirusSignatureVersion='';AntivirusSignatureLastUpdated=$fixedClockUtc} }
)){
    $script:attempts=0
    $failed=$false
    try { Update-OpsisDefenderSignatures -Update {$script:attempts++} -Status $status -Pause {param($s)} -Now {$fixedClockUtc} } catch { $failed=$true }
    if(!$failed -or $script:attempts -ne 3){throw 'Unverified signatures were accepted or retries were not bounded'}
}
$script:attempts=0
$failed=$false
try { Update-OpsisDefenderSignatures -Update {$script:attempts++;throw 'Persistent RPC fixture'} -Status $healthy -Pause {param($s)} -Now {$fixedClockUtc} } catch {$failed=$true}
if(!$failed -or $script:attempts -ne 3){throw 'Persistent update failure was accepted'}
Write-Host 'PASS: Defender retry, signature freshness, service health and fail-closed behavior (mocked)'
