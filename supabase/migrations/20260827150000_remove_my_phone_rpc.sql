-- ============================================================
-- remove_my_phone(): let a user withdraw their verified number
-- ============================================================
-- GoTrue has no "unset phone" operation. Both {"phone": ""} and
-- {"phone": null} are silently ignored by the admin API (verified against
-- the dev project), and auth.updateUser() treats a phone value as the
-- start of a change-and-verify flow rather than a removal. Without this,
-- a number could be added but never taken back -- which would also make
-- the privacy policy's "remove it at any time" claim untrue, and would
-- leave the number permanently claimed against auth.users' unique index.
--
-- Scoped to auth.uid(), so a caller can only ever clear their own row.
-- Clearing phone_confirmed_at as well makes sync_verified_phone drop the
-- mirrored public.user_phones row, removing them from contact matching.
-- ============================================================

create or replace function public.remove_my_phone()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Not authenticated';
  end if;

  update auth.users
    set phone = null,
        phone_confirmed_at = null,
        phone_change = '',
        phone_change_token = ''
  where id = caller_id;
end
$$;

revoke all on function public.remove_my_phone() from public, anon;
grant execute on function public.remove_my_phone() to authenticated;
