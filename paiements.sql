-- =============================================================================
-- Caisse du jour : journal des paiements reçus
--
--  * Chaque fois que l'avance d'une réservation change (nouvelle réservation,
--    avance modifiée, « solde encaissé »), une ligne est ajoutée ici avec la
--    somme reçue et la date du jour (heure de Dakar).
--  * Une baisse d'avance (correction, remboursement) est notée en négatif.
--  * Si une réservation est supprimée, ses paiements restent (l'argent a bien
--    été reçu ce jour-là) : le nom du client et du logement est gardé.
--  * Le suivi commence le jour où ce script est exécuté.
--
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- =============================================================================

create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid references public.bookings(id) on delete set null,
  amount       numeric(12,0) not null check (amount <> 0),
  payment_mode text,
  label        text,
  paid_on      date not null default (now() at time zone 'Africa/Dakar')::date,
  created_at   timestamptz not null default now()
);

create index if not exists payments_paid_on_idx on public.payments(paid_on);
create index if not exists payments_booking_idx on public.payments(booking_id);

alter table public.payments enable row level security;
drop policy if exists "staff_all" on public.payments;
create policy "staff_all" on public.payments for all to authenticated using (true) with check (true);

-- Note automatiquement l'argent reçu quand l'avance d'une réservation change
create or replace function public.noter_paiement()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  diff  numeric(12,0);
  who   text;
  unit  text;
begin
  diff := coalesce(new.advance, 0) - (case when tg_op = 'INSERT' then 0 else coalesce(old.advance, 0) end);
  if diff = 0 then
    return new;
  end if;

  select trim(first_name || ' ' || last_name) into who from clients where id = new.client_id;
  select name into unit from units where id = new.unit_id;

  insert into payments (booking_id, amount, payment_mode, label)
  values (new.id, diff, new.payment_mode,
          concat_ws(' — ', coalesce(who, nullif(trim(new.note), ''), 'Client'), unit));
  return new;
end;
$$;

drop trigger if exists bookings_noter_paiement on public.bookings;
create trigger bookings_noter_paiement
  after insert or update of advance on public.bookings
  for each row execute function public.noter_paiement();

-- Date de début du suivi (affichée dans l'application)
insert into public.settings (key, value)
values ('caisse_debut', to_char((now() at time zone 'Africa/Dakar')::date, 'YYYY-MM-DD'))
on conflict (key) do nothing;
