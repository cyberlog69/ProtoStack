<#
.SYNOPSIS
  SSH helper for the ProtoStack Oracle VM.

.DESCRIPTION
  Calls the OpenSSH client installed on this machine. Connection details come
  from parameters, environment variables or a local gitignored config file.
  The private key stays on this machine and is only passed to ssh/scp.

  Actions:
    connect   Open an interactive SSH shell (default).
    run       Run a remote command: run "podman ps"
    upload    Copy a local file or folder: upload .\file.txt /home/ubuntu/
    download  Copy a remote path: download /home/ubuntu/file.txt .\file.txt
    setup     Prompt for connection details and save the local config.
    help      Show usage.

  Environment variables: ORACLE_VM_HOST, ORACLE_VM_USER, ORACLE_VM_KEY,
  ORACLE_VM_PORT, ORACLE_VM_CONFIG.
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [string]$Action = 'connect',

  [Parameter(Position = 1)]
  [string]$First,

  [Parameter(Position = 2)]
  [string]$Second,

  [string]$VmHost,
  [string]$User,
  [string]$KeyPath,
  [int]$Port = 0,
  [string]$ConfigPath,
  [switch]$Recursive,
  [switch]$Force,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$DefaultConfigPath = Join-Path $PSScriptRoot 'oracle-vm.config.json'

