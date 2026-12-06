import { jsPDF } from 'jspdf'
import { fcfa, fdate, known, proformaLines } from './utils'

// Information absente (client venu sans pièce, par exemple) : points à remplir à la main sur le contrat imprimé
const BLANK = '..............................'
import { CACHET, SIGNATURE } from './assets'

const GREEN = [31, 77, 58]
const GOLD = [184, 134, 43]
const GREY = [100, 100, 100]
const MM = 0.3528
const m = (n) => fcfa(n).replace(/[\u202f\u00a0]/g, ' ') // espaces insécables non gérés par la police PDF

const newDoc = () => { const d = new jsPDF({ unit: 'mm', format: 'a4' }); d.setLineHeightFactor(1.3); return d }

function header(doc, info, title, sub) {
  doc.setFillColor(...GREEN); doc.rect(0, 0, 210, 6, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(...GREEN); doc.text(info.brand, 15, 20)
  doc.setFontSize(10); doc.setTextColor(30); doc.text(info.name, 15, 26)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY)
  doc.text([`RC : ${info.rc} | NINEA : ${info.ninea}`, info.address, `Tél : ${info.phones}  -  Gérante : ${info.manager}`], 15, 31)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(...GOLD); doc.text(title, 195, 20, { align: 'right' })
  doc.setFontSize(10); doc.setTextColor(30); doc.text(sub, 195, 26, { align: 'right' })
  doc.setDrawColor(...GREEN); doc.setLineWidth(0.8); doc.line(15, 42, 195, 42)
}

function footer(doc, info) {
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setDrawColor(...GREEN); doc.setLineWidth(0.8); doc.line(15, 284, 195, 284)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GREY)
    doc.text(`${info.name} - RC ${info.rc} - NINEA ${info.ninea} - ${info.address}`, 105, 289, { align: 'center' })
  }
}

// Écrit un bloc de texte à partir de y (haut), gère le saut de page, renvoie le nouveau y
function flow(doc, y, text, { size = 10, bold = false, color = 30, x = 15, w = 180, gap = 2 } = {}) {
  doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(...[].concat(color))
  const lines = doc.splitTextToSize(text, w)
  const h = lines.length * size * MM * 1.3
  if (y + h > 278) { doc.addPage(); y = 20 }
  doc.text(lines, x, y + size * MM)
  return y + h + gap
}

// Cachet + signature : bloc de 32 mm de large (même cachet que celui du haut) centré sur cx, haut à y. Renvoie la hauteur utilisée.
// La signature est au milieu, avec le cachet tamponné par-dessus (comme sur la facture papier).
function seal(doc, cx, y) {
  const W = 32, H = W * 2 / 3
  const sw = W, sh = sw * CACHET.h / CACHET.w
  const gw = 18, gh = gw * SIGNATURE.h / SIGNATURE.w
  doc.addImage(SIGNATURE.src, 'PNG', cx - gw / 2, y + (H - gh) / 2, gw, gh)
  doc.addImage(CACHET.src, 'PNG', cx - sw / 2, y + (H - sh) / 2, sw, sh)
  return H
}

// Cachet seul en haut à droite du document, comme sur la facture papier (haut à y)
function topStamp(doc, y) {
  const w = 32, h = w * CACHET.h / CACHET.w
  doc.addImage(CACHET.src, 'PNG', 195 - w, y, w, h)
}

