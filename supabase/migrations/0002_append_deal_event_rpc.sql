-- Atomic single-transaction event append with row locking and optimistic
-- chain-head verification so concurrent writes cannot fork the hash chain.

create or replace function public.append_deal_event(
  p_deal_id uuid,
  p_seq integer,
  p_prev_hash text,
  p_type text,
  p_actor text,
  p_payload jsonb,
  p_evidence_path text,
  p_evidence_hash text,
  p_hash text,
  p_created_at timestamptz,
  p_new_status text default null
)
returns public.deal_events
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deal_exists boolean;
  v_last_seq integer;
  v_last_hash text;
  v_inserted public.deal_events;
begin
  -- Serialize all event appends for this deal inside the transaction.
  select true into v_deal_exists
  from public.deals
  where id = p_deal_id
  for update;

  if not found then
    raise exception 'Deal % not found', p_deal_id
      using errcode = 'P0002';
  end if;

  select seq, hash into v_last_seq, v_last_hash
  from public.deal_events
  where deal_id = p_deal_id
  order by seq desc
  limit 1;

  if not found then
    v_last_seq := 0;
    v_last_hash := repeat('0', 64);
  end if;

  if p_seq <> v_last_seq + 1 or p_prev_hash <> v_last_hash then
    raise exception 'Event ledger head moved (expected seq %, prev_hash %; got seq %, prev_hash %)',
      v_last_seq + 1, v_last_hash, p_seq, p_prev_hash
      using errcode = '40001';
  end if;

  insert into public.deal_events (
    deal_id,
    seq,
    type,
    actor,
    payload,
    evidence_path,
    evidence_hash,
    prev_hash,
    hash,
    created_at
  ) values (
    p_deal_id,
    p_seq,
    p_type,
    p_actor,
    coalesce(p_payload, '{}'::jsonb),
    p_evidence_path,
    p_evidence_hash,
    p_prev_hash,
    p_hash,
    p_created_at
  )
  returning * into v_inserted;

  if p_new_status is not null then
    update public.deals
    set status = p_new_status
    where id = p_deal_id;
  end if;

  return v_inserted;
end;
$$;

-- Only server routes using service_role may append events.
revoke all on function public.append_deal_event(
  uuid, integer, text, text, text, jsonb, text, text, text, timestamptz, text
) from public, anon, authenticated;

grant execute on function public.append_deal_event(
  uuid, integer, text, text, text, jsonb, text, text, text, timestamptz, text
) to service_role;
