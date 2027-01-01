# Rapporto licenze Atlas

Generato il 2026-11-11T08:07:18.302Z. Politica in vigore: **MIT e Apache-2.0 e ISC e 0BSD e BSD-2-Clause e BSD-3-Clause** (scelta di Valerio, 10 nov 2026; il mandato originale era «solo MIT»).

Ogni riga viene da un audit su disco (`docs/atlas/audit/<id>.json`): pacchetto pinnato, SHA-256 del tarball, LICENSE letto, catena di dipendenze runtime, asset, schemi di sicurezza, avvisi npm, resa nel browser.

| Componente | Versione | Stato | Licenza | Nodi catena | Motivo o condizioni |
|---|---|---|---|---|---|
| @assistant-ui/generative-frame | latest | BLOCKED | ? | 1 | licenza del pacchetto: pacchetto «@assistant-ui/generative-frame» non trovato sul registro npm |
| @assistant-ui/generative-ui | 0.0.10 | BLOCKED | MIT | 6 | sicurezza: assistant-stream: eval |
| border-beam | 1.4.1 | APPROVED | MIT | 4 | anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce |
| bot-avatars | 0.2.2 | APPROVED | MIT | 2 | — |
| img-fx | 0.5.1 | APPROVED | MIT | 5 | anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce |
| konva | 10.9.1 | APPROVED | MIT | 1 | — |
| liquid-gooey | 0.2.2 | APPROVED | MIT | 4 | — |
| mermaid | 12.3.0 | BLOCKED | MIT | 116 | chiusura runtime non MIT: elkjs@0.12.1 (EPL-2.0 OR GPL-3.0-or-later), khroma@2.1.0 (?), robust-predicates@3.0.3 (Unlicense) |
| metal-fx | 2.0.11 | APPROVED | MIT | 4 | anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce; da dichiarare in THIRD_PARTY_NOTICES: metal-fx (Apache-2.0, NOTICE) |
| @motion-canvas/2d | 3.17.2 | BLOCKED | MIT | 31 | chiusura runtime non MIT: @wooorm/starry-night@1.7.0 (apache-2.0+isc+bsd-2-clause+BSD+bsd-3-clause+Creative Commons+CC0+CREA) |
| @motion-canvas/core | 3.17.2 | SECURITY_CHECKED | MIT | 3 | — |
| motion | 14.12.0 | APPROVED | MIT | 5 | da dichiarare in THIRD_PARTY_NOTICES: tslib (0BSD) |
| motionforge | 1.4.0 | BLOCKED | MIT | 72 | chiusura runtime non MIT: maath@0.10.8 (MIT), stats-gl@2.4.2 (MIT), @mediapipe/tasks-vision@0.10.17 (Apache-2.0), webgl-constants@1.1.1 (?) e altri 1 |
| border-beam (nel prodotto) | 1.4.1 | SECURITY_CHECKED | MIT | 4 | — |
| clsx (nel prodotto) | 2.1.1 | SECURITY_CHECKED | MIT | 1 | — |
| cmdk (nel prodotto) | 1.1.1 | SECURITY_CHECKED | MIT | 29 | — |
| embla-carousel-react (nel prodotto) | 8.6.0 | SECURITY_CHECKED | MIT | 4 | — |
| img-fx (nel prodotto) | 0.5.1 | SECURITY_CHECKED | MIT | 5 | — |
| input-otp (nel prodotto) | 1.5.0 | SECURITY_CHECKED | MIT | 4 | — |
| liquid-gooey (nel prodotto) | 0.2.2 | SECURITY_CHECKED | MIT | 4 | — |
| radix-ui (nel prodotto) | 1.8.1 | SECURITY_CHECKED | MIT | 77 | — |
| react-day-picker (nel prodotto) | 10.0.2 | SECURITY_CHECKED | MIT | 4 | — |
| react-resizable-panels (nel prodotto) | 4.18.1 | SECURITY_CHECKED | MIT | 4 | — |
| sonner (nel prodotto) | 2.0.8 | SECURITY_CHECKED | MIT | 4 | — |
| tailwind-merge (nel prodotto) | 3.7.0 | SECURITY_CHECKED | MIT | 1 | — |
| thinking-orbs (nel prodotto) | 0.3.2 | SECURITY_CHECKED | MIT | 2 | — |
| three (nel prodotto) | 0.187.0 | BLOCKED | MIT | 1 | asset senza prova MIT: three/examples/jsm/libs/basis/basis_transcoder.wasm, three/examples/jsm/libs/draco/draco_decoder.wasm, three/examples/jsm/libs/draco/gltf/draco_decoder.wasm |
| tw-animate-css (nel prodotto) | 1.4.0 | SECURITY_CHECKED | MIT | 1 | — |
| vaul (nel prodotto) | 1.1.2 | SECURITY_CHECKED | MIT | 29 | — |
| react-konva | 19.3.2 | APPROVED | MIT | 11 | senza un contenitore con ruolo e nome accessibile l'uso diretto fallisce axe (role-img-alt): va sempre avvolto |
| recharts | 3.10.1 | APPROVED | MIT | 43 | da dichiarare in THIRD_PARTY_NOTICES: victory-vendor (MIT + ISC + BSD-3-Clause); d3-ease (BSD-3-Clause); d3-time (ISC); d3-array (ISC); d3-scale (ISC); d3-shape (ISC); d3-timer (ISC); d3-interpolate (ISC); internmap (ISC); d3-format (ISC); d3-time-format (ISC); d3-path (ISC); d3-color (ISC) |
| roughjs | 4.6.6 | APPROVED | MIT | 5 | — |
| @tabler/icons-react | 3.51.0 | APPROVED | MIT | 3 | — |
| @tanstack/react-table | 9.3.1 | APPROVED | MIT | 8 | — |
| thinking-orbs | 0.3.2 | APPROVED | MIT | 2 | — |
| uplot | 1.6.32 | APPROVED | MIT | 1 | — |
| voice-glow | 0.3.0 | APPROVED | MIT | 4 | — |
| @xyflow/react | 12.12.1 | APPROVED | MIT | 23 | da dichiarare in THIRD_PARTY_NOTICES: d3-drag (ISC); d3-zoom (ISC); d3-selection (ISC); d3-interpolate (ISC); d3-dispatch (ISC); d3-transition (ISC); d3-color (ISC); d3-ease (BSD-3-Clause); d3-timer (ISC) |