export function buildInvoice(info, b, inv) {
  const doc = newDoc()
  header(doc, info, 'FACTURE', `N° ${inv.number}`)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(30)
  doc.text(`Ziguinchor, le ${fdate(inv.issued_at.slice(0, 10))}`, 195, 49, { align: 'right' })
  topStamp(doc, 53)

  let y = flow(doc, 52, 'Client', { size: 11, bold: true, color: GREEN })
  y = flow(doc, y, [
    `${b.clients.first_name} ${b.clients.last_name}`.trim(),
    known(b.clients.phone) && `Tél : ${b.clients.phone}`,
    known(b.clients.id_number) && `Pièce d'identité : ${b.clients.id_number}`,
  ].filter(Boolean).join('\n'))

  y += 8
  doc.setFillColor(...GREEN); doc.rect(15, y, 180, 8, 'F')
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
  doc.text('Libellé', 18, y + 5.5); doc.text('Séjour', 112, y + 5.5, { align: 'center' })
  doc.text('Nuitées', 148, y + 5.5, { align: 'center' }); doc.text('Montant total', 192, y + 5.5, { align: 'right' })
  y += 8
  doc.setTextColor(30); doc.setFont('helvetica', 'normal')
  const label = doc.splitTextToSize(inv.label, 62)
  doc.text(label, 18, y + 6)
  doc.text(`${fdate(b.check_in)} au ${fdate(b.check_out)}`, 112, y + 6, { align: 'center' })
  doc.text(String(inv.nights), 148, y + 6, { align: 'center' })
  doc.text(m(inv.total), 192, y + 6, { align: 'right' })
  const rowH = Math.max(11, label.length * 5.5 + 5)
  doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(15, y + rowH, 195, y + rowH)

  y += rowH + 12
  doc.setFontSize(10)
  doc.text('Montant total', 120, y); doc.text(m(inv.total), 192, y, { align: 'right' })
  doc.text('Avance versée', 120, y + 7); doc.text(m(inv.advance), 192, y + 7, { align: 'right' })
  doc.setFillColor(...GREEN); doc.rect(115, y + 12, 80, 10, 'F')
  doc.setTextColor(255); doc.setFont('helvetica', 'bold')
  doc.text('Reste à payer', 120, y + 18.5); doc.text(m(Number(inv.total) - Number(inv.advance)), 192, y + 18.5, { align: 'right' })

  flow(doc, y + 34, `Mode de paiement : ${b.payment_mode}. Modes acceptés : Espèces, Orange Money, Virement, Chèque.`, { size: 9, color: GREY })

  let sy = y + 52
  if (sy > 235) { doc.addPage(); sy = 25 }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(30)
  doc.text('La direction', 155, sy, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY)
  doc.text(info.manager, 155, sy + 5, { align: 'center' })
  seal(doc, 155, sy + 8)
  footer(doc, info)
  return doc
}

// Facture proforma : devis avant réservation (pas une vraie facture)
export function buildProforma(info, p) {
  const doc = newDoc()
  const balance = Number(p.total_amount) - Number(p.deposit)
  header(doc, info, 'FACTURE PROFORMA', `N° ${p.number}`)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(30)
  doc.text(`Ziguinchor, le ${fdate(p.created_at.slice(0, 10))}`, 195, 49, { align: 'right' })
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...GOLD)
  doc.text(`Valable jusqu'au ${fdate(p.valid_until)}`, 195, 54, { align: 'right' })

  let y = flow(doc, 52, 'Client', { size: 11, bold: true, color: GREEN })
  y = flow(doc, y, `${[p.first_name, p.last_name].filter(Boolean).join(' ')}${p.phone ? `\nTél : ${p.phone}` : ''}`)

  y += 8
  doc.setFillColor(...GREEN); doc.rect(15, y, 180, 8, 'F')
  doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
  doc.text('Libellé', 18, y + 5.5); doc.text('Séjour', 90, y + 5.5, { align: 'center' })
  doc.text('Nuitées', 119, y + 5.5, { align: 'center' }); doc.text('Prix / nuit', 146, y + 5.5, { align: 'center' }); doc.text('Montant', 192, y + 5.5, { align: 'right' })
  y += 8
  doc.setTextColor(30); doc.setFont('helvetica', 'normal')
  // Une ligne par logement (un seul pour les anciens proformas)
  for (const l of proformaLines(p)) {
    const label = doc.splitTextToSize(l.adjust ? l.unit_label : `Séjour - ${l.unit_label}`, 44)
    const rowH = Math.max(11, label.length * 5.5 + 5)
    if (y + rowH > 255) { doc.addPage(); y = 25 }
    doc.text(label, 18, y + 6)
    if (!l.adjust) {
      doc.text(`${fdate(p.check_in)} au ${fdate(p.check_out)}`, 90, y + 6, { align: 'center' })
      doc.text(String(p.nights), 119, y + 6, { align: 'center' })
      doc.text(m(l.price), 146, y + 6, { align: 'center' })
    }
    doc.text(m(l.amount), 192, y + 6, { align: 'right' })
    doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(15, y + rowH, 195, y + rowH)
    y += rowH
  }

  y += 12
  if (y > 215) { doc.addPage(); y = 25 }
  doc.setFontSize(10)
  doc.text('Montant total', 120, y); doc.text(m(p.total_amount), 192, y, { align: 'right' })
  if (Number(p.deposit) > 0) {
    doc.text('Acompte demandé', 120, y + 7); doc.text(m(p.deposit), 192, y + 7, { align: 'right' })
    doc.setFillColor(...GREEN); doc.rect(115, y + 12, 80, 10, 'F')
    doc.setTextColor(255); doc.setFont('helvetica', 'bold')
    doc.text('Reste à payer ensuite', 120, y + 18.5); doc.text(m(balance), 192, y + 18.5, { align: 'right' })
  } else {
    doc.setFillColor(...GREEN); doc.rect(115, y + 5, 80, 10, 'F')
    doc.setTextColor(255); doc.setFont('helvetica', 'bold')
    doc.text('Total à payer', 120, y + 11.5); doc.text(m(p.total_amount), 192, y + 11.5, { align: 'right' })
  }

  let ny = flow(doc, y + 34, "Ce document est une facture proforma : il ne vaut pas facture définitive. La réservation n'est confirmée qu'après accord de la direction" + (Number(p.deposit) > 0 ? " et réception de l'acompte." : '.'), { size: 9, color: GREY })
  ny = flow(doc, ny, `Modes de paiement acceptés : Espèces, Orange Money, Wave, Virement, Chèque.`, { size: 9, color: GREY })
  if (p.note) ny = flow(doc, ny, p.note, { size: 9, color: GREY })

  let sy = Math.max(y + 56, ny + 8)
  if (sy > 235) { doc.addPage(); sy = 25 }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(30)
  doc.text('La direction', 155, sy, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY)
  doc.text(info.manager, 155, sy + 5, { align: 'center' })
  seal(doc, 155, sy + 8)
  footer(doc, info)
  return doc
}

