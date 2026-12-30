# Native messaging host: Chrome sends {"cmd":"update"}; we download the latest
# code from GitHub and copy it over this extension folder.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Repo = 'antor1686/Call-Test-Agent'
$Branch = 'main'

$stdin = [Console]::OpenStandardInput()
$stdout = [Console]::OpenStandardOutput()

function Read-Message {
  $lenBytes = New-Object byte[] 4
  $got = 0
  while ($got -lt 4) {
    $read = $stdin.Read($lenBytes, $got, 4 - $got)
    if ($read -eq 0) {
      if ($got -eq 0) { return $null }
      throw 'Truncated native message header'
    }
    $got += $read
  }
  $len = [BitConverter]::ToInt32($lenBytes, 0)
  if ($len -le 0 -or $len -gt 1048576) { throw 'Invalid native message length' }
  $buf = New-Object byte[] $len
  $got = 0
  while ($got -lt $len) {
    $read = $stdin.Read($buf, $got, $len - $got)
    if ($read -eq 0) { throw 'Truncated native message body' }
    $got += $read
  }
  return [Text.Encoding]::UTF8.GetString($buf) | ConvertFrom-Json
}

function Send-Message($obj) {
  $bytes = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))
  $stdout.Write([BitConverter]::GetBytes($bytes.Length), 0, 4)
  $stdout.Write($bytes, 0, $bytes.Length)
  $stdout.Flush()
}

try {
  $msg = Read-Message
  $extDir = Split-Path $PSScriptRoot -Parent
  if ($msg -and $msg.cmd -eq 'save-mappings') {
    $json = $msg.data | ConvertTo-Json -Depth 10
    [IO.File]::WriteAllText((Join-Path $extDir 'mappings.json'), $json, (New-Object Text.UTF8Encoding $false))
    Send-Message @{ ok = $true }; exit
  }
  if (-not $msg -or $msg.cmd -notin @('ping','update')) { Send-Message @{ ok = $false; error = 'unknown command' }; exit }
  $local = Get-Content (Join-Path $extDir 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($msg.cmd -eq 'ping') {
    Send-Message @{ ok = $true; protocol = 2; version = $local.version }; exit
  }
  if ($msg.current -ne $local.version -or [version]$msg.version -le [version]$local.version) {
    throw 'Installed version changed or requested version is not newer.'
  }
  $tmp = Join-Path $env:TEMP ('cta-update-' + [guid]::NewGuid())
  New-Item -ItemType Directory $tmp | Out-Null
  $zip = Join-Path $tmp 'src.zip'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest "https://codeload.github.com/$Repo/zip/refs/heads/$Branch" -OutFile $zip -UseBasicParsing
  Expand-Archive $zip -DestinationPath $tmp
  $src = Get-ChildItem $tmp -Directory | Select-Object -First 1
  if (-not (Test-Path (Join-Path $src.FullName 'manifest.json'))) { throw 'download has no manifest.json' }

  $candidate = Get-Content (Join-Path $src.FullName 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($candidate.name -ne $local.name -or $candidate.version -ne $msg.version -or $candidate.manifest_version -ne 3) {
    throw 'Downloaded version does not match the checked release.'
  }
  # Keep the helper, Windows registration and repository files intact.
  $files = @('background.js','popup.js','popup.html','itemcast.js','lib.js','mappings.json','manifest.json')
  $backup = Join-Path $tmp 'backup'
  New-Item -ItemType Directory -Path $backup | Out-Null
  foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $src.FullName $file) -PathType Leaf)) { throw "Missing $file" }
    Copy-Item -LiteralPath (Join-Path $extDir $file) -Destination $backup
  }
  try {
    foreach ($file in $files) {
      Copy-Item -LiteralPath (Join-Path $src.FullName $file) -Destination $extDir -Force
    }
  } catch {
    foreach ($file in $files) {
      Copy-Item -LiteralPath (Join-Path $backup $file) -Destination $extDir -Force
    }
    throw
  }
  Send-Message @{ ok = $true; version = $candidate.version }
} catch {
  Send-Message @{ ok = $false; error = $_.Exception.Message }
} finally {
  if ($tmp -and (Split-Path $tmp -Parent) -eq $env:TEMP -and (Split-Path $tmp -Leaf) -match '^(km|cta)-update-[a-f0-9-]{36}$') {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
