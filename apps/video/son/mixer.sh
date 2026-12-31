#!/bin/sh
# Refait public/explicative/bande-son.m4a : voix off + musique, la musique
# baisse d'elle-même quand la voix parle. Durée : DUREE de minutage.ts.
set -e
cd "$(dirname "$0")"
D=38.5
T=$(mktemp -d)
python3 musique.py $D "$T/m.wav"
ffmpeg -v error -y -i voix-femme.mp3 -af "highpass=f=80,loudnorm=I=-15:TP=-2:LRA=7,aresample=48000,apad=whole_dur=$D" -ac 2 "$T/v.wav"
ffmpeg -v error -y -i "$T/v.wav" -i "$T/m.wav" -filter_complex "[0]asplit[a][b];[1]aresample=48000,volume=-7dB[m];[m][b]sidechaincompress=threshold=0.03:ratio=5:attack=40:release=450[d];[a][d]amix=inputs=2:normalize=0:duration=longest,volume=2.6dB,alimiter=limit=0.82:level=false[o]" -map "[o]" -t $D -c:a aac -b:a 192k ../public/explicative/bande-son.m4a
rm -r "$T"
