param([ValidateSet('setup','cleanup')][string]$Mode='setup')
$ErrorActionPreference='Stop'
$root=Join-Path $env:RUNNER_TEMP 'r5-print-evidence'
New-Item -ItemType Directory -Force -Path $root | Out-Null
$prefix="OPSIS-R5-PDF-$($env:GITHUB_RUN_ID)-$($env:GITHUB_RUN_ATTEMPT)"
if($prefix -notmatch '^OPSIS-R5-PDF-[0-9]+-[0-9]+$'){throw 'Only isolated CI runs may create test queues'}
$orientations=@('portrait','landscape')
function Remove-TestQueues {
  foreach($orientation in $orientations){
    $name="$prefix-$orientation"
    $port=Join-Path $root "microsoft-$orientation.pdf"
    if(Get-Printer -Name $name -ErrorAction SilentlyContinue){Remove-Printer -Name $name}
    $portObject=Get-PrinterPort | Where-Object {$_.Name -eq $port}
    if($portObject){Remove-PrinterPort -InputObject $portObject}
    if(Get-PrinterPort | Where-Object {$_.Name -eq $port}){throw "Test port still exists: $port"}
  }
}
if($Mode -eq 'cleanup'){Remove-TestQueues;exit 0}
$driver='Microsoft Print To PDF'
$status=[ordered]@{driver=$driver;status='blocked';queues=@();reason=''}
"OPSIS_R5_PRINT_EVIDENCE=$root" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
try{
  if(-not (Get-PrinterDriver -Name $driver -ErrorAction SilentlyContinue)){throw 'Microsoft Print to PDF driver not installed on this runner'}
  foreach($orientation in $orientations){
    $name="$prefix-$orientation"
    $port=Join-Path $root "microsoft-$orientation.pdf"
    if(Test-Path -LiteralPath $port){throw "Existing evidence file: $port"}
    Add-PrinterPort -Name $port
    Add-Printer -Name $name -DriverName $driver -PortName $port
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
