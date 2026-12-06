import { createContext, useContext, useState } from 'react'
import { Banknote, Search } from 'lucide-react'
import { supabase } from './supabase'
import { PAY_MODES, fcfa, fdate, isContract, isHold, clientName } from './utils'
import { Field, Modal, Empty, useNotify } from './ui'

// Ouvre la fenêtre « Encaisser un paiement » depuis n'importe quelle page (fournie par App)
export const PayContext = createContext(() => {})
export const usePay = () => useContext(PayContext)

// Reste à payer d'une réservation
export const restOf = (b) => Number(b.total_amount) - Number(b.advance)
// Réservation sur laquelle on peut encore encaisser de l'argent
export const canPay = (b) => b.status !== 'annulee' && !isContract(b) && !isHold(b) && restOf(b) > 0

// ---------- Encaisser un paiement ----------
// La somme est ajoutée à l'avance de la réservation ; la base la note alors dans la caisse du jour
// (avec le moyen de paiement choisi ici).
export function PayDialog({ b, onClose, reload }) {
  const { toast } = useNotify()
  const rest = restOf(b)
  const [amount, setAmount] = useState(String(rest))
  const [mode, setMode] = useState(PAY_MODES.includes(b.payment_mode) ? b.payment_mode : PAY_MODES[0])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    const n = Number(amount)
    if (!n || n <= 0) return setErr('Écrivez un montant supérieur à 0.')
    if (n > rest) return setErr(`Le client ne doit plus que ${fcfa(rest)}.`)
    setBusy(true)
    const { error } = await supabase.from('bookings').update({ advance: Number(b.advance) + n, payment_mode: mode }).eq('id', b.id)
    setBusy(false)
    if (error) return setErr(`Le paiement n'a pas pu être enregistré : ${error.message}`)
    toast(`${fcfa(n)} encaissés (${mode}).`)
    onClose()
    reload()
  }

  return (
    <Modal label="Encaisser un paiement" onClose={onClose} width="max-w-md">
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <h2 className="text-lg font-bold">Encaisser un paiement</h2>
          <p className="text-sm text-slate-600">{clientName(b)} — {b.units?.name}</p>
          <p className="text-xs text-slate-500">Du {fdate(b.check_in)} au {fdate(b.check_out)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p>Total : <b>{fcfa(b.total_amount)}</b> · Déjà payé : <b>{fcfa(b.advance)}</b></p>
          <p>Reste à payer : <b className="text-red-700">{fcfa(rest)}</b></p>
        </div>
        <Field label="Somme reçue (FCFA)">
          <input className="input" type="number" inputMode="numeric" min="1" max={rest} required autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Payé par">
          <div className="flex flex-wrap gap-2">
            {PAY_MODES.map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${mode === m ? 'bg-salam-600 text-white ring-salam-600' : 'bg-white text-slate-700 ring-slate-300'}`}>
                {m}
              </button>
            ))}
          </div>
        </Field>
        {err && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{err}</p>}
        <button className="btn btn-success btn-lg w-full" disabled={busy}><Banknote size={18} /> {busy ? 'Enregistrement…' : 'Encaisser'}</button>
      </form>
    </Modal>
  )
}

// ---------- Choisir la réservation qui paie (bouton « + » → Paiement reçu) ----------
export function PayPicker({ bookings, onClose }) {
  const pay = usePay()
  const [q, setQ] = useState('')
  const words = q.trim().toLowerCase()
  const rows = bookings
    .filter(canPay)
    .filter((b) => !words || `${clientName(b)} ${b.units?.name || ''}`.toLowerCase().includes(words))
    .sort((x, y) => x.check_in.localeCompare(y.check_in))

  return (
    <Modal label="Paiement reçu" onClose={onClose} width="max-w-lg">
      <div className="card space-y-4">
        <div>
          <h2 className="text-lg font-bold">Paiement reçu</h2>
          <p className="text-sm text-slate-600">Touchez la réservation du client qui a payé.</p>
        </div>
        <label className="relative block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input !pl-9" placeholder="Nom du client ou logement" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </label>
        {rows.length === 0 && <Empty>Aucune réservation avec un reste à payer.</Empty>}
        <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
          {rows.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => { onClose(); pay(b) }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-salam-600">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{clientName(b)} — {b.units?.name}</span>
                  <span className="block text-xs text-slate-500">Du {fdate(b.check_in)} au {fdate(b.check_out)}</span>
                </span>
                <span className="shrink-0 text-sm text-red-700">reste <b>{fcfa(restOf(b))}</b></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
