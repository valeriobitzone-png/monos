# Profilo CPU/RAM di Monos su Mac mini — 11 nov 2026

Macchina: Apple M4, 10 core, 16 GB. App: Monos v39 (build compilata sul Mac, firma ad hoc, con icona M), avviata a mano, schermata iniziale, nessuna interazione.

Misura: 25 campioni a 2 s (50 s).
- Processo Monos: CPU 0,3 / 0,6 / 1,5 % (min/medio/max), RAM 94 MB.
- Processi WebKit dell'app (GPU, rete, 2 contenuti web), letti a parte con il PID contiguo all'app: circa 380 MB, CPU ~0 % a riposo. Totale stimato ~470 MB.

Limiti: solo app ferma. Non misurati: Ufficio 3D aperto, musica a ritmo, chat con modello in risposta. Il totale WebKit è una stima per PID contigui, non per processo figlio (WebKit gira in servizi XPC). Per le scene in uso: `scripts/profilo_mac.sh Monos 60` con la scena aperta.
