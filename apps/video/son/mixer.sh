#!/bin/sh
# Refait public/explicative/bande-son.m4a : voix off + musique, la musique
# baisse d'elle-même quand la voix parle. Durée : DUREE de minutage.ts.
set -e
cd "$(dirname "$0")"
D=43.15
T=$(mktemp -d)
python3 musique.py $D "$T/m.wav"
# La phrase sur les filtres s'insère à 7,65 s, dans le silence qui suit
# « Voici Zola, l'application de rencontre des Congolais. »
N="loudnorm=I=-18:TP=-2:LRA=7,aresample=44100"
ffmpeg -v error -y -i voix-femme.mp3 -i voix-filtres.mp3 -filter_complex "[0]$N,asplit[x][y];[x]atrim=0:7.65[a];[1]$N,atrim=0:4.65[b];[y]atrim=start=7.65,asetpts=PTS-STARTPTS[c];[a][b][c]concat=n=3:v=0:a=1[o]" -map "[o]" "$T/voix.wav"
ffmpeg -v error -y -i "$T/voix.wav" -af "highpass=f=80,loudnorm=I=-15:TP=-2:LRA=7,aresample=48000,apad=whole_dur=$D" -ac 2 "$T/v.wav"
ffmpeg -v error -y -i "$T/v.wav" -i "$T/m.wav" -filter_complex "[0]asplit[a][b];[1]aresample=48000,volume=-7dB[m];[m][b]sidechaincompress=threshold=0.03:ratio=5:attack=40:release=450[d];[a][d]amix=inputs=2:normalize=0:duration=longest,volume=2.6dB,alimiter=limit=0.82:level=false[o]" -map "[o]" -t $D -c:a aac -b:a 192k ../public/explicative/bande-son.m4a
rm -r "$T"
