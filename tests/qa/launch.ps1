param(
  [Parameter(Mandatory=$true)][string]$Editor,
  [Parameter(Mandatory=$true)][string]$Profile,
  [Parameter(Mandatory=$true)][string]$Extensions,
  [Parameter(Mandatory=$true)][string]$Workspace,
  [Parameter(Mandatory=$true)][string]$Probe,
  [Parameter(Mandatory=$true)][string]$Report,
  [string]$Development = '',
  [switch]$Restricted,
  [switch]$NoShell,
  [switch]$NoProjectExtension
)
$previousElectron = $env:ELECTRON_RUN_AS_NODE
try {
  $env:ELECTRON_RUN_AS_NODE = $null
  $env:SIY_RESULTS = $Report
  $arguments = @("--user-data-dir=$Profile", "--extensions-dir=$Extensions",
    "--extensionTestsPath=$Probe", '--skip-welcome', '--skip-release-notes', '--disable-updates')
  if ($Development) { $arguments += "--extensionDevelopmentPath=$Development" }
  if (!$Restricted) { $arguments += '--disable-workspace-trust' }
  if ($NoShell) { $arguments += '--disable-extension'; $arguments += 'vscode.shellscript' }
  if ($NoProjectExtension) {
    $arguments += '--disable-extension'; $arguments += 'undefined_publisher.shell-in-yaml'
    $arguments += '--disable-extension'; $arguments += 'IliaKustov.shell-in-yaml'
  }
  $arguments += $Workspace
  $process = Start-Process -FilePath $Editor -ArgumentList ($arguments | ForEach-Object { '"' + $_ + '"' }) -WindowStyle Hidden -PassThru
  $process.WaitForExit()
  if ($process.ExitCode -ne 0) { throw "VS Code exited with $($process.ExitCode)" }
  if (!(Test-Path -LiteralPath $Report)) { throw "Missing report $Report" }
} finally {
  $env:ELECTRON_RUN_AS_NODE = $previousElectron
}
