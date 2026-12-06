import { useState } from 'react'
import { ArrowDownCircle, TrendingDown, Scale } from 'lucide-react'
import { fcfa, fdate, today, isContract } from './utils'
import { Field, Section, Stat } from './ui'
import { dakarTime } from './stay'

// ---------- Caisse du jour ----------
// Argent réellement reçu un jour donné (avances et soldes encaissés) moins les dépenses de ce jour.
// Les entrées viennent du journal « payments », rempli automatiquement par la base (voir paiements.sql).
export default function Caisse({ payments, bookings, expenses, start }) {
  const [day, setDay] = useState(today())

  if (payments === null) {
    return (
      <Section title="Caisse du jour" hint="L'argent reçu et dépensé ce jour-là.">
        <p className="card text-sm text-slate-600">
          Le journal des paiements n'est pas encore installé. Il faut exécuter le fichier <b>paiements.sql</b> dans Supabase.
        </p>
      </Section>
    )
  }

  // Les contrats annuels (ex. auchan) sont payés à part : ils n'entrent pas dans les comptes
  const contractIds = new Set(bookings.filter(isContract).map((b) => b.id))
  const ins = payments.filter((p) => p.paid_on === day && !contractIds.has(p.booking_id))
  const outs = expenses.filter((e) => e.spent_on === day)

  const received = ins.reduce((s, p) => s + Number(p.amount), 0)
  const spent = outs.reduce((s, e) => s + Number(e.amount), 0)
  const balance = received - spent

  // Détail par moyen de paiement (Espèces, Wave, Orange Money…)
  const byMode = Object.entries(
    ins.reduce((m, p) => { const k = p.payment_mode || 'Autre'; m[k] = (m[k] || 0) + Number(p.amount); return m }, {})
  ).filter(([, v]) => v !== 0)

  const before = start && day < start

  return (
    <Section title="Caisse du jour" hint="L'argent reçu et dépensé ce jour-là.">
      <Field label="Choisir un jour" className="max-w-xs">
        <input className="input" type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value || today())} />
      </Field>

      {before && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Le suivi de l'argent reçu a commencé le {fdate(start)}. Pour les jours d'avant, les entrées ne sont pas connues.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat
          label="Argent reçu"
          value={fcfa(received)}
          hint={byMode.length > 0 ? byMode.map(([k, v]) => `${k} : ${fcfa(v)}`).join(' · ') : 'Avances et soldes encaissés'}
          Icon={ArrowDownCircle}
          tone="green"
        />
        <Stat label="Dépenses" value={fcfa(spent)} Icon={TrendingDown} tone="red" />
        <Stat label="Solde du jour" value={fcfa(balance)} hint="Argent reçu − dépenses" Icon={Scale} tone={balance >= 0 ? 'green' : 'red'} />
      </div>

      {(ins.length > 0 || outs.length > 0) && (
        <details className="card !p-0">
          <summary className="cursor-pointer p-4 text-sm font-semibold text-slate-700">Voir le détail ({ins.length + outs.length})</summary>
          <ul className="divide-y px-4 pb-2">
            {ins.map((p) => (
              <li key={p.id} className="flex items-start gap-3 py-2 text-sm">
                <span className="w-12 shrink-0 text-xs font-semibold text-slate-500">{dakarTime(p.created_at)}</span>
                <span className="min-w-0 flex-1 break-words">
                  {Number(p.amount) < 0 ? 'Remboursement / correction' : 'Paiement'} — {p.label || 'Réservation supprimée'}
                  {p.payment_mode && <span className="text-xs text-slate-500"> · {p.payment_mode}</span>}
                </span>
                <b className={`shrink-0 ${Number(p.amount) < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {Number(p.amount) < 0 ? '− ' : '+ '}{fcfa(Math.abs(Number(p.amount)))}
                </b>
              </li>
            ))}
            {outs.map((e) => (
              <li key={e.id} className="flex items-start gap-3 py-2 text-sm">
                <span className="w-12 shrink-0 text-xs font-semibold text-slate-500">{dakarTime(e.created_at)}</span>
                <span className="min-w-0 flex-1 break-words">
                  Dépense — {e.category}{e.units?.name && ` — ${e.units.name}`}
                  {e.description && <span className="text-xs text-slate-500"> · {e.description}</span>}
                </span>
                <b className="shrink-0 text-red-700">− {fcfa(e.amount)}</b>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  )
}
