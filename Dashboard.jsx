import { useState } from 'react'
import { CalendarPlus, LogIn, LogOut, TrendingDown, Wallet, Handshake, PiggyBank, BedDouble, Banknote, Wrench, Plus, Pencil, ChevronDown } from 'lucide-react'
import { supabase } from './supabase'
import { fcfa, fdate, today, isActive, stageOf, STAGE, isHold, isJotted, isContract, clientName, sourceOf, SOURCE } from './utils'
import { Field, PageHeader, Section, Stat, Badge, Empty, Modal, useNotify } from './ui'
import { DayPanel } from './Calendrier'
import Planning, { BookingSheet } from './Planning'
import BookingForm from './BookingForm'
import QuickNote from './QuickNote'
import QuickBooking from './QuickBooking'
import { UnitSheet } from './UnitSheet'
import { longDate } from './calendar'
import { useStayActions, dakarDay, dakarDate, dakarTime } from './stay'
import Caisse from './Caisse'

const BADGE = { occupe: 'bg-red-100 text-red-800', disponible: 'bg-emerald-100 text-emerald-800', maintenance: 'bg-amber-100 text-amber-800' }
const LABEL = { occupe: 'Occupé', disponible: 'Libre', maintenance: 'En maintenance' }

export // Bloc replié par défaut : on touche le titre pour l'ouvrir (garde l'Accueil court)
function Fold({ title, hint, children }) {
  return (
    <details className="group card !p-0">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-lg font-bold text-slate-900">{title}</span>
          {hint && <span className="block text-sm text-slate-500">{hint}</span>}
        </span>
        <ChevronDown size={20} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="p-4 pt-0">{children}</div>
    </details>
  )
}

