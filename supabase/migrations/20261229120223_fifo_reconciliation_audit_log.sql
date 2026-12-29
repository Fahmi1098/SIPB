-- Preserve FIFO state before controlled reconstruction.
-- The snapshot contains the previous layers, allocations, and non-Kuasi master balances.
create table if not exists public.sipb_fifo_rebuild_audit (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  created_by uuid null,
  reason text not null,
  layers_before jsonb not null,
  allocations_before jsonb not null,
  master_balances_before jsonb not null,
  rebuild_result jsonb null
);

alter table public.sipb_fifo_rebuild_audit enable row level security;
revoke all on table public.sipb_fifo_rebuild_audit from public, anon, authenticated;
revoke all on sequence public.sipb_fifo_rebuild_audit_id_seq from public, anon, authenticated;

comment on table public.sipb_fifo_rebuild_audit is
  'Snapshot sebelum rekonsiliasi FIFO; menyimpan lapisan dan alokasi lama untuk audit dan pemulihan.';
