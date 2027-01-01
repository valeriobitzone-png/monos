export function Blocco({ titolo, children, nota, chiuso }: { titolo: string; children: React.ReactNode; nota?: string; chiuso?: boolean }) {
  if (chiuso) {
    return (
      <details className="vetro group rounded-m p-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-corpo font-semibold [&::-webkit-details-marker]:hidden">
          {titolo}<span aria-hidden="true" className="text-testo-2 transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="flex flex-col gap-2 pt-1">
          {children}
          {nota && <p className="m-0 text-nota text-testo-2">{nota}</p>}
        </div>
      </details>
    )
  }
  return (
    <section className="vetro flex flex-col gap-2 rounded-m p-3">
      <h3 className="m-0 text-corpo font-semibold">{titolo}</h3>
      {children}
      {nota && <p className="m-0 text-nota text-testo-2">{nota}</p>}
    </section>
  )
}
