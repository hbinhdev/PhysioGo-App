param(
  [Parameter(Mandatory=$true)]
  [string]$ProjectPath
)

$ErrorActionPreference = "Stop"
$source = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = (Resolve-Path $ProjectPath).Path

Write-Host "Installing Antigravity Frontend Design Engineer into: $target" -ForegroundColor Cyan

$sourceAgents = Join-Path $source "AGENTS.md"
$targetAgents = Join-Path $target "AGENTS.md"

if (Test-Path $targetAgents) {
  Write-Warning "AGENTS.md already exists. Not overwriting it. Merge the package AGENTS.md manually."
} else {
  Copy-Item $sourceAgents $targetAgents
}

$sourceRules = Join-Path $source ".agents\rules"
$sourceSkills = Join-Path $source ".agents\skills"
$targetAgentsDir = Join-Path $target ".agents"

New-Item -ItemType Directory -Force -Path (Join-Path $targetAgentsDir "rules") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $targetAgentsDir "skills") | Out-Null

Get-ChildItem $sourceRules -Filter "*.md" | ForEach-Object {
  $dest = Join-Path (Join-Path $targetAgentsDir "rules") $_.Name
  if (Test-Path $dest) {
    Write-Warning "Rule already exists, skipped: $($_.Name)"
  } else {
    Copy-Item $_.FullName $dest
  }
}

Get-ChildItem $sourceSkills -Directory | ForEach-Object {
  $dest = Join-Path (Join-Path $targetAgentsDir "skills") $_.Name
  if (Test-Path $dest) {
    Write-Warning "Skill already exists, skipped: $($_.Name)"
  } else {
    Copy-Item $_.FullName $dest -Recurse
  }
}

Write-Host ""
Write-Host "Installation complete." -ForegroundColor Green
Write-Host "Open the project in Antigravity, then inspect Customizations > Rules and Skills."
Write-Host "If AGENTS.md already existed, merge its content manually."
