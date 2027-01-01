$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$editor = Get-Command code.cmd,code-insiders.cmd -ErrorAction SilentlyContinue | Select-Object -First 1
if (!$editor) { throw 'VS Code CLI missing from PATH' }
npm.cmd --prefix "$root" run compile
if ($LASTEXITCODE) { throw 'Compilation failed' }
$profileDir = Join-Path $env:TEMP "shell-in-yaml-$([guid]::NewGuid())"
Write-Host "Temporary profile: $profileDir"
& $editor.Source --new-window --user-data-dir "$profileDir/user" --extensions-dir "$profileDir/extensions" --extensionDevelopmentPath="$root" "$PSScriptRoot/samples" "$PSScriptRoot/samples/01-boundaries.yaml"
if ($LASTEXITCODE) { throw 'VS Code failed to start' }
