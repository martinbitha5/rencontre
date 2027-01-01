#!/bin/sh
# Refait public/nouvelan/bande-son.m4a : musique, feux d'artifice et trois
# phrases reprises de voix-femme.mp3 (« début fin instant », en secondes).
set -e
cd "$(dirname "$0")"
D=31.2
T=$(mktemp -d)
python3 musique.py $D "$T/m.wav"
python3 feux.py $D "$T/f.wav"
ffmpeg -nostdin -v error -y -i voix-femme.mp3 -af "highpass=f=80,loudnorm=I=-15:TP=-2:LRA=7,aresample=48000,aformat=channel_layouts=stereo" "$T/src.wav"
n=0; E=""; F=""
while read -r a b t; do
  E="$E[0]atrim=$a:$b,asetpts=PTS-STARTPTS,afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse,adelay=$t:all=1[v$n];"; F="$F[v$n]"; n=$((n + 1))
done <<FIN
7.72 9.98 10685
10.20 12.30 12985
19.90 21.05 15100
30.38 37.15 23280
FIN
ffmpeg -nostdin -v error -y -i "$T/src.wav" -filter_complex "$E${F}amix=inputs=$n:normalize=0,apad=whole_dur=$D[o]" -map "[o]" -t $D "$T/v.wav"
ffmpeg -nostdin -v error -y -i "$T/v.wav" -i "$T/m.wav" -i "$T/f.wav" -filter_complex "[0]asplit[a][b];[1]aresample=48000,volume=-3dB[m];[2]aresample=48000,volume=-3dB[f];[m][f]amix=inputs=2:normalize=0[l];[l][b]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450[d];[a][d]amix=inputs=2:normalize=0:duration=longest,afade=t=out:st=30.2:d=1,volume=2dB,alimiter=limit=0.82:level=false[o]" -map "[o]" -t $D -c:a aac -b:a 192k ../public/nouvelan/bande-son.m4a
rm -r "$T"
