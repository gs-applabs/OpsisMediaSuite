# Test helper: owns one global media key for a few seconds, the way a second program (for example another player or a
# taskbar tool) would. Used only by the self-test, never shipped. Usage: media-key-holder.ps1 -Key 0xB3 -Seconds 20
param([int]$Key = 0xB3, [int]$Seconds = 20)
Add-Type -Namespace Opsis -Name Hot -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll", SetLastError=true)] public static extern bool RegisterHotKey(System.IntPtr hWnd, int id, uint mod, uint vk); [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool UnregisterHotKey(System.IntPtr hWnd, int id);'
if ([Opsis.Hot]::RegisterHotKey([IntPtr]::Zero, 0x4F51, 0x4000, [uint32]$Key)) { Write-Output 'READY' } else { Write-Output 'FAILED' }
[Console]::Out.Flush()
Start-Sleep -Seconds $Seconds
[void][Opsis.Hot]::UnregisterHotKey([IntPtr]::Zero, 0x4F51)
