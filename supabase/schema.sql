-- =============================================================
-- Registrasi Tamu Event — struktur database
-- Cara pakai: Supabase > SQL Editor > New query > tempel semua isi
-- berkas ini > klik RUN. Aman dijalankan lebih dari sekali.
-- =============================================================

create table if not exists public.events (
  id          bigint generated always as identity primary key,
  name        text not null,
  date        text not null default '',
  created_at  timestamptz not null default now()
);

create table if not exists public.guests (
  id             bigint generated always as identity primary key,
  event_id       bigint not null references public.events(id) on delete cascade,
  name           text not null,
  category       text not null default 'VIP',
  code           text not null unique,          -- kode undangan, dibagikan ke tamu
  phone          text,
  rsvp           text check (rsvp in ('yes', 'no')),
  photo_file     text,                          -- lokasi foto wajah di Storage
  token          text unique,                   -- isi QR (rahasia)
  registered_at  timestamptz,
  entered_at     timestamptz,                   -- terisi = QR sudah terpakai
  entered_by     text,
  created_at     timestamptz not null default now()
);

create index if not exists guests_event_idx on public.guests(event_id);

-- Kunci tabel: hanya server aplikasi (service_role key) yang boleh membaca/menulis.
-- Tidak ada policy = pengunjung biasa tidak bisa mengakses data langsung.
alter table public.events enable row level security;
alter table public.guests enable row level security;

-- Tempat penyimpanan foto wajah (PRIVAT, tidak bisa dibuka publik).
insert into storage.buckets (id, name, public)
values ('foto-tamu', 'foto-tamu', false)
on conflict (id) do update set public = false;
