param([ValidateSet('setup','cleanup')][string]$Mode='setup')
$ErrorActionPreference='Stop'
$root=Join-Path $env:RUNNER_TEMP 'r5-print-evidence'
New-Item -ItemType Directory -Force -Path $root | Out-Null
$prefix="OPSIS-R5-PDF-$($env:GITHUB_RUN_ID)-$($env:GITHUB_RUN_ATTEMPT)"
if($prefix -notmatch '^OPSIS-R5-PDF-[0-9]+-[0-9]+$'){throw 'Only isolated CI runs may create test queues'}
$orientations=@('portrait','landscape')
if($env:GITHUB_ACTIONS -ne 'true'){throw 'This fixture is restricted to GitHub Actions'}
$ownershipPath=Join-Path $root "ownership-$prefix.json"
$owned=@{ports=@();queues=@()}
function Save-Ownership {
  @{prefix=$prefix;ports=@($owned.ports);queues=@($owned.queues)} | ConvertTo-Json -Compress | Set-Content -LiteralPath $ownershipPath -Encoding utf8
}
function Read-Ownership {
  if(-not (Test-Path -LiteralPath $ownershipPath)){return}
  $record=Get-Content -LiteralPath $ownershipPath -Raw | ConvertFrom-Json
  if($record.prefix -cne $prefix){throw 'Unexpected ownership run identifier'}
  foreach($value in (@($record.ports)+@($record.queues))){
    if($value -cnotin $orientations){throw 'Invalid ownership orientation'}
  }
  $script:owned=@{ports=@($record.ports);queues=@($record.queues)}
}
# Local Port monitor rejected obsolete DeletePortW with ERROR_NOT_SUPPORTED (50).
# Use the documented spooler XcvPort/DeletePort command for that exact test port.
# https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/winsplp/nf-winsplp-deleteportui
# https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-rprn/85d1c312-6bba-4b01-bea5-2ec153334c1b
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class OpsisTestPrintPort {
 [StructLayout(LayoutKind.Sequential)]
 private struct PrinterDefaults {
  public IntPtr pDatatype;
  public IntPtr pDevMode;
  public uint DesiredAccess;
 }
 [DllImport("winspool.drv", EntryPoint="OpenPrinterW", ExactSpelling=true, CharSet=CharSet.Unicode, SetLastError=true)]
 [return: MarshalAs(UnmanagedType.Bool)]
 private static extern bool OpenPrinter(string name, out IntPtr handle, ref PrinterDefaults defaults);
 [DllImport("winspool.drv", EntryPoint="XcvDataW", ExactSpelling=true, CharSet=CharSet.Unicode, SetLastError=true)]
 [return: MarshalAs(UnmanagedType.Bool)]
 private static extern bool XcvData(IntPtr handle, string command, byte[] input, uint inputBytes,
  IntPtr output, uint outputBytes, out uint needed, out uint status);
 [DllImport("winspool.drv", ExactSpelling=true, SetLastError=true)]
 [return: MarshalAs(UnmanagedType.Bool)]
 private static extern bool ClosePrinter(IntPtr handle);
 public static uint DeleteLocalPort(string port) {
  // SERVER_ACCESS_ADMINISTER only; no registry editing or spooler restart.
  var defaults = new PrinterDefaults { DesiredAccess = 1u };
  IntPtr handle;
  if (!OpenPrinter(",XcvPort " + port, out handle, ref defaults)) {
   int error = Marshal.GetLastWin32Error();
   return error == 0 ? 1u : (uint)error;
  }
  try {
   byte[] input = Encoding.Unicode.GetBytes(port + "\0");
   uint needed, status;
   if (!XcvData(handle, "DeletePort", input, (uint)input.Length, IntPtr.Zero, 0, out needed, out status)) {
    int error = Marshal.GetLastWin32Error();
    return error == 0 ? 1u : (uint)error;
   }
   // TRUE means the request reached the monitor, not necessarily success.
   return status;
  } finally { ClosePrinter(handle); }
 }
}
'@
function Remove-TestQueues {
  foreach($orientation in $orientations){
    $name="$prefix-$orientation"
    $port=Join-Path $root "microsoft-$orientation.pdf"
    $queue=Get-Printer -Name $name -ErrorAction SilentlyContinue
    if($queue){
      if($owned.queues -notcontains $orientation){throw "Refusing unowned queue: $name"}
      if($queue.PortName -ne $port -or $queue.DriverName -ne 'Microsoft Print To PDF'){throw "Refusing unexpected queue binding: $name"}
      Remove-Printer -Name $name
    }
    $portObject=Get-PrinterPort | Where-Object {$_.Name -eq $port}
    if($portObject){
      if($owned.ports -notcontains $orientation){throw "Refusing unowned port: $port"}
      # MSFT_LocalPrinterPort can report "Local Monitor" rather than the
      # native spooler display name "Local Port". Require the actual local
      # CIM class and recognized monitor, never a network/IPP/TCP port.
      $portClass=[string]$portObject.CimClass.CimClassName
      $monitor=[string]$portObject.PortMonitor
      if($portClass -ne 'MSFT_LocalPrinterPort' -or $monitor -notin @('Local Port','Local Monitor')){throw "Refusing unexpected port monitor: $port (class=$portClass; monitor=$monitor)"}
      Write-Host "Owned local port: class=$portClass; monitor=$monitor"
      $code=0
      for($attempt=0;$attempt -lt 10;$attempt++){
        if(-not (Get-PrinterPort | Where-Object {$_.Name -eq $port})){break}
        if(Get-Printer | Where-Object {$_.PortName -eq $port}){
          Start-Sleep -Milliseconds 500
          continue
        }
        $code=[OpsisTestPrintPort]::DeleteLocalPort($port)
        Write-Host "XcvData DeletePort status: $code (attempt $($attempt+1))"
        Start-Sleep -Milliseconds 500
      }
      if(Get-PrinterPort | Where-Object {$_.Name -eq $port}){throw "XcvData DeletePort failed for isolated port: $code"}
    }
    if(Get-Printer -Name $name -ErrorAction SilentlyContinue){throw "Test queue still exists: $name"}
    if(Get-PrinterPort | Where-Object {$_.Name -eq $port}){throw "Test port still exists: $port"}
    Write-Host "PASS isolated queue and port cleanup: $name"
  }
}
if($Mode -eq 'cleanup'){Read-Ownership;Remove-TestQueues;exit 0}
if(Test-Path -LiteralPath $ownershipPath){throw 'Ownership record already exists for this run attempt'}
Save-Ownership
$driver='Microsoft Print To PDF'
$status=[ordered]@{driver=$driver;status='blocked';queues=@();reason=''}
"OPSIS_R5_PRINT_EVIDENCE=$root" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
try{
  if(-not (Get-PrinterDriver -Name $driver -ErrorAction SilentlyContinue)){throw 'Microsoft Print to PDF driver not installed on this runner'}
  foreach($orientation in $orientations){
    $name="$prefix-$orientation"
    $port=Join-Path $root "microsoft-$orientation.pdf"
    if(Test-Path -LiteralPath $port){throw "Existing evidence file: $port"}
    if(Get-Printer -Name $name -ErrorAction SilentlyContinue){throw "Existing queue: $name"}
    if(Get-PrinterPort | Where-Object {$_.Name -eq $port}){throw "Existing port: $port"}
    Add-PrinterPort -Name $port
    $owned.ports+=@($orientation)
    Save-Ownership
    $createdPort=Get-PrinterPort | Where-Object {$_.Name -eq $port}
    if(-not $createdPort){throw "Created port not enumerated: $port"}
    Write-Host "Created port class=$($createdPort.CimClass.CimClassName); monitor=$($createdPort.PortMonitor)"
    Add-Printer -Name $name -DriverName $driver -PortName $port
    $owned.queues+=@($orientation)
    Save-Ownership
    # Set only the temporary queue's default paper; do not touch user's default printer.
    Set-PrintConfiguration -PrinterName $name -PaperSize A3
    $configuration=Get-PrintConfiguration -PrinterName $name
    if([string]$configuration.PaperSize -ne 'A3'){throw "Driver did not accept A3 for $name"}
    $queue=Get-Printer -Name $name
    if($queue.DriverName -ne $driver -or $queue.PortName -ne $port){throw 'Unexpected printer binding'}
    $status.queues+=@{name=$name;driver=$queue.DriverName;port=$queue.PortName;paper=[string]$configuration.PaperSize}
  }
  $status.status='available'
  foreach($orientation in $orientations){
    "OPSIS_R5_PRINT_QUEUE_$($orientation.ToUpperInvariant())=$prefix-$orientation" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
  }
}catch{
  $status.reason=$_.Exception.Message
  try{Remove-TestQueues}catch{Write-Warning $_}
  Write-Warning "Microsoft Print to PDF unavailable: $($status.reason)"
}
$status | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $root 'driver-status.json') -Encoding utf8
