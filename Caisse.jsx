import { useState } from 'react'
import { ArrowDownCircle, TrendingDown, Scale, Printer, Download } from 'lucide-react'
import { fcfa, fdate, today, addDays, isContract } from './utils'
import { Field, Section, Stat } from './ui'
import { dakarTime } from './stay'
import { buildCaisse, sharePdf } from './pdf'

// Le PDF n'affiche pas certains signes (tiret long, espaces spéciaux)
const plain = (s) => String(s ?? '').replace(/[—–]/g, '-')

// ---------- Caisse ----------
// Argent réellement reçu (avances et paiements encaissés) moins les dépenses, pour un jour ou une période.
// Les entrées viennent du journal « payments », rempli automatiquement par la base (voir paiements.sql).
export default function Caisse({ payments, bookings, expenses, start, info }) {
  const t = today()
  const [period, setPeriod] = useState(false)
  const [from, setFrom] = useState(t)
  const [to, setTo] = useState(t)
  const [counted, setCounted] = useState('')

  if (payments === null) {
    return (
      <Section title="Caisse du jour" hint="L'argent reçu et dépensé ce jour-là.">
        <p className="card text-sm text-slate-600">
          Le journal des paiements n'est pas encore installé. Il faut exécuter le fichier <b>paiements.sql</b> dans Supabase.
        </p>
      </Section>
    )
  }

  const end = period ? (to < from ? from : to) : from
  const inRange = (d) => d >= from && d <= end

  // Les contrats annuels (ex. auchan) sont payés à part : ils n'entrent pas dans les comptes
  const contractIds = new Set(bookings.filter(isContract).map((b) => b.id))
  const ins = payments.filter((p) => inRange(p.paid_on) && !contractIds.has(p.booking_id))
    .sort((x, y) => new Date(x.created_at) - new Date(y.created_at))
  const outs = expenses.filter((e) => inRange(e.spent_on))
    .sort((x, y) => x.spent_on.localeCompare(y.spent_on) || new Date(x.created_at) - new Date(y.created_at))

  const received = ins.reduce((s, p) => s + Number(p.amount), 0)
  const spent = outs.reduce((s, e) => s + Number(e.amount), 0)
  const balance = received - spent

  // Détail par moyen de paiement (Espèces, Wave, Orange Money…)
  const byMode = Object.entries(
    ins.reduce((m, p) => { const k = p.payment_mode || 'Autre'; m[k] = (m[k] || 0) + Number(p.amount); return m }, {})
  ).filter(([, v]) => v !== 0)
  const cashIn = byMode.find(([k]) => k === 'Espèces')?.[1] || 0
  // Espèces qui devraient être dans la caisse : espèces reçues moins les dépenses (payées en espèces)
  const cashExpected = cashIn - spent
  const countedN = counted.trim() === '' ? null : Number(counted)
  const gap = countedN == null || Number.isNaN(countedN) ? null : countedN - cashExpected

  const before = start && from < start

  const print = (share) => {
    const days = []
    for (let d = from; d <= end; d = addDays(d, 1)) {
      days.push({
        day: d,
        received: ins.filter((p) => p.paid_on === d).reduce((s, p) => s + Number(p.amount), 0),
        spent: outs.filter((e) => e.spent_on === d).reduce((s, e) => s + Number(e.amount), 0),
      })
    }
    const doc = buildCaisse(info, {
      from, to: end, days, byMode, cashIn,
      counted: period || gap == null ? null : countedN,
      ins: ins.map((p) => ({
        at: dakarTime(p.created_at),
        label: plain(`${Number(p.amount) < 0 ? 'Remboursement / correction - ' : ''}${p.label || 'Réservation supprimée'}`),
        mode: p.payment_mode,
        amount: Number(p.amount),
      })),
      outs: outs.map((e) => ({
        at: dakarTime(e.created_at),
        cat: e.category,
        label: plain([e.category, e.units?.name, e.description].filter(Boolean).join(' - ')),
        amount: Number(e.amount),
      })),
      note: before ? `Le suivi de l'argent reçu a commencé le ${fdate(start)} : les entrées d'avant ne sont pas connues.` : '',
    })
    const name = `Caisse-${from}${end !== from ? `-au-${end}` : ''}.pdf`
    return share ? sharePdf(doc, name) : doc.save(name)
  }

  return (
    <Section title={period ? 'Caisse sur une période' : 'Caisse du jour'} hint="L'argent reçu et dépensé.">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex rounded-xl bg-slate-200 p-1 text-sm font-semibold">
          <button type="button" onClick={() => setPeriod(false)} className={`rounded-lg px-3 py-1.5 ${!period ? 'bg-white shadow' : 'text-slate-600'}`}>Un jour</button>
          <button type="button" onClick={() => { setPeriod(true); if (to < from) setTo(from) }} className={`rounded-lg px-3 py-1.5 ${period ? 'bg-white shadow' : 'text-slate-600'}`}>Une période</button>
        </div>
        <Field label={period ? 'Du' : 'Jour'}>
          <input className="input" type="date" value={from} max={t} onChange={(e) => setFrom(e.target.value || t)} />
        </Field>
        {period && (
          <Field label="Au">
            <input className="input" type="date" value={end} min={from} max={t} onChange={(e) => setTo(e.target.value || t)} />
          </Field>
        )}
      </div>

      {before && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Le suivi de l'argent reçu a commencé le {fdate(start)}. Pour les jours d'avant, les entrées ne sont pas connues.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat
          label="Argent reçu"
          value={fcfa(received)}
          hint={byMode.length > 0 ? byMode.map(([k, v]) => `${k} : ${fcfa(v)}`).join(' · ') : 'Avances et paiements encaissés'}
          Icon={ArrowDownCircle}
          tone="green"
        />
        <Stat label="Dépenses" value={fcfa(spent)} Icon={TrendingDown} tone="red" />
        <Stat label={period ? 'Solde de la période' : 'Solde du jour'} value={fcfa(balance)} hint="Argent reçu − dépenses" Icon={Scale} tone={balance >= 0 ? 'green' : 'red'} />
      </div>

      {!period && (
        <div className="card grid gap-3 !p-4 sm:grid-cols-3 sm:items-end">
          <div className="text-sm">
            <p className="text-slate-500">Espèces attendues dans la caisse</p>
            <p className="text-lg font-bold">{fcfa(cashExpected)}</p>
            <p className="text-xs text-slate-500">Espèces reçues − dépenses</p>
          </div>
          <Field label="Espèces comptées (facultatif)">
            <input className="input" type="number" inputMode="numeric" min="0" placeholder="Ex. 45000" value={counted} onChange={(e) => setCounted(e.target.value)} />
          </Field>
          {gap != null && (
            <p className={`rounded-xl px-3 py-2 text-sm font-semibold ${gap === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}>
              {gap === 0 ? 'La caisse est juste.' : gap < 0 ? `Il manque ${fcfa(-gap)}.` : `Il y a ${fcfa(gap)} en trop.`}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => print(true)}><Printer size={16} /> Imprimer / Partager la caisse</button>
        <button type="button" className="btn btn-secondary" onClick={() => print(false)}><Download size={16} /> Télécharger le PDF</button>
      </div>

      {(ins.length > 0 || outs.length > 0) && (
        <details className="card !p-0">
          <summary className="cursor-pointer p-4 text-sm font-semibold text-slate-700">Voir le détail ({ins.length + outs.length})</summary>
          <ul className="divide-y px-4 pb-2">
            {ins.map((p) => (
              <li key={p.id} className="flex items-start gap-3 py-2 text-sm">
                <span className="w-12 shrink-0 text-xs font-semibold text-slate-500">{period && <span className="block font-normal">{fdate(p.paid_on).slice(0, 5)}</span>}{dakarTime(p.created_at)}</span>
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
                <span className="w-12 shrink-0 text-xs font-semibold text-slate-500">{period ? fdate(e.spent_on).slice(0, 5) : dakarTime(e.created_at)}</span>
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
