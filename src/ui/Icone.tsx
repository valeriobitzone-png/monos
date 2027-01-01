import type { ReactNode } from 'react'

function Base({ children, dimensione = 22 }: { children: ReactNode; dimensione?: number }) {
  return (
    <svg width={dimensione} height={dimensione} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
  )
}
export const IcoOggi = () => <Base><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></Base>
export const IcoChat = () => <Base><path d="M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9l-4 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" /></Base>
export const IcoProgetti = () => <Base><path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /></Base>
export const IcoLibreria = () => <Base><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9" /></Base>
export const IcoStudio = () => <Base><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" /><path d="M14 7l3 3" /></Base>
export const IcoApprova = () => <Base><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 5-5" /></Base>
export const IcoImpost = () => <Base><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></Base>
export const IcoAltro = () => <Base><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></Base>
export const IcoSuonoOn = () => <Base><path d="M4 10v4h3l5 4V6L7 10z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></Base>
export const IcoSuonoOff = () => <Base><path d="M4 10v4h3l5 4V6L7 10z" /><path d="M16 9l5 6M21 9l-5 6" /></Base>
export const IcoInvia = () => <Base><path d="M4 12l16-8-6 16-3-7z" /></Base>
export const IcoOrologio = () => <Base dimensione={16}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Base>
export const IcoIndietro = () => <Base><path d="M15 5l-7 7 7 7" /></Base>
export const IcoPiu = () => <Base><path d="M12 5v14M5 12h14" /></Base>
export const IcoCubo = () => <Base dimensione={28}><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12L4 7.5M12 12v9" /></Base>
export const IcoCanvas = () => <Base dimensione={28}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 15l5-4 4 3 3-2 6 4" /></Base>
export const IcoRiduci = () => <Base><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" /><path d="M16 9l-3 3 3 3" /></Base>
export const IcoMic = () => <Base><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Base>
export const IcoClip = () => <Base><path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 7.5" /></Base>
export const IcoCamera = () => <Base><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" /></Base>
export const IcoCerca = () => <Base><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></Base>
export const IcoCampana = () => <Base><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></Base>
export const IcoPannello = () => <Base><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M15 4v16" /></Base>
export const IcoFaccia = () => <Base><circle cx="12" cy="12" r="9" /><path d="M8.5 14a4 4 0 0 0 7 0" /><path d="M9 9.5h.01M15 9.5h.01" /></Base>
export const IcoGalleria = () => <Base><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" /></Base>
export const IcoPlug = () => <Base><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" /></Base>
export const IcoSkill = () => <Base><path d="M12 3l2.2 5.3L20 9l-4.3 3.9L17 19l-5-3-5 3 1.3-6.1L4 9l5.8-.7z" /></Base>
