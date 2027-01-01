// Tipi dei dati di Richieste, Registro, Progetti e Libreria. Nessun dato d'esempio: finché non c'è chi produce il dato vero
// (Project Wall, Cognitive Core, adattatori) le schermate sono vuote e lo dicono.
import type { Azione, Esito } from '../lib/politica.ts'
import type { LavoroP } from '../lib/progetto.ts'

export interface Richiesta { id: string; chi: string; cosa: string; cambia: string; azione: Azione; esito: Esito; scade: number; esempio?: true }
export interface Registro { id: string; testo: string; quando: number; esempio?: true }
export interface Sessione { id: string; chi: string; cosa: string; esempio?: true }
export type Categoria = 'Hardware' | 'Software' | 'Design' | 'Ricerca'
export const CATEGORIE: Categoria[] = ['Hardware', 'Software', 'Design', 'Ricerca']
export interface Lavoro extends LavoroP { tipo: '3D' | 'Canvas' | 'Documento' }
export interface Progetto { id: string; nome: string; categoria: Categoria; lavori: Lavoro[]; esempio?: true }
export interface Oggetto { id: string; nome: string; tipo: '3D' | 'Canvas'; categoria: Categoria; progettoId: string; esempio?: true }
