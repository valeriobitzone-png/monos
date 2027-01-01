// Entrare con l'abbonamento invece che con le chiavi API (consuma il piano, non i token a pagamento).
// Due strade, entrambe ufficiali:
//  · «accesso»: ChatGPT. L'app Mac fa il login aperto di OpenAI per le app (come Codex) e tiene il token nel Vault.
//  · «programma»: il programma del fornitore già installato sul Mac (Claude Code, Codex, Gemini CLI, Grok, Cursor, Qwen Code, Kimi Code, OpenCode).
//    Resta l'utente collegato nel programma; Mono lo lancia in sola lettura e legge la risposta. Mono non vede mai quel login.
// Mono non esegue installatori di terzi: dice all'utente cosa lanciare e dove, e controlla poi se è a posto.
export type AbbonamentoId = 'chatgpt' | 'claude' | 'codex' | 'gemini' | 'grok' | 'cursor' | 'qwen' | 'kimi' | 'opencode' | 'hermes'

export interface Abbonamento {
  id: AbbonamentoId
  nome: string
  /** Di che abbonamento si parla, per chi sceglie. */
  piano: string
  via: 'accesso' | 'programma'
  /** Comando del programma (per «programma»). */
  comando?: string
  /** Riga da incollare nel Terminale per installare, se è una strada ufficiale e stabile. */
  installa?: string
  /** Pagina ufficiale del programma o del piano. */
  pagina: string
  /** Riga da incollare per collegare l'account nel programma. */
  accedi?: string
  /** Avvertenza specifica (cosa può far consumare altro, cosa non è stato provato). */
  nota?: string
  /** Provato davvero su un Mac con un account vero. Se no, l'interfaccia lo dice. */
  provato: boolean
}

export const ABBONAMENTI: Abbonamento[] = [
  { id: 'chatgpt', nome: 'ChatGPT', piano: 'Plus, Pro, Business', via: 'accesso', pagina: 'https://chatgpt.com',
    nota: 'Si apre il login di OpenAI nel browser; il token resta nel Portachiavi del Mac. Consuma il piano ChatGPT.', provato: false },
  { id: 'claude', nome: 'Claude Code', piano: 'Claude Pro o Max', via: 'programma', comando: 'claude',
    installa: 'npm install -g @anthropic-ai/claude-code', pagina: 'https://docs.claude.com/en/docs/claude-code/overview', accedi: 'claude auth login',
    nota: 'Se nel Terminale c’è ANTHROPIC_API_KEY, Claude Code consuma quella chiave e non l’abbonamento.', provato: true },
  { id: 'codex', nome: 'Codex', piano: 'ChatGPT Plus, Pro, Business', via: 'programma', comando: 'codex',
    installa: 'npm install -g @openai/codex', pagina: 'https://developers.openai.com/codex/cli', accedi: 'codex login', provato: true },
  { id: 'gemini', nome: 'Gemini CLI', piano: 'Account Google (Gemini Code Assist / Google AI)', via: 'programma', comando: 'gemini',
    installa: 'npm install -g @google/gemini-cli', pagina: 'https://github.com/google-gemini/gemini-cli', accedi: 'gemini',
    nota: 'Al primo avvio scegli «Login with Google». Se è impostata GEMINI_API_KEY usa quella chiave e non l’abbonamento.', provato: true },
  { id: 'grok', nome: 'Grok', piano: 'SuperGrok / X Premium', via: 'programma', comando: 'grok',
    pagina: 'https://x.ai', accedi: 'grok login',
    nota: 'Installa «Grok Build» dalla pagina ufficiale di xAI. Mono non riusa il suo login: lo fa il programma.', provato: true },
  { id: 'cursor', nome: 'Cursor Agent', piano: 'Cursor Pro', via: 'programma', comando: 'cursor-agent',
    pagina: 'https://cursor.com/cli', accedi: 'cursor-agent login', nota: 'Installa dalla pagina ufficiale di Cursor. Con il piano gratuito il limite arriva presto.', provato: true },
  { id: 'qwen', nome: 'Qwen Code', piano: 'Account Qwen', via: 'programma', comando: 'qwen',
    installa: 'npm install -g @qwen-code/qwen-code@latest', pagina: 'https://github.com/QwenLM/qwen-code', accedi: 'qwen',
    nota: 'Non ancora provato su un Mac vero: i comandi seguono la documentazione.', provato: false },
  { id: 'opencode', nome: 'OpenCode', piano: 'Account del fornitore scelto in OpenCode (anche modelli gratuiti)', via: 'programma', comando: 'opencode',
    pagina: 'https://opencode.ai', accedi: 'opencode auth login',
    nota: 'Con il modello gratuito predefinito di OpenCode i tuoi messaggi vanno al servizio che lo offre: scegli tu il modello in OpenCode. Mono lo lancia in sola lettura («plan»).', provato: true },
  { id: 'hermes', nome: 'Hermes Agent', piano: 'Il fornitore scelto in Hermes (hermes setup)', via: 'programma', comando: 'hermes',
    installa: 'curl -fsSL https://raw.githubusercontent.com/NousResearch/hermes-agent/main/scripts/install.sh | bash', pagina: 'https://github.com/NousResearch/hermes-agent', accedi: 'hermes setup',
    nota: 'Senza permessi di scrittura o comandi Mono lo lancia solo col web (niente file né terminale); con i permessi ha tutti i suoi strumenti.', provato: true },
  { id: 'kimi', nome: 'Kimi Code', piano: 'Abbonamento Kimi', via: 'programma', comando: 'kimi',
    installa: 'uv tool install kimi-cli', pagina: 'https://github.com/MoonshotAI/kimi-cli', accedi: 'kimi',
    nota: 'Non ancora provato su un Mac vero: i comandi seguono la documentazione.', provato: false },
]

export const abbonamento = (id: string | undefined): Abbonamento | undefined => ABBONAMENTI.find((a) => a.id === id)
export const ABBONAMENTO_ID: string[] = ABBONAMENTI.map((a) => a.id)

/** Cosa deve fare l'utente adesso, dato lo stato che l'app Mac riporta per il programma. */
export type PassoProgramma =
  | { fase: 'senza-app' }
  | { fase: 'da-installare'; installa?: string; pagina: string }
  | { fase: 'da-collegare'; accedi: string }
  | { fase: 'pronto'; verificato: boolean }

export function passoProgramma(a: Abbonamento, app: boolean, s: { installato: boolean; collegato?: boolean } | undefined): PassoProgramma {
  if (!app) return { fase: 'senza-app' }
  if (!s || !s.installato) return { fase: 'da-installare', installa: a.installa, pagina: a.pagina }
  if (s.collegato === false) return { fase: 'da-collegare', accedi: a.accedi ?? `${a.comando} login` }
  return { fase: 'pronto', verificato: s.collegato === true }
}
