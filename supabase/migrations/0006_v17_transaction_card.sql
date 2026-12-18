alter table public.transactions
  add column if not exists card_id uuid
    references public.credit_cards (id) on delete set null;
