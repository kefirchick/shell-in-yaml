param([Parameter(Mandatory=$true)][string]$Root, [switch]$WithoutPerformance)
$repo=$PWD.Path
$launcher=[scriptblock]::Create((Get-Content -Raw -Encoding utf8 "$repo/tests/qa/launch.ps1"))
foreach($name in 'old','rhold','gha','next','rh','stable') {
  $version = if ($name -in @('old','rhold')) {'1.90.2'} else {'1.151.1'}
  $editor = if ($name -in @('next','rh')) {'C:\Program Files\Microsoft VS Code Insiders\Code - Insiders.exe'} else {"$Root/code-$version/Code.exe"}
  & code-insiders.cmd "--user-data-dir=$Root/profile-$name" "--extensions-dir=$Root/ext-$name" --install-extension "$Root/release-0.1.1.vsix" --force | Out-Null
  if ($LASTEXITCODE -ne 0) {throw "Install $name"}
  $env:SIY_PERF = if (!$WithoutPerformance -and $name -eq 'stable') {'1'} else {'0'}
  & $launcher -Editor $editor -Profile "$Root/profile-$name" -Extensions "$Root/ext-$name" -Workspace "$Root/shell-qa-$name/data" -Probe "$repo/tests/qa/probe.js" -Report "$Root/$name.json" -Development "$Root/shell-qa-$name/driver"
  Write-Output "$name passed"
}
