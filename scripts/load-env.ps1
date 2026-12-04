# Loads .env.local into the current PowerShell process without printing values.
# Usage: . .\scripts\load-env.ps1
$envFile = Join-Path $PSScriptRoot "..\.env.local"
if (-not (Test-Path $envFile)) { throw ".env.local not found" }
foreach ($line in Get-Content $envFile -Encoding utf8) {
  if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
  $name, $value = $line -split '=', 2
  $name = $name.Trim()
  $value = $value.Trim().Trim('"').Trim("'")
  if ($name -and $value) { Set-Item -Path "Env:$name" -Value $value }
}
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
