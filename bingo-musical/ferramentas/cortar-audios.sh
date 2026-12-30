#!/usr/bin/env bash
set -e
SEGUNDOS="${1:-45}"
PASTA_ORIGEM="${2:-audios}"
PASTA_DESTINO="${3:-audios-cortados}"
FADE=2
INICIO_FADE=$((SEGUNDOS - FADE))

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "O ffmpeg não está instalado. Instale em https://ffmpeg.org e tente de novo."
  exit 1
fi

mkdir -p "$PASTA_DESTINO"
for arquivo in "$PASTA_ORIGEM"/*.mp3; do
  nome="$(basename "$arquivo")"
  echo "Cortando $nome ..."
  ffmpeg -y -loglevel error -i "$arquivo" -t "$SEGUNDOS" -vn -map_metadata -1 \
    -c:a libmp3lame -b:a 128k -af "afade=t=out:st=${INICIO_FADE}:d=${FADE}" \
    "$PASTA_DESTINO/$nome"
done

echo "Pronto! Os arquivos cortados estão em: $PASTA_DESTINO"
du -sh "$PASTA_ORIGEM" "$PASTA_DESTINO"