const RULES = (max) => [
  ['Respect des lieux', "Le client s'engage à user du logement et de son mobilier avec soin et à les restituer en bon état. Toute dégradation est à sa charge."],
  ['Nuisances sonores', 'Le calme doit être respecté à tout moment, notamment la nuit, afin de ne pas troubler les autres occupants et le voisinage.'],
  ['Capacité maximale', `Le nombre d'occupants ne peut pas dépasser la capacité du logement : ${max} personne${max > 1 ? 's' : ''}.`],
  ['Responsabilités', "La direction décline toute responsabilité en cas de perte ou de vol d'effets personnels. Le client répond des dommages causés par lui-même ou ses visiteurs."],
]
export { RULES }

export function buildContract(info, b) {
  const doc = newDoc()
  const balance = Number(b.total_amount) - Number(b.advance)
  header(doc, info, 'CONTRAT DE RÉSERVATION', `Réf. ${b.id.slice(0, 8).toUpperCase()}`)
  topStamp(doc, 47)
  let y = flow(doc, 50, `Entre : ${info.name} / ${info.brand}, représenté par ${info.manager}, gérante (le bailleur),`, { w: 140 })
  y = flow(doc, y, `Et : ${`${b.clients.first_name} ${b.clients.last_name}`.trim()}, tél. ${known(b.clients.phone) ? b.clients.phone : BLANK}, pièce d'identité n° ${known(b.clients.id_number) ? b.clients.id_number : BLANK} (le client).`, { gap: 6, w: 140 })

  y = flow(doc, y, 'Article 1 - Objet et prix', { size: 11, bold: true, color: GREEN })
  y = flow(doc, y, `Réservation du logement ${b.units.name} (${b.units.type}) du ${fdate(b.check_in)} au ${fdate(b.check_out)}, soit ${b.nights} nuitée${b.nights > 1 ? 's' : ''}.`, { gap: 1 })
  y = flow(doc, y, `- Montant total : ${m(b.total_amount)}`, { gap: 0.5 })
  y = flow(doc, y, `- Avance versée : ${m(b.advance)}`, { gap: 0.5 })
  y = flow(doc, y, `- Solde à payer : ${m(balance)} (${b.payment_mode})`, { gap: 6 })

  y = flow(doc, y, "Article 2 - Conditions d'annulation", { size: 11, bold: true, color: GREEN })
  y = flow(doc, y, "- Annulation 48 h avant l'arrivée : remboursement de 50 % à 100 % des sommes versées.", { gap: 1 })
  y = flow(doc, y, "- Annulation moins de 24 h avant l'arrivée : aucun remboursement.", { gap: 6 })

  y = flow(doc, y, 'Article 3 - Règlement intérieur', { size: 11, bold: true, color: GREEN })
  RULES(b.units.max_guests).forEach(([t, d]) => { y = flow(doc, y, `${t} : ${d}`, { gap: 2.5 }) })

  if (y > 215) { doc.addPage(); y = 20 }
  y += 12
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(30)
  doc.text('Le bailleur', 55, y, { align: 'center' }); doc.text('Le client', 155, y, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY)
  doc.text(info.manager, 55, y + 5, { align: 'center' }); doc.text('« Lu et approuvé »', 155, y + 5, { align: 'center' })
  const sh = seal(doc, 55, y + 8)
  doc.setDrawColor(150); doc.setLineWidth(0.3); doc.line(25, y + 9 + sh, 85, y + 9 + sh); doc.line(125, y + 9 + sh, 185, y + 9 + sh)
  footer(doc, info)
  return doc
}