export default function Dashboard({ data, info, reload, goNew, goBooking }) {
  const { units, bookings, expenses } = data
  const { toast, confirm } = useNotify()
  const { arrive, leave, settle } = useStayActions(reload)
  const t = today()
  const [form, setForm] = useState(null) // { booking } pour modifier, { date, unit_id } pour une nouvelle réservation
  const [sheetId, setSheetId] = useState(null)
  const [unitId, setUnitId] = useState(null) // fiche d'un logement, ouverte en touchant sa carte
  const unitOpen = unitId ? units.find((u) => u.id === unitId) : null
  const sheet = sheetId ? bookings.find((b) => b.id === sheetId) : null

  const [quick, setQuick] = useState(null) // écriture directe : { unit, date } ou { unit, booking } pour corriger

  const [qedit, setQedit] = useState(null) // modification d'une réservation avec le formulaire rapide
  // Formulaire rapide partout ; le formulaire complet (client déjà enregistré…) s'ouvre depuis un lien
  const startNew = (date, unit_id) => { setSheetId(null); setForm(null); setQedit(null); setQuick({ unit: units.find((u) => u.id === unit_id) || null, date: date || t }) }
  const openFull = (date, unit_id) => { setSheetId(null); setQuick(null); setQedit(null); setForm({ date: date || null, unit_id: unit_id || null }) }
  const editBooking = (b) => { setSheetId(null); if (b.legacy) setForm({ booking: b }); else setQedit(b) }

  // Libère un logement bloqué par un courtier (aucun argent en jeu)
  const release = async (b) => {
    const ok = await confirm({
      title: isJotted(b) ? 'Effacer ce qui est écrit ?' : 'Libérer ce logement ?',
      message: `${clientName(b)} — ${b.units?.name}, du ${fdate(b.check_in)} au ${fdate(b.check_out)}.\n\n${isJotted(b) ? 'Ce texte sera effacé' : 'Le blocage sera retiré'} et le logement sera de nouveau libre.`,
      confirmLabel: isJotted(b) ? 'Oui, effacer' : 'Oui, libérer',
      cancelLabel: 'Non, le garder',
      danger: true,
    })
    if (!ok) return
    const { error } = await supabase.from('bookings').delete().eq('id', b.id)
    if (error) return toast(`Le logement n'a pas pu être libéré : ${error.message}`, 'error')
    setSheetId(null)
    toast('Le logement est de nouveau libre.')
    reload()
  }


  const current = (u) => bookings.find((b) => b.unit_id === u.id && isActive(b, t))
  const statusOf = (u) => (u.status === 'maintenance' ? 'maintenance' : current(u) ? 'occupe' : 'disponible')
  const occupied = units.filter((u) => statusOf(u) === 'occupe').length

  const toggleMaintenance = async (u) => {
    const next = u.status === 'maintenance' ? 'disponible' : 'maintenance'
    const { error } = await supabase.from('units').update({ status: next }).eq('id', u.id)
    if (error) return toast(`Le changement n'a pas pu être enregistré : ${error.message}`, 'error')
    toast(next === 'maintenance' ? `${u.name} est maintenant en maintenance.` : `${u.name} est de nouveau disponible.`)
    reload()
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Accueil" subtitle={`Aujourd'hui : ${longDate(t)}`}>
        <button className="btn btn-primary btn-lg" onClick={() => startNew()}><Plus size={18} /> Nouvelle réservation</button>
      </PageHeader>

      {form && (
        <Modal label={form.booking ? 'Modifier la réservation' : 'Nouvelle réservation'} onClose={() => setForm(null)}>
          <BookingForm
            key={form.booking ? form.booking.id : `new-${form.date}-${form.unit_id}`}
            booking={form.booking}
            initialDate={form.date}
            initialUnit={form.unit_id}
            units={units}
            clients={data.clients}
            brokers={data.brokers}
            reloadBrokers={reload}
            onCancel={() => setForm(null)}
            onDone={(_id, info) => {
              toast(form.booking ? 'Les modifications ont été enregistrées.' : info?.hold ? 'Le logement est bloqué pour le courtier.' : 'La réservation a été enregistrée.')
              setForm(null)
              reload()
            }}
          />
        </Modal>
      )}

      {quick && !quick.booking && (
        <Modal label="Réservation rapide" onClose={() => setQuick(null)} width="max-w-md">
          <QuickBooking
            key={`${quick.unit?.id || 'pick'}-${quick.date}`}
            unit={quick.unit}
            units={units}
            date={quick.date}
            bookings={bookings}
            brokers={data.brokers}
            reloadBrokers={reload}
            onCancel={() => setQuick(null)}
            onMore={() => openFull(quick.date, quick.unit?.id)}
            onDone={(_id, info) => { toast(info?.hold ? 'Le logement est bloqué pour le courtier.' : 'La réservation a été enregistrée.'); setQuick(null); reload() }}
          />
        </Modal>
      )}

      {quick && quick.booking && (
        <Modal label="Écrire sur le planning" onClose={() => setQuick(null)} width="max-w-md">
          <QuickNote
            key={quick.booking ? quick.booking.id : `${quick.unit?.id || 'pick'}-${quick.date}`}
            unit={quick.unit}
            units={units}
            date={quick.date}
            booking={quick.booking}
            bookings={bookings}
            onCancel={() => setQuick(null)}
            onMore={() => openFull(quick.date, quick.unit?.id)}
            onDone={(edited) => { toast(edited ? 'Les modifications ont été enregistrées.' : 'C\'est noté sur le planning.'); setQuick(null); reload() }}
          />
        </Modal>
      )}

      {qedit && (
        <Modal label="Modifier la réservation" onClose={() => setQedit(null)} width="max-w-md">
          <QuickBooking
            key={qedit.id}
            booking={qedit}
            units={units}
            bookings={bookings}
            brokers={data.brokers}
            reloadBrokers={reload}
            onCancel={() => setQedit(null)}
            onDone={() => { toast('Les modifications ont été enregistrées.'); setQedit(null); reload() }}
          />
        </Modal>
      )}

      {unitOpen && !form && !quick && !qedit && !sheet && (
        <Modal label="Fiche du logement" onClose={() => setUnitId(null)} width="max-w-xl">
          <UnitSheet
            unit={unitOpen}
            bookings={bookings}
            onOpenBooking={(b) => { setUnitId(null); setSheetId(b.id) }}
            onNew={(u) => { setUnitId(null); setQuick({ unit: u, date: t }) }}
            onToggleMaintenance={async (u) => { await toggleMaintenance(u); setUnitId(null) }}
          />
        </Modal>
      )}

      {sheet && !form && !quick && !qedit && (
        <Modal label="Fiche de la réservation" onClose={() => setSheetId(null)} width="max-w-xl">
          <BookingSheet
            b={sheet}
            onEdit={editBooking}
            onQuick={(b) => { setSheetId(null); setQuick({ unit: b.units, booking: b }) }}
            onDetails={(b) => goBooking(b.id)}
            onRelease={release}
            onArrive={arrive}
            onLeave={leave}
            onSettle={settle}
          />
        </Modal>
      )}

      <Caisse payments={data.payments} bookings={bookings} expenses={expenses} start={data.settings?.caisse_debut} info={info} />

      <Section title="Aujourd'hui" hint="Qui arrive, qui part et qui est déjà sur place.">
        <DayPanel bookings={bookings} day={t} onArrive={arrive} onLeave={leave} />
      </Section>

      <Section title="Planning des logements" hint="Qui occupe quel logement, jour par jour.">
        <button type="button" className="btn btn-primary btn-lg w-full sm:w-auto" onClick={() => setQuick({ unit: null, date: t })}>
          <Pencil size={18} /> Écrire sur le planning
        </button>
        <Planning units={units} bookings={bookings} onFree={(u, d) => { setSheetId(null); setQuick({ unit: u, date: d }) }} onOpen={(b) => setSheetId(b.id)} />
      </Section>


      <Fold title={`Logements (${occupied} occupé${occupied > 1 ? 's' : ''} sur ${units.length})`} hint="Fiche de chaque logement, mise en maintenance.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {units.map((u) => {
            const s = statusOf(u)
            const b = current(u)
            return (
              <div
                key={u.id}
                // Toucher la carte (hors bouton clé) ouvre la fiche du logement
                onClick={(e) => { if (!e.target.closest('button')) setUnitId(u.id) }}
                className="card flex cursor-pointer flex-col gap-1.5 !p-4 transition hover:border-salam-600/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left font-bold" onClick={() => setUnitId(u.id)} aria-label={`Ouvrir la fiche de ${u.name}`}>{u.name}</button>
                  <button
                    onClick={() => toggleMaintenance(u)}
                    disabled={s === 'occupe'}
                    aria-label={u.status === 'maintenance' ? `Remettre ${u.name} en service` : `Mettre ${u.name} en maintenance`}
                    title={u.status === 'maintenance' ? 'Remettre en service' : 'Mettre en maintenance'}
                    className="text-slate-400 hover:text-amber-600 disabled:opacity-30"
                  ><Wrench size={16} /></button>
                </div>
                <p className="text-xs text-slate-500">{u.type}</p>
                <Badge className={BADGE[s]}>{LABEL[s]}</Badge>
                {b && (
                  <div className="text-xs text-slate-600">
                    <p className="flex items-center gap-1.5 font-medium"><span className={`h-2 w-2 shrink-0 rounded-full ${SOURCE[sourceOf(b)].dot}`} /><span className="truncate">{clientName(b)}</span></p>
                    <p>jusqu'au {fdate(b.check_out)}</p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Fold>

    </div>
  )
}
