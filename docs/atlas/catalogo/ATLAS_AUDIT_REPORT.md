# ATLAS_AUDIT_REPORT

Generato il 2026-11-11T08:07:18.302Z.

## Conteggio per stato (catalogo intero)

- APPROVED: 16
- BLOCKED: 35
- DISCOVERED: 107
- SECURITY_CHECKED: 21

Totale voci: 179. Di cui auditate su pacchetto reale: 38.

## Approvati (con prove su disco)

- **border-beam** 1.4.1 — MIT — condizioni: anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce
- **bot-avatars** 0.2.2 — MIT
- **img-fx** 0.5.1 — MIT — condizioni: anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce
- **konva** 10.9.1 — MIT
- **liquid-gooey** 0.2.2 — MIT
- **metal-fx** 2.0.11 — MIT — condizioni: anima anche con «riduci movimento»: si usa solo dietro il nostro guard (useRiduci), che lo ferma o lo sostituisce | da dichiarare in THIRD_PARTY_NOTICES: metal-fx (Apache-2.0, NOTICE)
- **motion** 14.12.0 — MIT — condizioni: da dichiarare in THIRD_PARTY_NOTICES: tslib (0BSD)
- **react-konva** 19.3.2 — MIT — condizioni: senza un contenitore con ruolo e nome accessibile l'uso diretto fallisce axe (role-img-alt): va sempre avvolto
- **recharts** 3.10.1 — MIT — condizioni: da dichiarare in THIRD_PARTY_NOTICES: victory-vendor (MIT + ISC + BSD-3-Clause); d3-ease (BSD-3-Clause); d3-time (ISC); d3-array (ISC); d3-scale (ISC); d3-shape (ISC); d3-timer (ISC); d3-interpolate (ISC); internmap (ISC); d3-format (ISC); d3-time-format (ISC); d3-path (ISC); d3-color (ISC)
- **roughjs** 4.6.6 — MIT
- **@tabler/icons-react** 3.51.0 — MIT
- **@tanstack/react-table** 9.3.1 — MIT
- **thinking-orbs** 0.3.2 — MIT
- **uplot** 1.6.32 — MIT
- **voice-glow** 0.3.0 — MIT
- **@xyflow/react** 12.12.1 — MIT — condizioni: da dichiarare in THIRD_PARTY_NOTICES: d3-drag (ISC); d3-zoom (ISC); d3-selection (ISC); d3-interpolate (ISC); d3-dispatch (ISC); d3-transition (ISC); d3-color (ISC); d3-ease (BSD-3-Clause); d3-timer (ISC)

## Componenti già nel prodotto, controllati alla versione installata

- border-beam 1.4.1: SECURITY_CHECKED
- clsx 2.1.1: SECURITY_CHECKED
- cmdk 1.1.1: SECURITY_CHECKED
- embla-carousel-react 8.6.0: SECURITY_CHECKED
- img-fx 0.5.1: SECURITY_CHECKED
- input-otp 1.5.0: SECURITY_CHECKED
- liquid-gooey 0.2.2: SECURITY_CHECKED
- radix-ui 1.8.1: SECURITY_CHECKED
- react-day-picker 10.0.2: SECURITY_CHECKED
- react-resizable-panels 4.18.1: SECURITY_CHECKED
- sonner 2.0.8: SECURITY_CHECKED
- tailwind-merge 3.7.0: SECURITY_CHECKED
- thinking-orbs 0.3.2: SECURITY_CHECKED
- three 0.187.0: BLOCKED — asset senza prova MIT: three/examples/jsm/libs/basis/basis_transcoder.wasm, three/examples/jsm/libs/draco/draco_decoder.wasm, three/examples/jsm/libs/draco/gltf/draco_decoder.wasm
- tw-animate-css 1.4.0: SECURITY_CHECKED
- vaul 1.1.2: SECURITY_CHECKED

## Bloccati dall'audit su pacchetto reale

- **@assistant-ui/generative-frame** latest — licenza del pacchetto: pacchetto «@assistant-ui/generative-frame» non trovato sul registro npm
- **@assistant-ui/generative-ui** 0.0.10 — sicurezza: assistant-stream: eval
- **mermaid** 12.3.0 — chiusura runtime non MIT: elkjs@0.12.1 (EPL-2.0 OR GPL-3.0-or-later), khroma@2.1.0 (?), robust-predicates@3.0.3 (Unlicense)
- **@motion-canvas/2d** 3.17.2 — chiusura runtime non MIT: @wooorm/starry-night@1.7.0 (apache-2.0+isc+bsd-2-clause+BSD+bsd-3-clause+Creative Commons+CC0+CREA)
- **motionforge** 1.4.0 — chiusura runtime non MIT: maath@0.10.8 (MIT), stats-gl@2.4.2 (MIT), @mediapipe/tasks-vision@0.10.17 (Apache-2.0), webgl-constants@1.1.1 (?) e altri 1
