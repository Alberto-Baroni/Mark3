$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
Set-Location "$PSScriptRoot/.."
Invoke-WebRequest https://github.com/jgm/pandoc/releases/download/3.15/pandoc-3.15-windows-x86_64.zip -OutFile tools/pandoc.zip
if ((Get-FileHash tools/pandoc.zip).Hash -ne 'e2a4ef90759932b574f4e4afcf624b7f8b9b14cbba8744e86266a9096d351247'){throw 'Archivio Pandoc non valido'}
Expand-Archive tools/pandoc.zip tools -Force
& ./tools/pandoc-3.15/pandoc.exe --version