trap {
  Write-Host "oracle-vm: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}

function Show-Usage {
  Write-Host @'
Oracle VM SSH helper

Usage:
  npm run vm [action ...]                  # in the ProtoStack repo
  .\vm.cmd [action ...]                    # Windows wrapper (if present)
  .\oracle-vm.ps1 [action ...]             # PowerShell directly
  npm run vm -- setup
  npm run vm -- run "podman ps"
  npm run vm -- upload .\local.txt /home/ubuntu/local.txt
  npm run vm -- download /home/ubuntu/local.txt .\local.txt
  npm run vm -- connect -DryRun

Actions:
  connect             Interactive SSH shell (default).
  run "<command>"     Run a command on the VM.
  upload <local> <remote>   Copy a local file or folder to the VM.
  download <remote> <local> Copy a remote file or folder to this machine.
  setup               Prompt for connection details and save the local config.
  help                Show this text.

Options:
  -VmHost <name>      Public IP or hostname. Overrides ORACLE_VM_HOST and config.
  -User <name>        SSH user. Defaults to ubuntu.
  -KeyPath <path>     Private key file. Overrides ORACLE_VM_KEY and config.
  -Port <number>      SSH port. Defaults to 22.
  -ConfigPath <path>  Config file. Defaults to oracle-vm.config.json next to this script.
  -Recursive          Copy folders with upload/download.
  -DryRun             Print the ssh/scp command without running it.

Lookup order: parameters, environment variables, config file, defaults.
Local config is gitignored. Keep private keys outside the repository,
for example in %USERPROFILE%\.ssh\.
'@
}

function Resolve-UserPath {
  param([Parameter(Mandatory = $true)][string]$Value)

  if ([string]::IsNullOrWhiteSpace($Value)) {
    throw 'A file path is required.'
  }

  $expanded = [Environment]::ExpandEnvironmentVariables($Value.Trim())
  if ($expanded -eq '~') {
    $expanded = $HOME
  } elseif ($expanded.StartsWith('~/') -or $expanded.StartsWith('~\')) {
    $expanded = Join-Path $HOME $expanded.Substring(2)
  }

  try {
    return [IO.Path]::GetFullPath($expanded)
  } catch {
    throw "Invalid path '$Value': $($_.Exception.Message)"
  }
}

function Get-EnvValue {
  param([Parameter(Mandatory = $true)][string]$Name)

  $value = [Environment]::GetEnvironmentVariable($Name, 'Process')
  if ([string]::IsNullOrWhiteSpace($value)) {
    return $null
  }
  return $value.Trim()
}

function Get-ConfigValue {
  param($Config, [Parameter(Mandatory = $true)][string]$Name)

  if ($null -eq $Config) {
    return $null
  }

  foreach ($property in $Config.PSObject.Properties) {
    if ($property.Name -ieq $Name) {
      return $property.Value
    }
  }
  return $null
}

function Read-VmConfig {
  param([Parameter(Mandatory = $true)][string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    return $null
  }

  try {
    $raw = Get-Content -LiteralPath $Path -Raw -ErrorAction Stop
  } catch {
    throw "Could not read config '$Path': $($_.Exception.Message)"
  }

  if ([string]::IsNullOrWhiteSpace($raw)) {
    throw "Config file '$Path' is empty. Run setup to recreate it."
  }

  try {
    $parsed = $raw | ConvertFrom-Json -ErrorAction Stop
  } catch {
    throw "Config file '$Path' is not valid JSON."
  }

  if ($null -eq $parsed -or $parsed -is [System.Array] -or $parsed -is [string] -or $parsed -is [ValueType]) {
    throw "Config file '$Path' must contain a JSON object with host, user, port and keyPath."
  }

  return $parsed
}

function Get-RepoRelativePath {
  param([Parameter(Mandatory = $true)][string]$FullPath)

  if ([string]::IsNullOrWhiteSpace($GitRoot)) {
    return $null
  }

  $root = [IO.Path]::GetFullPath($GitRoot).TrimEnd([char[]]@('\', '/'))
  $prefix = $root + [IO.Path]::DirectorySeparatorChar
  $normalized = [IO.Path]::GetFullPath($FullPath)

  if ($normalized.Equals($root, [StringComparison]::OrdinalIgnoreCase)) {
    return ''
  }

  if ($normalized.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
    return ($normalized.Substring($prefix.Length) -replace '\\', '/')
  }

  return $null
}

function Get-GitCommand {
  $git = Get-Command git -ErrorAction SilentlyContinue
  if ($null -eq $git) {
    return $null
  }
  return $git.Source
}

function Get-GitRoot {
  $git = Get-GitCommand
  if ($null -eq $git) {
    return $null
  }

  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & $git -C $RepoRoot rev-parse --show-toplevel 2>$null
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }

  if ($code -ne 0) {
    return $null
  }
  $root = ($output | Out-String).Trim()
  if ([string]::IsNullOrWhiteSpace($root)) {
    return $null
  }
  try {
    return [IO.Path]::GetFullPath($root)
  } catch {
    return $null
  }
}

function Invoke-Git {
  param([Parameter(Mandatory = $true)][string[]]$Arguments)

  $git = Get-GitCommand
  if ($null -eq $git -or [string]::IsNullOrWhiteSpace($GitRoot)) {
    return $null
  }

  # Windows PowerShell 5.1 turns native stderr into a terminating error when
  # ErrorActionPreference is Stop. git writes to stderr for normal "not found"
  # answers here, so quiet it for the duration of the call.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & $git -C $GitRoot @Arguments 2>$null
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }

  return [pscustomobject]@{
    ExitCode = $code
    Output   = @($output)
  }
}

function Test-GitIgnored {
  param([Parameter(Mandatory = $true)][string]$RelativePath)

  $result = Invoke-Git @('check-ignore', '-q', '--', $RelativePath)
  if ($null -eq $result) {
    return $null
  }
  if ($result.ExitCode -eq 0) { return $true }
  if ($result.ExitCode -eq 1) { return $false }
  return $null
}

function Assert-KeyLocationSafe {
  param([Parameter(Mandatory = $true)][string]$FullKeyPath)

  $relative = Get-RepoRelativePath $FullKeyPath
  if ($null -eq $relative) {
    return
  }
  if ($relative -eq '') {
    throw 'The private key path points at the repository root, not a key file.'
  }

  if ($null -eq (Get-GitCommand)) {
    Write-Warning "The private key is inside the repository ('$relative') and git is not available to check whether it is ignored. Move the key to $HOME\.ssh."
    return
  }

  $tracked = Invoke-Git @('ls-files', '--error-unmatch', '--', $relative)
  if ($null -ne $tracked -and $tracked.ExitCode -eq 0) {
    throw "Private key '$relative' is tracked by git. Remove it from the index with 'git rm --cached -- $relative', move it outside the repository, and rotate it in Oracle Cloud if it was ever pushed."
  }

  $ignored = Test-GitIgnored $relative
  if ($ignored -eq $false) {
    throw "Private key '$relative' is inside the repository and not ignored by .gitignore. Move it outside the repository, for example to $HOME\.ssh."
  }
  if ($ignored -eq $null) {
    Write-Warning "Could not verify whether '$relative' is ignored by git."
  }

  $historyResult = Invoke-Git @('log', '--all', '--format=%H', '-n', '1', '--', $relative)
  $history = ''
  if ($null -ne $historyResult) {
    $history = ($historyResult.Output -join "`n").Trim()
  }
  if ($history) {
    Write-Warning "The key path '$relative' appears in git history. Treat that key as exposed, rotate it in Oracle Cloud, and use the new key."
  }

  Write-Warning "The private key is inside the repository working tree ('$relative'). It is ignored, but moving it to $HOME\.ssh is safer because zips, backups and 'git add -f' can still leak it."
}

function Assert-VmHost {
  param([string]$Value)

  if ([string]::IsNullOrWhiteSpace($Value)) {
    throw "No VM host configured. Run setup first (npm run vm -- setup, or .\oracle-vm.ps1 setup when copied out of the repo), or set ORACLE_VM_HOST / -VmHost."
  }

  $trimmed = $Value.Trim()
  if ($trimmed -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*$') {
    throw "VM host '$trimmed' is not a valid hostname or IPv4 address."
  }
  return $trimmed
}

function Assert-VmUser {
  param([string]$Value)

  if ([string]::IsNullOrWhiteSpace($Value)) {
    return 'ubuntu'
  }

  $trimmed = $Value.Trim()
  if ($trimmed -notmatch '^[A-Za-z0-9_][A-Za-z0-9._-]*$') {
    throw "SSH user '$trimmed' contains unsupported characters."
  }
  return $trimmed
}

function Convert-VmPort {
  param($Value)

  if ($null -eq $Value -or [string]::IsNullOrWhiteSpace([string]$Value)) {
    return 22
  }

  $text = ([string]$Value).Trim()
  $number = 0
  if ($text -notmatch '^\d{1,5}$' -or -not [int]::TryParse($text, [ref]$number) -or $number -lt 1 -or $number -gt 65535) {
    throw "SSH port '$text' must be an integer from 1 to 65535."
  }
  return $number
}

function Resolve-ConfigFile {
  param([string]$Value)

  if (-not [string]::IsNullOrWhiteSpace($Value)) {
    return Resolve-UserPath $Value
  }
  return $DefaultConfigPath
}

function Warn-UnignoredConfig {
  param([Parameter(Mandatory = $true)][string]$Path)

  $relative = Get-RepoRelativePath $Path
  if ($null -eq $relative -or $relative -eq '') {
    return
  }

  $ignored = Test-GitIgnored $relative
  if ($ignored -eq $false) {
    Write-Warning "Config file '$relative' is inside the repository and not ignored by .gitignore. Move it or add an ignore rule so host details are not committed."
  }
}

function Read-SetupValue {
  param([string]$Label, [string]$DefaultValue)

  if (-not [string]::IsNullOrWhiteSpace($DefaultValue)) {
    $entered = Read-Host "$Label [$DefaultValue]"
  } else {
    $entered = Read-Host $Label
  }

  if ($null -eq $entered) {
    $entered = ''
  }
  $entered = $entered.Trim()
  if ([string]::IsNullOrWhiteSpace($entered)) {
    return $DefaultValue
  }
  return $entered
}

function Invoke-VmSetup {
  param(
    [Parameter(Mandatory = $true)][string]$ConfigFile,
    [bool]$HostBound,
    [bool]$UserBound,
    [bool]$PortBound,
    [bool]$KeyBound
  )

  $existing = $null
  if (Test-Path -LiteralPath $ConfigFile) {
    if (-not $Force) {
      $answer = Read-Host "Overwrite existing config '$ConfigFile'? [y/N]"
      if ($answer -notmatch '^\s*y(es)?\s*$') {
        Write-Host 'Setup cancelled.'
        exit 1
      }
    }
    try {
      $existing = Read-VmConfig $ConfigFile
    } catch {
      Write-Warning $_.Exception.Message
    }
  }

  Write-Host 'Oracle VM SSH setup'
  Write-Host 'The private key stays where it is; this only saves its path.'
  Write-Host ''

  $envHost = Get-EnvValue 'ORACLE_VM_HOST'
  $envUser = Get-EnvValue 'ORACLE_VM_USER'
  $envKey = Get-EnvValue 'ORACLE_VM_KEY'
  $envPort = Get-EnvValue 'ORACLE_VM_PORT'

  $existingHost = [string](Get-ConfigValue $existing 'host')
  $existingUser = [string](Get-ConfigValue $existing 'user')
  $existingKey = [string](Get-ConfigValue $existing 'keyPath')
  $existingPort = [string](Get-ConfigValue $existing 'port')

  $defaultHost = if ($envHost) { $envHost } elseif ($existingHost) { $existingHost } else { '' }
  $defaultUser = if ($envUser) { $envUser } elseif ($existingUser) { $existingUser } else { 'ubuntu' }
  $defaultKey = if ($envKey) { $envKey } elseif ($existingKey) { $existingKey } else { '' }
  $defaultPort = if ($envPort) { $envPort } elseif ($existingPort) { $existingPort } else { '22' }

  if ($HostBound -and -not [string]::IsNullOrWhiteSpace($VmHost)) {
    $hostInput = $VmHost.Trim()
  } else {
    $hostInput = Read-SetupValue 'VM public IP or hostname' $defaultHost
  }

  if ($UserBound -and -not [string]::IsNullOrWhiteSpace($User)) {
    $userInput = $User.Trim()
  } else {
    $userInput = Read-SetupValue 'SSH user' $defaultUser
  }

  if ($PortBound) {
    $portInput = $Port
  } else {
    $portInput = Read-SetupValue 'SSH port' $defaultPort
  }

  if ($KeyBound -and -not [string]::IsNullOrWhiteSpace($KeyPath)) {
    $keyInput = $KeyPath.Trim()
  } else {
    $keyInput = Read-SetupValue 'Private key path (for example ~/.ssh/oracle_vm.key)' $defaultKey
  }

  if ([string]::IsNullOrWhiteSpace($keyInput)) {
    throw 'A private key path is required. Point to the key Oracle Cloud gave you, outside the repository.'
  }

  $hostValue = Assert-VmHost $hostInput
  $userValue = Assert-VmUser $userInput
  $portValue = Convert-VmPort $portInput
  $keyFull = Resolve-UserPath $keyInput

  if (-not (Test-Path -LiteralPath $keyFull -PathType Leaf)) {
    throw "Private key not found at '$keyFull'. Check the path and try setup again."
  }

  Assert-KeyLocationSafe $keyFull
  Warn-UnignoredConfig $ConfigFile

  $config = [ordered]@{
    host    = $hostValue
    user    = $userValue
    port    = $portValue
    keyPath = $keyFull
  }
  $json = ($config | ConvertTo-Json) + [Environment]::NewLine

  $configDir = Split-Path -Parent $ConfigFile
  if (-not [string]::IsNullOrWhiteSpace($configDir) -and -not (Test-Path -LiteralPath $configDir)) {
    [void][IO.Directory]::CreateDirectory($configDir)
  }

  try {
    [IO.File]::WriteAllText($ConfigFile, $json, (New-Object System.Text.UTF8Encoding($false)))
  } catch {
    throw "Could not write config '$ConfigFile': $($_.Exception.Message)"
  }

  Write-Host ''
  Write-Host "Saved $ConfigFile"
  Write-Host "Next: npm run vm -- run `"hostname`""
}

function Format-NativeCommand {
  param(
    [Parameter(Mandatory = $true)][string]$Exe,
    [Parameter(Mandatory = $true)][string[]]$Arguments
  )

  $parts = @($Exe)
  foreach ($argument in $Arguments) {
    $text = [string]$argument
    if ($text -match "[\s']") {
      $parts += "'" + ($text -replace "'", "''") + "'"
    } else {
      $parts += $text
    }
  }
  return ($parts -join ' ')
}

function Invoke-Native {
  param(
    [Parameter(Mandatory = $true)][string]$Exe,
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [Parameter(Mandatory = $true)][string]$DisplayExe
  )

  if ($DryRun) {
    Write-Host (Format-NativeCommand $DisplayExe $Arguments)
    return
  }

  # ssh and scp write notices to stderr; do not let those become terminating
  # errors under ErrorActionPreference Stop. The exit code is the real result.
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & $Exe @Arguments
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
  exit $code
}

# ---- Main ----

$GitRoot = Get-GitRoot
$ConfigParam = $null
if ($PSBoundParameters.ContainsKey('ConfigPath') -and -not [string]::IsNullOrWhiteSpace($ConfigPath)) {
  $ConfigParam = $ConfigPath
} else {
  $ConfigParam = Get-EnvValue 'ORACLE_VM_CONFIG'
}
$ConfigFile = Resolve-ConfigFile $ConfigParam

$ActionName = 'connect'
if (-not [string]::IsNullOrWhiteSpace($Action)) {
  $ActionName = $Action.Trim().ToLowerInvariant()
}

if ($ActionName -eq 'help' -or $ActionName -eq '-h' -or $ActionName -eq '--help') {
  Show-Usage
  exit 0
}

if ($ActionName -eq 'setup') {
  Invoke-VmSetup `
    -ConfigFile $ConfigFile `
    -HostBound ($PSBoundParameters.ContainsKey('VmHost')) `
    -UserBound ($PSBoundParameters.ContainsKey('User')) `
    -PortBound ($PSBoundParameters.ContainsKey('Port')) `
    -KeyBound ($PSBoundParameters.ContainsKey('KeyPath'))
  exit 0
}

$FileConfig = $null
$ConfigRelative = Get-RepoRelativePath $ConfigFile
if ($null -ne $ConfigRelative -and $ConfigRelative -ne '') {
  Warn-UnignoredConfig $ConfigFile
}
$FileConfig = Read-VmConfig $ConfigFile

$EffectiveHost = $null
if ($PSBoundParameters.ContainsKey('VmHost') -and -not [string]::IsNullOrWhiteSpace($VmHost)) {
  $EffectiveHost = $VmHost
}
if ([string]::IsNullOrWhiteSpace($EffectiveHost)) { $EffectiveHost = Get-EnvValue 'ORACLE_VM_HOST' }
if ([string]::IsNullOrWhiteSpace($EffectiveHost)) { $EffectiveHost = [string](Get-ConfigValue $FileConfig 'host') }

$EffectiveUser = $null
if ($PSBoundParameters.ContainsKey('User') -and -not [string]::IsNullOrWhiteSpace($User)) {
  $EffectiveUser = $User
}
if ([string]::IsNullOrWhiteSpace($EffectiveUser)) { $EffectiveUser = Get-EnvValue 'ORACLE_VM_USER' }
if ([string]::IsNullOrWhiteSpace($EffectiveUser)) { $EffectiveUser = [string](Get-ConfigValue $FileConfig 'user') }

$EffectiveKey = $null
if ($PSBoundParameters.ContainsKey('KeyPath') -and -not [string]::IsNullOrWhiteSpace($KeyPath)) {
  $EffectiveKey = $KeyPath
}
if ([string]::IsNullOrWhiteSpace($EffectiveKey)) { $EffectiveKey = Get-EnvValue 'ORACLE_VM_KEY' }
if ([string]::IsNullOrWhiteSpace($EffectiveKey)) { $EffectiveKey = [string](Get-ConfigValue $FileConfig 'keyPath') }

$EffectivePort = $null
if ($PSBoundParameters.ContainsKey('Port')) {
  $EffectivePort = $Port
}
if ([string]::IsNullOrWhiteSpace([string]$EffectivePort)) { $EffectivePort = Get-EnvValue 'ORACLE_VM_PORT' }
if ([string]::IsNullOrWhiteSpace([string]$EffectivePort)) { $EffectivePort = Get-ConfigValue $FileConfig 'port' }

$HostValue = Assert-VmHost $EffectiveHost
$UserValue = Assert-VmUser $EffectiveUser
$PortValue = Convert-VmPort $EffectivePort

if ([string]::IsNullOrWhiteSpace($EffectiveKey)) {
  throw "No private key configured. Run setup first (npm run vm -- setup, or .\oracle-vm.ps1 setup), or set ORACLE_VM_KEY / -KeyPath."
}
$KeyFull = Resolve-UserPath $EffectiveKey
if (-not (Test-Path -LiteralPath $KeyFull -PathType Leaf)) {
  throw "Private key not found at '$KeyFull'. Set keyPath in $ConfigFile, ORACLE_VM_KEY or -KeyPath."
}
Assert-KeyLocationSafe $KeyFull

$Destination = "$UserValue@$HostValue"
$SshOptions = @(
  '-i', $KeyFull,
  '-p', "$PortValue",
  '-o', 'IdentitiesOnly=yes',
  '-o', 'StrictHostKeyChecking=accept-new'
)
$ScpOptions = @(
  '-i', $KeyFull,
  '-P', "$PortValue",
  '-o', 'IdentitiesOnly=yes',
  '-o', 'StrictHostKeyChecking=accept-new'
)

$SshCommand = Get-Command ssh -ErrorAction SilentlyContinue
$ScpCommand = Get-Command scp -ErrorAction SilentlyContinue

switch ($ActionName) {
  'connect' {
    if ($null -eq $SshCommand) { throw 'OpenSSH ssh was not found on PATH. Install the Windows OpenSSH Client optional feature.' }
    Invoke-Native -Exe $SshCommand.Source -Arguments ($SshOptions + @($Destination)) -DisplayExe 'ssh'
  }
  'ssh' {
    if ($null -eq $SshCommand) { throw 'OpenSSH ssh was not found on PATH. Install the Windows OpenSSH Client optional feature.' }
    Invoke-Native -Exe $SshCommand.Source -Arguments ($SshOptions + @($Destination)) -DisplayExe 'ssh'
  }
  'run' {
    if ([string]::IsNullOrWhiteSpace($First)) {
      throw 'Run needs a remote command, for example: run "podman ps"'
    }
    if ($null -eq $SshCommand) { throw 'OpenSSH ssh was not found on PATH. Install the Windows OpenSSH Client optional feature.' }
    Invoke-Native -Exe $SshCommand.Source -Arguments ($SshOptions + @($Destination, $First)) -DisplayExe 'ssh'
  }
  'upload' {
    if ([string]::IsNullOrWhiteSpace($First) -or [string]::IsNullOrWhiteSpace($Second)) {
      throw 'Upload needs a local path and a remote path, for example: upload .\file.txt /home/ubuntu/file.txt'
    }
    if ($null -eq $ScpCommand) { throw 'OpenSSH scp was not found on PATH. Install the Windows OpenSSH Client optional feature.' }

    $LocalFull = Resolve-UserPath $First
    if (-not (Test-Path -LiteralPath $LocalFull)) {
      throw "Local path not found: '$LocalFull'"
    }
    $IsDirectory = (Get-Item -LiteralPath $LocalFull) -is [IO.DirectoryInfo]
    $RemotePath = $Second.Trim()

    $ScpArgs = @($ScpOptions)
    if ($IsDirectory -or $Recursive) {
      $ScpArgs += '-r'
    }
    $ScpArgs += @($LocalFull, "${Destination}:$RemotePath")
    Invoke-Native -Exe $ScpCommand.Source -Arguments $ScpArgs -DisplayExe 'scp'
  }
  'download' {
    if ([string]::IsNullOrWhiteSpace($First) -or [string]::IsNullOrWhiteSpace($Second)) {
      throw 'Download needs a remote path and a local path, for example: download /home/ubuntu/file.txt .\file.txt'
    }
    if ($null -eq $ScpCommand) { throw 'OpenSSH scp was not found on PATH. Install the Windows OpenSSH Client optional feature.' }

    $RemotePath = $First.Trim()
    $LocalFull = Resolve-UserPath $Second

    $ScpArgs = @($ScpOptions)
    if ($Recursive) {
      $ScpArgs += '-r'
    }
    $ScpArgs += @("${Destination}:$RemotePath", $LocalFull)
    Invoke-Native -Exe $ScpCommand.Source -Arguments $ScpArgs -DisplayExe 'scp'
  }
  default {
    throw "Unknown action '$Action'. Run 'npm run vm -- help' for usage."
  }
}