// Partage (WhatsApp, Fichiers…) sur téléphone, téléchargement sinon
export async function sharePdf(doc, filename) {
  const file = new File([doc.output('blob')], filename, { type: 'application/pdf' })
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return } catch (e) { if (e.name === 'AbortError') return }
  }
  doc.save(filename)
}

// ---------- Feuille de caisse ----------
// r = { from, to, ins: [{ at, label, mode, amount }], outs: [{ at, label, amount }], days: [{ day, received, spent }],
//       byMode: [[mode, montant]], cashIn, counted (nombre ou null) }
export function buildCaisse(info, r) {
  const doc = newDoc()
  const oneDay = r.from === r.to
  header(doc, info, 'Feuille de caisse', oneDay ? `Journée du ${fdate(r.from)}` : `Du ${fdate(r.from)} au ${fdate(r.to)}`)
  const received = r.ins.reduce((s, x) => s + x.amount, 0)
  const spent = r.outs.reduce((s, x) => s + x.amount, 0)
  const balance = received - spent

  // Ligne de tableau : cols = [{ t, x, align, w }] ; gère le saut de page
  const row = (y, cols, { bold = false, fill = null, size = 9.5 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size)
    const lines = cols.map((c) => (c.w ? doc.splitTextToSize(String(c.t), c.w) : [String(c.t)]))
    const h = Math.max(...lines.map((l) => l.length)) * size * MM * 1.3 + 2.5
    if (y + h > 278) { doc.addPage(); y = 20 }
    if (fill) { doc.setFillColor(...fill); doc.rect(15, y, 180, h, 'F') }
    doc.setTextColor(30)
    cols.forEach((c, i) => doc.text(lines[i], c.x, y + 1.5 + size * MM, { align: c.align || 'left' }))
    doc.setDrawColor(220); doc.setLineWidth(0.2); doc.line(15, y + h, 195, y + h)
    return y + h
  }
  const title = (y, t) => { if (y > 260) { doc.addPage(); y = 20 } return flow(doc, y + 4, t, { size: 12, bold: true, color: GREEN, gap: 2 }) }
  const LIGHT = [240, 245, 242]

  // Résumé
  let y = 48
  doc.setFillColor(...LIGHT); doc.rect(15, y, 180, 24, 'F')
  const box = (x, label, value, color) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY); doc.text(label, x, y + 8, { align: 'center' })
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...color); doc.text(m(value), x, y + 16, { align: 'center' })
  }
  box(45, 'Argent reçu', received, GREEN)
  box(105, 'Dépenses', spent, [185, 28, 28])
  box(165, oneDay ? 'Solde du jour' : 'Solde de la période', balance, balance >= 0 ? GREEN : [185, 28, 28])
  y += 28
  if (r.byMode.length) y = flow(doc, y, `Détail de l'argent reçu : ${r.byMode.map(([k, v]) => `${k} ${m(v)}`).join('  -  ')}`, { size: 9, color: GREY })

  if (oneDay) {
    y = title(y, `Entrées (${r.ins.length})`)
    y = row(y, [{ t: 'Heure', x: 17 }, { t: 'Client - logement', x: 35 }, { t: 'Moyen', x: 135 }, { t: 'Montant', x: 193, align: 'right' }], { bold: true, fill: LIGHT })
    if (!r.ins.length) y = row(y, [{ t: 'Aucune entrée', x: 35 }])
    r.ins.forEach((x) => { y = row(y, [{ t: x.at, x: 17 }, { t: x.label, x: 35, w: 95 }, { t: x.mode || '', x: 135 }, { t: m(x.amount), x: 193, align: 'right' }]) })

    y = title(y, `Dépenses (${r.outs.length})`)
    y = row(y, [{ t: 'Heure', x: 17 }, { t: 'Dépense', x: 35 }, { t: 'Montant', x: 193, align: 'right' }], { bold: true, fill: LIGHT })
    if (!r.outs.length) y = row(y, [{ t: 'Aucune dépense', x: 35 }])
    r.outs.forEach((x) => { y = row(y, [{ t: x.at, x: 17 }, { t: x.label, x: 35, w: 135 }, { t: m(x.amount), x: 193, align: 'right' }]) })

    // Comptage des espèces : rempli dans l'application, ou laissé en pointillés pour être écrit à la main
    y = title(y, 'Comptage des espèces')
    const cashExpected = r.cashIn - spent
    y = row(y, [{ t: 'Espèces attendues (espèces reçues - dépenses)', x: 17 }, { t: m(cashExpected), x: 193, align: 'right' }])
    y = row(y, [{ t: 'Espèces comptées dans la caisse', x: 17 }, { t: r.counted == null ? '........................' : m(r.counted), x: 193, align: 'right' }])
    const gap = r.counted == null ? null : r.counted - cashExpected
    y = row(y, [{ t: 'Écart', x: 17 }, { t: gap == null ? '........................' : `${gap > 0 ? '+ ' : ''}${m(gap)}${gap === 0 ? ' (juste)' : gap < 0 ? ' (manque)' : ' (en trop)'}`, x: 193, align: 'right' }], { bold: true })
  } else {
    y = title(y, 'Jour par jour')
    y = row(y, [{ t: 'Date', x: 17 }, { t: 'Reçu', x: 95, align: 'right' }, { t: 'Dépenses', x: 145, align: 'right' }, { t: 'Solde', x: 193, align: 'right' }], { bold: true, fill: LIGHT })
    r.days.forEach((d) => { y = row(y, [{ t: fdate(d.day), x: 17 }, { t: m(d.received), x: 95, align: 'right' }, { t: m(d.spent), x: 145, align: 'right' }, { t: m(d.received - d.spent), x: 193, align: 'right' }]) })
    y = row(y, [{ t: 'Total', x: 17 }, { t: m(received), x: 95, align: 'right' }, { t: m(spent), x: 145, align: 'right' }, { t: m(balance), x: 193, align: 'right' }], { bold: true, fill: LIGHT })

    // Dépenses regroupées par catégorie
    const cats = Object.entries(r.outs.reduce((acc, x) => { acc[x.cat] = (acc[x.cat] || 0) + x.amount; return acc }, {}))
    if (cats.length) {
      y = title(y, 'Dépenses par catégorie')
      cats.forEach(([k, v]) => { y = row(y, [{ t: k, x: 17 }, { t: m(v), x: 193, align: 'right' }]) })
    }
  }

  if (r.note) y = flow(doc, y + 3, r.note, { size: 8.5, color: GREY })

  // Signature de la gérante, écrite à la main
  if (y > 245) { doc.addPage(); y = 25 }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(30)
  doc.text('Signature de la gérante', 155, y + 12, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GREY)
  doc.text(info.manager, 155, y + 17, { align: 'center' })
  doc.setDrawColor(150); doc.setLineWidth(0.3); doc.line(125, y + 34, 185, y + 34)
  doc.setFontSize(8); doc.text(`Imprimé le ${new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Dakar' })}`, 15, y + 34)
  footer(doc, info)
  return doc
}
