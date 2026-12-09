# Instalador de En que orden paso (concurso de fotos) para Windows, sin avisos de SmartScreen.
# Uso (PowerShell):  irm https://raw.githubusercontent.com/thecharlie00/App-Concursos-Vmix/main/instalar/concurso.ps1 | iex
# Descarga el programa con PowerShell (sin la marca de "descargado de internet"), lo deja en
# %LOCALAPPDATA%\Programs\EnQueOrdenPaso, crea accesos directos en el Escritorio y el menu Inicio y lo abre.
# Volver a ejecutarlo actualiza el programa y conserva los datos.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
$app  = 'EnQueOrdenPaso'
$url  = 'https://github.com/thecharlie00/App-Concursos-Vmix/releases/latest/download/EnQueOrdenPaso-Windows.zip'
$dest = Join-Path $env:LOCALAPPDATA "Programs\$app"
$zip  = Join-Path $env:TEMP "$app-instalar.zip"
Write-Host ''
Write-Host "  Instalando En que orden paso (concurso de fotos)..." -ForegroundColor Cyan
Write-Host "  Descargando (unos 30 MB)..."
Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
Get-Process -Name $app -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Expand-Archive -Path $zip -DestinationPath $dest -Force
Remove-Item $zip -Force -ErrorAction SilentlyContinue
Get-ChildItem $dest -Recurse -File | Unblock-File -ErrorAction SilentlyContinue
$exe = Join-Path $dest "$app.exe"
if (-not (Test-Path $exe)) { throw "No encuentro $exe dentro de la descarga." }
$sh = New-Object -ComObject WScript.Shell
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))) {
  try { $l = $sh.CreateShortcut((Join-Path $dir 'En que orden paso.lnk')); $l.TargetPath = $exe; $l.WorkingDirectory = $dest; $l.Save() } catch { }
}
Write-Host "  Listo. Instalado en $dest" -ForegroundColor Green
Write-Host "  Acceso directo 'En que orden paso' en el Escritorio y en el menu Inicio."
Write-Host ''
Start-Process -FilePath $exe -WorkingDirectory $dest
