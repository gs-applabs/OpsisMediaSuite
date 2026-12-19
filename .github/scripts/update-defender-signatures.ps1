# Shared release gate: retry transient Defender RPC failures without allowing a stale or unverified scan.
function Update-OpsisDefenderSignatures {
    param(
        [scriptblock]$Update = { Update-MpSignature -ErrorAction Stop },
        [scriptblock]$Status = { Get-MpComputerStatus -ErrorAction Stop },
        [scriptblock]$Pause = { param($Seconds) Start-Sleep -Seconds $Seconds },
        [scriptblock]$Now = { [DateTime]::UtcNow }
    )
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        try {
            & $Update | Out-Null
            $state = & $Status
            if (!$state -or $state.AMServiceEnabled -ne $true -or $state.AntivirusEnabled -ne $true) {
                throw 'Microsoft Defender antivirus service is not active'
            }
            if (!$state.AntivirusSignatureVersion -or !$state.AntivirusSignatureLastUpdated) {
                throw 'Missing Defender signature version or timestamp'
            }
            $updated = ([DateTime]$state.AntivirusSignatureLastUpdated).ToUniversalTime()
            $age = (& $Now) - $updated
            if ($age.TotalHours -gt 24 -or $age.TotalMinutes -lt -5) {
                throw "Defender signature timestamp outside allowed freshness window: $updated"
            }
            Write-Host "Defender signatures verified: $($state.AntivirusSignatureVersion), UTC $updated (attempt $attempt)"
            return
        } catch {
            Write-Warning "Defender signature attempt $attempt failed: $($_.Exception.Message)"
            if ($attempt -eq 3) { throw 'Defender signatures could not be verified: NOT VERIFIED' }
            & $Pause (15 * $attempt)
        }
    }
}
