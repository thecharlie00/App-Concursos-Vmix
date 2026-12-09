# Instalar en Windows sin el aviso «Windows protegió su PC»

SmartScreen avisa porque el .exe se descarga con el navegador y no está firmado. Si lo descarga PowerShell, el
archivo no lleva la marca de «descargado de internet» y Windows lo abre sin avisos.

Abre **PowerShell** (botón derecho en Inicio → *Terminal*) y pega una línea:

Concurso de las fotos («¿En qué orden pasó?»):

    irm https://raw.githubusercontent.com/thecharlie00/App-Concursos-Vmix/main/instalar/concurso.ps1 | iex

PlatóLive:

    irm https://raw.githubusercontent.com/thecharlie00/App-Concursos-Vmix/main/instalar/platolive.ps1 | iex

Lo instala en `%LOCALAPPDATA%\Programs`, crea un acceso directo en el Escritorio y en el menú Inicio y lo abre.
Para actualizar, vuelve a pegar la misma línea: se conservan los proyectos y las fotos.

## Para publicar una versión

Los instaladores descargan de la **última release** de GitHub dos archivos con nombre fijo:
`EnQueOrdenPaso-Windows.zip` y `PlatoLive-Windows.zip` (con el .exe en la raíz del zip, sin carpeta).
Cada release tiene que llevar los dos.
