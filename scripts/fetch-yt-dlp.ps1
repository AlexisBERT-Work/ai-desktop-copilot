<#
.SYNOPSIS
  Installe yt-dlp epingle, moteur de read_video dans CatDesk.

.DESCRIPTION
  CatDesk n'installe jamais yt-dlp tout seul : c'est toi qui lances ce script.

    1. telecharge yt-dlp.exe de la release epinglee
       (github.com/yt-dlp/yt-dlp, licence Unlicense ; l'exe embarque des
       composants sous d'autres licences, voir THIRD_PARTY_LICENSES.txt) ;
    2. verifie son SHA-256 contre la valeur ci-dessous, la meme que
       YTDLP_PINNED dans packages/agent-runtime/src/media/videoTranscript.ts
       (un test verifie qu'elles concordent) ;
    3. le pose dans %LOCALAPPDATA%\nd-yt-dlp\yt-dlp.exe, ou l'agent le
       cherche (ou ailleurs, via la variable CATDESK_YTDLP).

  CatDesk ne s'en sert que pour lire les sous-titres et la fiche d'une
  video : aucun media n'est telecharge.

  Rien n'est installe si l'empreinte ne correspond pas.

.PARAMETER Dest
  Dossier de destination.

.EXAMPLE
  powershell -File scripts/fetch-yt-dlp.ps1
#>
[CmdletBinding()]
param(
  [string]$Dest = (Join-Path $env:LOCALAPPDATA 'nd-yt-dlp')
)

# Fichier en ASCII : PowerShell 5.1 lit un .ps1 sans BOM en cp1252.
$ErrorActionPreference = 'Stop'

$Version = '2026.11.23'
$Sha256 = '622ed48023cac1daa52a3bf3a6ac38f03514de214b5f0fa069389fd0f6d17e5c'
$Asset = 'yt-dlp.exe'
$Url = "https://github.com/yt-dlp/yt-dlp/releases/download/$Version/$Asset"

New-Item -ItemType Directory -Force -Path $Dest | Out-Null
$target = Join-Path $Dest 'yt-dlp.exe'
$partial = Join-Path $Dest "$Asset.part"

Write-Host "fetch   yt-dlp $Version"
# curl.exe (Windows 10+) : suit les redirections GitHub, echoue sur une erreur HTTP.
& curl.exe -sSfL -o $partial $Url
if ($LASTEXITCODE -ne 0) {
  if (Test-Path $partial) { Remove-Item -Force $partial }
  throw "telechargement echoue : $Url"
}

$actual = (Get-FileHash -Algorithm SHA256 -Path $partial).Hash.ToLowerInvariant()
if ($actual -ne $Sha256) {
  Remove-Item -Force $partial
  throw "empreinte inattendue : $actual (attendu $Sha256). Rien n'est installe."
}

Move-Item -Force $partial $target
Write-Host "ok      $target (SHA-256 verifie)"
