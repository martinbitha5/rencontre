#!/bin/sh
# Refait public/explicative/bande-son.m4a : voix off + musique, la musique
# baisse d'elle-même quand la voix parle. Durée : DUREE de minutage.ts.
set -e
cd "$(dirname "$0")"
D=59
T=$(mktemp -d)
python3 musique.py $D "$T/m.wav"
# Montage de la voix : les phrases ajoutées s'insèrent dans les silences de
# voix-femme.mp3. « fichier début fin silence ajouté gain », secondes et dB.
N="loudnorm=I=-18:TP=-2:LRA=7,aresample=44100,aformat=channel_layouts=mono"
for f in femme filtres suite; do ffmpeg -nostdin -v error -y -i voix-$f.mp3 -af "$N" "$T/$f.wav"; done
n=10
while read -r f a b s g; do
  ffmpeg -nostdin -v error -y -i "$T/$f.wav" -af "atrim=$a:$b,asetpts=PTS-STARTPTS,volume=${g}dB,apad=pad_dur=$s" "$T/p$n.wav"
  echo "file 'p$n.wav'" >> "$T/liste"; n=$((n + 1))
done <<FIN
femme 0 7.65 0 0
filtres 0 4.65 0 0
femme 7.65 13.3 0 0
suite 0.05 4.95 0.6 -1.5
femme 13.3 19.8 0 0
suite 4.95 6.95 0.65 -4
suite 6.95 10.1 0.35 0
femme 19.8 25.4 0 0
suite 10.15 13.8 0.55 -1
femme 25.4 37.25 0 0
FIN
ffmpeg -nostdin -v error -y -f concat -i "$T/liste" "$T/voix.wav"
ffmpeg -v error -y -i "$T/voix.wav" -af "highpass=f=80,loudnorm=I=-15:TP=-2:LRA=7,aresample=48000,apad=whole_dur=$D" -ac 2 "$T/v.wav"
ffmpeg -v error -y -i "$T/v.wav" -i "$T/m.wav" -filter_complex "[0]asplit[a][b];[1]aresample=48000,volume=-7dB[m];[m][b]sidechaincompress=threshold=0.03:ratio=5:attack=40:release=450[d];[a][d]amix=inputs=2:normalize=0:duration=longest,volume=2.6dB,alimiter=limit=0.82:level=false[o]" -map "[o]" -t $D -c:a aac -b:a 192k ../public/explicative/bande-son.m4a
rm -r "$T"
