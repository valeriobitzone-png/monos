#!/bin/zsh
# Profilo CPU/RAM di MONO su Mac: campiona ogni 2 s per N secondi (default 60) i processi che contengono il nome dato.
# Uso: scripts/profilo_mac.sh [nome=Monos] [secondi=60]  → stampa min/medio/max di %CPU e RSS (MB) + RAM totale
nome=${1:-Monos}; sec=${2:-60}; out=$(mktemp)
for i in $(seq 1 $((sec/2))); do ps -Ao pcpu,rss,comm | grep -i -- "$nome" | grep -v grep | awk '{c+=$1; r+=$2} END {print c+0, r/1024}' >> $out; sleep 2; done
awk -v n="$nome" 'NR==1{mc=Mc=c=$1; mr=Mr=r=$2; next} {c+=$1; r+=$2; if($1<mc)mc=$1; if($1>Mc)Mc=$1; if($2<mr)mr=$2; if($2>Mr)Mr=$2} END {printf "%s: campioni=%d CPU%% min/medio/max=%.1f/%.1f/%.1f RSS MB min/medio/max=%.0f/%.0f/%.0f\n", n, NR, mc, c/NR, Mc, mr, r/NR, Mr}' $out
echo "Mac: $(sysctl -n machdep.cpu.brand_string), $(sysctl -n hw.ncpu) core, $(( $(sysctl -n hw.memsize)/1073741824 )) GB"
