@echo off
chcp 65001 >nul
setlocal
set SEGUNDOS=45
set PASTA_ORIGEM=audios
set PASTA_DESTINO=audios-cortados
set /a INICIO_FADE=%SEGUNDOS%-2

where ffmpeg >nul 2>nul
if errorlevel 1 (
  echo O ffmpeg nao esta instalado. Instale em https://ffmpeg.org e tente de novo.
  pause
  exit /b 1
)

if not exist "%PASTA_DESTINO%" mkdir "%PASTA_DESTINO%"
for %%f in ("%PASTA_ORIGEM%\*.mp3") do (
  echo Cortando %%~nxf ...
  ffmpeg -y -loglevel error -i "%%f" -t %SEGUNDOS% -vn -map_metadata -1 -c:a libmp3lame -b:a 128k -af "afade=t=out:st=%INICIO_FADE%:d=2" "%PASTA_DESTINO%\%%~nxf"
)

echo.
echo Pronto! Os arquivos cortados estao na pasta %PASTA_DESTINO%
pause
