import { useState } from 'react'
import { CalendarPlus, LogIn, LogOut, TrendingDown, Wallet, Handshake, PiggyBank, Banknote } from 'lucide-react'
import { fcfa, fdate, today, stageOf, STAGE, isContract, clientName } from './utils'
import { Field, PageHeader, Stat, Badge, Empty } from './ui'
import { Fold } from './Dashboard'
import { dakarDay, dakarDate, dakarTime } from './stay'

// ---------- Historique ----------
// Ce qui a été enregistré un jour donné : nouvelles réservations et dépenses, avec heure et date
function DayHistory({ bookings, expenses }) {
  const [day, setDay] = useState(today())

  const events = [
    ...bookings.filter((b) => dakarDay(b.created_at) === day).map((b) => ({ id: `b${b.id}`, at: b.created_at, b })),
    ...expenses.filter((e) => dakarDay(e.created_at) === day).map((e) => ({ id: `e${e.id}`, at: e.created_at, e })),
    ...bookings.filter((b) => b.checked_in_at && dakarDay(b.checked_in_at) === day).map((b) => ({ id: `i${b.id}`, at: b.checked_in_at, s: b, out: false })),
    ...bookings.filter((b) => b.checked_out_at && dakarDay(b.checked_out_at) === day).map((b) => ({ id: `o${b.id}`, at: b.checked_out_at, s: b, out: true })),
  ].sort((x, y) => new Date(y.at) - new Date(x.at))

  const fresh = events.filter((x) => x.b && x.b.status !== 'annulee' && !isContract(x.b))
  const booked = fresh.reduce((sum, x) => sum + Number(x.b.total_amount), 0)
  const spent = events.filter((x) => x.e).reduce((sum, x) => sum + Number(x.e.amount), 0)

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <Field label="Choisir un jour" className="min-w-0">
          <input className="input min-w-0" type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value || today())} />
        </Field>
        <div className="space-y-0.5 text-sm sm:text-right">
          <p>Nouvelles réservations : <b>{fresh.length}</b></p>
          <p>Montant : <b>{fcfa(booked)}</b></p>
          <p>Dépenses du jour : <b className="text-red-700">{fcfa(spent)}</b></p>
        </div>
      </div>

      {events.length === 0 && <p className="text-sm text-slate-500">Rien n'a été enregistré ce jour-là.</p>}

      <ul className="max-h-[34rem] divide-y overflow-y-auto">
        {events.map((x) => (
          <li key={x.id} className="flex items-start gap-3 py-2 text-sm">
            <div className="w-16 shrink-0 text-xs text-slate-500">
              <p className="font-semibold text-slate-700">{dakarTime(x.at)}</p>
              <p>{dakarDate(x.at)}</p>
            </div>
            {x.s ? (
              <div className="min-w-0 flex-1">
                <p className="flex items-start gap-1 font-semibold">
                  {x.out ? <LogOut size={14} className="mt-0.5 shrink-0 text-amber-600" /> : <LogIn size={14} className="mt-0.5 shrink-0 text-emerald-600" />}
                  <span className="min-w-0 break-words">{x.out ? 'Départ' : 'Arrivée'} — {x.s.units?.name} · {clientName(x.s)}</span>
                </p>
                <p className="text-xs text-slate-500">Séjour du {fdate(x.s.check_in)} au {fdate(x.s.check_out)}</p>
              </div>
            ) : x.b ? (
              <>
                <div className="min-w-0 flex-1">
                  <p className="flex items-start gap-1 font-semibold"><CalendarPlus size={14} className="mt-0.5 shrink-0 text-salam-600" />
                    <span className="min-w-0 break-words">Réservation — {x.b.units?.name} · {clientName(x.b)}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Du {fdate(x.b.check_in)} au {fdate(x.b.check_out)} · {x.b.nights} nuit{x.b.nights > 1 ? 's' : ''} · avance {fcfa(x.b.advance)}
                    {x.b.status === 'annulee' && <span className="text-red-700"> · annulée</span>}
                  </p>
                </div>
                <b className="shrink-0">{fcfa(x.b.total_amount)}</b>
              </>
            ) : (
              <>
                <div className="min-w-0 flex-1">
                  <p className="flex items-start gap-1 font-semibold"><TrendingDown size={14} className="mt-0.5 shrink-0 text-red-700" />
                    <span className="min-w-0 break-words">Dépense — {x.e.category}{x.e.units?.name && ` — ${x.e.units.name}`}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {x.e.description}
                    {x.e.spent_on !== day && `${x.e.description ? ' · ' : ''}dépense du ${fdate(x.e.spent_on)}`}
                  </p>
                </div>
                <b className="shrink-0 text-red-700">− {fcfa(x.e.amount)}</b>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Réservations passées : terminées (ou annulées), avec filtre par mois d'arrivée
function PastBookings({ bookings }) {
  const t = today()
  const [month, setMonth] = useState('')
  const [kind, setKind] = useState('terminee')
  const [limit, setLimit] = useState(15)

  const rows = bookings.filter((b) => {
    const st = stageOf(b, t)
    const past = kind === 'all' ? st === 'terminee' || st === 'annulee' : st === kind
    return past && (!month || b.check_in.startsWith(month))
  })
  const counted = rows.filter((b) => b.status !== 'annulee' && !isContract(b))
  const total = counted.reduce((sum, b) => sum + Number(b.total_amount), 0)
  const unpaid = counted.reduce((sum, b) => sum + Number(b.total_amount) - Number(b.advance), 0)

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 items-end gap-3">
        <Field label="Afficher" className="min-w-0">
          <select className="input min-w-0" value={kind} onChange={(e) => { setKind(e.target.value); setLimit(15) }}>
            <option value="terminee">Terminées</option>
            <option value="annulee">Annulées</option>
            <option value="all">Terminées et annulées</option>
          </select>
        </Field>
        <Field label="Mois d'arrivée" className="min-w-0">
          <input className="input min-w-0" type="month" value={month} onChange={(e) => { setMonth(e.target.value); setLimit(15) }} />
        </Field>
        <div className="col-span-2 text-sm">
          <p>{rows.length} réservation{rows.length > 1 ? 's' : ''} · Total <b>{fcfa(total)}</b></p>
          {unpaid > 0 && <p className="text-red-700">Restes impayés : <b>{fcfa(unpaid)}</b></p>}
        </div>
      </div>

      {rows.length === 0 && <Empty>Aucune réservation pour ce choix.</Empty>}

      <ul className="space-y-2">
        {rows.slice(0, limit).map((b) => {
          const st = stageOf(b, t)
          const rest = Number(b.total_amount) - Number(b.advance)
          return (
            <li key={b.id} className="card flex items-center justify-between gap-3 !p-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{b.units?.name} — {clientName(b)}</p>
                <p className="text-xs text-slate-500">{fdate(b.check_in)} → {fdate(b.check_out)} · {b.nights} nuit{b.nights > 1 ? 's' : ''}{b.note ? ` · ${b.note}` : ''}</p>
              </div>
              <div className="shrink-0 space-y-0.5 text-right">
                <p className="font-bold">{fcfa(b.total_amount)}</p>
                {st !== 'annulee' && rest > 0 && <p className="text-xs text-red-700">reste {fcfa(rest)}</p>}
                <Badge className={STAGE[st][1]}>{STAGE[st][0]}</Badge>
              </div>
            </li>
          )
        })}
      </ul>

      {rows.length > limit && (
        <button type="button" className="btn btn-secondary w-full" onClick={() => setLimit(limit + 15)}>
          Afficher plus ({rows.length - limit} restantes)
        </button>
      )}
    </div>
  )
}

// ---------- Page Comptes ----------
// Chiffres du mois (au choix), historique d'une journée et réservations passées : tout ce qui sert moins souvent que l'Accueil
export default function Comptes({ data }) {
  const { bookings, expenses } = data
  const [month, setMonth] = useState(today().slice(0, 7))
  // Les contrats annuels (ex. auchan) sont payés à part : ils n'entrent pas dans les chiffres
  const live = bookings.filter((b) => b.status !== 'annulee' && !isContract(b))
  const ofMonth = live.filter((b) => b.check_in.startsWith(month))

  // Total des réservations = montant total des réservations non annulées dont l'arrivée tombe dans le mois
  const revenue = ofMonth.reduce((s, b) => s + Number(b.total_amount), 0)
  const spent = expenses.filter((e) => e.spent_on.startsWith(month)).reduce((s, e) => s + Number(e.amount), 0)
  // Commissions des courtiers : même règle de mois (mois d'arrivée), réservations annulées exclues
  const commissions = ofMonth.reduce((s, b) => s + Number(b.commission_amount || 0), 0)
  const due = live.reduce((s, b) => s + (Number(b.total_amount) - Number(b.advance)), 0)
  const net = revenue - spent - commissions

  return (
    <div className="space-y-6">
      <PageHeader title="Comptes" subtitle="Les chiffres du mois, l'historique et les séjours passés." />

      <Field label="Mois" className="max-w-xs">
        <input className="input" type="month" value={month} max={today().slice(0, 7)} onChange={(e) => setMonth(e.target.value || today().slice(0, 7))} />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="Total des réservations du mois" value={fcfa(revenue)} hint="Séjours qui commencent ce mois-ci" Icon={Wallet} tone="green" />
        <Stat label="Dépenses du mois" value={fcfa(spent)} Icon={TrendingDown} tone="red" />
        <Stat label="Commissions des courtiers" value={fcfa(commissions)} hint="Pour les réservations du mois" Icon={Handshake} tone="amber" />
        <Stat label="Gain du mois" value={fcfa(net)} hint="Réservations − dépenses − commissions" Icon={PiggyBank} tone={net >= 0 ? 'green' : 'red'} />
        <Stat label="Reste à encaisser" value={fcfa(due)} hint="Toutes les sommes pas encore payées par les clients" Icon={Banknote} tone={due > 0 ? 'red' : 'green'} />
      </div>

      <div className="space-y-3">
        <Fold title="Historique de la journée" hint="Ce qui a été enregistré ce jour-là, avec l'heure.">
          <DayHistory bookings={bookings} expenses={expenses} />
        </Fold>
        <Fold title="Réservations passées" hint="Les séjours terminés ou annulés.">
          <PastBookings bookings={bookings} />
        </Fold>
      </div>
    </div>
  )
}
