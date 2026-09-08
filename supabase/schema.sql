


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."event_admission_type" AS ENUM (
    'walk_in',
    'reserve',
    'ticket_paid',
    'pwyw',
    'door'
);


ALTER TYPE "public"."event_admission_type" OWNER TO "postgres";


CREATE TYPE "public"."event_category" AS ENUM (
    'music',
    'nightlife',
    'comedy',
    'theater',
    'film',
    'art',
    'food',
    'sports',
    'wellness',
    'talk',
    'community',
    'outdoors',
    'market',
    'kids',
    'fashion',
    'volunteer'
);


ALTER TYPE "public"."event_category" OWNER TO "postgres";


CREATE TYPE "public"."event_source" AS ENUM (
    'nyc_gov',
    'user_created',
    'ticketmaster',
    'atlas',
    'nypl',
    'bpl',
    'qpl',
    'nyhs',
    'bbg',
    'green_wood',
    'symphony_space',
    'tiny_cupboard',
    'brooklyn_comedy_collective',
    'ucb',
    'xanadu',
    'house_of_yes',
    'littlefield',
    'secret_science_club',
    'freddys',
    'other_half',
    'threes',
    'bohemian_hall',
    'barbes',
    'viewcy',
    'screen_slate',
    'nyc_parks',
    'elsewhere',
    'public_records'
);


ALTER TYPE "public"."event_source" OWNER TO "postgres";


CREATE TYPE "public"."event_visibility" AS ENUM (
    'friends_only',
    'friends_of_friends',
    'public'
);


ALTER TYPE "public"."event_visibility" OWNER TO "postgres";


CREATE TYPE "public"."friendship_status" AS ENUM (
    'pending',
    'accepted'
);


ALTER TYPE "public"."friendship_status" OWNER TO "postgres";


CREATE TYPE "public"."interest_status" AS ENUM (
    'going',
    'interested'
);


ALTER TYPE "public"."interest_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_phone_invite"("target_hash" "text") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  caller uuid := auth.uid();
  existing record;
  new_token uuid;
  new_expiry timestamptz := now() + interval '14 days';
begin
  if caller is null then
    return json_build_object('status', 'unauthenticated');
  end if;
  if target_hash !~ '^[0-9a-f]{64}$' then
    return json_build_object('status', 'invalid');
  end if;

  select token, expires_at, redeemed_by into existing
    from public.invite_links
    where user_id = caller and target_phone_sha256 = target_hash;

  if existing.token is not null then
    if existing.redeemed_by is not null then
      return json_build_object('status', 'already_redeemed', 'redeemed_by', existing.redeemed_by);
    end if;
    if existing.expires_at > now() then
      return json_build_object('status', 'success', 'token', existing.token, 'expires_at', existing.expires_at);
    end if;
    update public.invite_links
      set token = gen_random_uuid(), expires_at = new_expiry
      where user_id = caller and target_phone_sha256 = target_hash
      returning token into new_token;
    return json_build_object('status', 'success', 'token', new_token, 'expires_at', new_expiry);
  end if;

  insert into public.invite_links (user_id, target_phone_sha256, expires_at)
    values (caller, target_hash, new_expiry)
    returning token into new_token;
  return json_build_object('status', 'success', 'token', new_token, 'expires_at', new_expiry);
end;
$_$;


ALTER FUNCTION "public"."create_phone_invite"("target_hash" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."event_ingest_queue_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end
$$;


ALTER FUNCTION "public"."event_ingest_queue_touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."friend_ids_of_viewer"() RETURNS SETOF "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select case
    when requester_id = auth.uid() then addressee_id
    else requester_id
  end
  from public.friendships
  where status = 'accepted'
    and (requester_id = auth.uid() or addressee_id = auth.uid());
$$;


ALTER FUNCTION "public"."friend_ids_of_viewer"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generate_profile_code"() RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  candidate text;
begin
  loop
    candidate := left(
      regexp_replace(encode(extensions.gen_random_bytes(18), 'base64'), '[^A-Za-z0-9]', '', 'g'),
      16
    );
    if length(candidate) = 16
       and not exists (select 1 from public.profile_links where code = candidate) then
      return candidate;
    end if;
  end loop;
end;
$$;


ALTER FUNCTION "public"."generate_profile_code"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_friend_and_fof_user_ids"() RETURNS TABLE("user_id" "uuid", "relation" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return;
  end if;

  return query
    with my_friends as (
      select case
        when requester_id = caller_id then addressee_id
        else requester_id
      end as friend_id
      from public.friendships
      where status = 'accepted'
        and (requester_id = caller_id or addressee_id = caller_id)
    ),
    my_blocks as (
      select blocked_id as other_id from public.user_blocks where blocker_id = caller_id
      union
      select blocker_id as other_id from public.user_blocks where blocked_id = caller_id
    ),
    bridging_friends as (
      select f.friend_id
      from my_friends f
      join public.users u on u.id = f.friend_id
      where u.is_bridge = true
        and f.friend_id not in (select other_id from my_blocks)
    ),
    fofs as (
      select distinct case
        when fs.requester_id in (select friend_id from bridging_friends) then fs.addressee_id
        else fs.requester_id
      end as fof_id
      from public.friendships fs
      where fs.status = 'accepted'
        and (
          fs.requester_id in (select friend_id from bridging_friends)
          or fs.addressee_id in (select friend_id from bridging_friends)
        )
    )
    select mf.friend_id as user_id, 'friend'::text as relation
    from my_friends mf
    where mf.friend_id not in (select other_id from my_blocks)
    union all
    select f.fof_id as user_id, 'fof'::text as relation
    from fofs f
    join public.users u on u.id = f.fof_id
    where f.fof_id != caller_id
      and f.fof_id not in (select friend_id from my_friends)
      and f.fof_id not in (select other_id from my_blocks)
      and u.is_discoverable = true;
end;
$$;


ALTER FUNCTION "public"."get_friend_and_fof_user_ids"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") RETURNS TABLE("user_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  caller_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null or target_user_id = caller_id then
    return;
  end if;

  return query
    with my_friends as (
      select case
        when requester_id = caller_id then addressee_id
        else requester_id
      end as friend_id
      from public.friendships
      where status = 'accepted'
        and (requester_id = caller_id or addressee_id = caller_id)
    ),
    their_friends as (
      select case
        when requester_id = target_user_id then addressee_id
        else requester_id
      end as friend_id
      from public.friendships
      where status = 'accepted'
        and (requester_id = target_user_id or addressee_id = target_user_id)
    ),
    my_blocks as (
      select blocked_id as other_id from public.user_blocks where blocker_id = caller_id
      union
      select blocker_id as other_id from public.user_blocks where blocked_id = caller_id
    )
    select f.friend_id as user_id
    from my_friends f
    where f.friend_id in (select friend_id from their_friends)
      and f.friend_id not in (select other_id from my_blocks);
end;
$$;


ALTER FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_or_create_profile_code"() RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  caller uuid := auth.uid();
  result text;
begin
  if caller is null then
    raise exception 'unauthenticated';
  end if;
  select code into result from public.profile_links where user_id = caller;
  if result is null then
    insert into public.profile_links (user_id, code)
      values (caller, public.generate_profile_code())
      returning code into result;
  end if;
  return result;
end;
$$;


ALTER FUNCTION "public"."get_or_create_profile_code"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  insert into public.users (id, email, name)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1)
    )
  );
  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."invite_preview"("invite_token" "uuid") RETURNS json
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select json_build_object(
    'name', u.name,
    'profile_photo_url', u.profile_photo_url,
    'kind', case when il.target_phone_sha256 is null then 'generic' else 'phone' end,
    'expired', il.expires_at is not null and il.expires_at < now(),
    'redeemed', il.redeemed_by is not null
  )
  from public.invite_links il
  join public.users u on u.id = il.user_id
  where il.token = invite_token;
$$;


ALTER FUNCTION "public"."invite_preview"("invite_token" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."profile_by_code"("code_in" "text") RETURNS json
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select json_build_object('id', u.id, 'name', u.name, 'profile_photo_url', u.profile_photo_url)
  from public.profile_links pl
  join public.users u on u.id = pl.user_id
  where pl.code = code_in and pl.enabled;
$$;


ALTER FUNCTION "public"."profile_by_code"("code_in" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  inviter_id uuid;
  target_hash text;
  caller_id uuid;
  existing_row record;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return json_build_object('status', 'unauthenticated');
  end if;

  select user_id, target_phone_sha256 into inviter_id, target_hash
    from public.invite_links where token = invite_token;
  if inviter_id is null then
    return json_build_object('status', 'invalid');
  end if;

  if target_hash is not null then
    return json_build_object('status', 'phone_required', 'inviter_id', inviter_id);
  end if;

  if inviter_id = caller_id then
    return json_build_object('status', 'self');
  end if;

  select id, status into existing_row
    from public.friendships
    where (requester_id = caller_id and addressee_id = inviter_id)
       or (requester_id = inviter_id and addressee_id = caller_id)
    limit 1;

  if existing_row.status = 'accepted' then
    return json_build_object('status', 'already_friends', 'inviter_id', inviter_id);
  end if;

  if existing_row.id is not null then
    update public.friendships
      set status = 'accepted', accepted_at = now()
      where id = existing_row.id;
  else
    insert into public.friendships (requester_id, addressee_id, status, accepted_at)
      values (caller_id, inviter_id, 'accepted', now());
  end if;

  return json_build_object('status', 'success', 'inviter_id', inviter_id);
end;
$$;


ALTER FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."remove_my_phone"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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


ALTER FUNCTION "public"."remove_my_phone"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rotate_profile_code"() RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  caller uuid := auth.uid();
  result text;
begin
  if caller is null then
    raise exception 'unauthenticated';
  end if;
  insert into public.profile_links (user_id, code)
    values (caller, public.generate_profile_code())
    on conflict (user_id) do update
      set code = excluded.code, rotated_at = now()
    returning code into result;
  return result;
end;
$$;


ALTER FUNCTION "public"."rotate_profile_code"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sweep_unseen_events"("src" "text", "window_start" timestamp with time zone, "window_end" timestamp with time zone, "run_started_at" timestamp with time zone) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  n integer;
begin
  if src not in ('nyc_gov', 'ticketmaster') then
    raise exception 'sweep_unseen_events: source % is not sweepable', src;
  end if;
  update public.events
     set hidden_at = now()
   where source = src::public.event_source
     and hidden_at is null
     and date >= window_start
     and date <  window_end
     and (last_seen_at is null or last_seen_at < run_started_at);
  get diagnostics n = row_count;
  return n;
end;
$$;


ALTER FUNCTION "public"."sweep_unseen_events"("src" "text", "window_start" timestamp with time zone, "window_end" timestamp with time zone, "run_started_at" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_verified_phone"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  e164 text;
begin
  -- Unconfirmed or removed number: drop any mirrored row.
  if new.phone is null or new.phone = '' or new.phone_confirmed_at is null then
    delete from public.user_phones where user_id = new.id;
    return new;
  end if;

  e164 := case
    when left(new.phone, 1) = '+' then new.phone
    else '+' || new.phone
  end;

  -- Ignore anything that isn't a plausible E.164 number rather than
  -- tripping the CHECK constraint and failing the auth write.
  if e164 !~ '^\+[1-9]\d{1,14}$' then
    return new;
  end if;

  insert into public.user_phones (user_id, phone_e164, phone_verified_at)
  values (new.id, e164, new.phone_confirmed_at)
  on conflict (user_id) do update
    set phone_e164 = excluded.phone_e164,
        phone_verified_at = excluded.phone_verified_at;

  return new;
end
$_$;


ALTER FUNCTION "public"."sync_verified_phone"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_notify_friend_request"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  -- Only fire for new pending requests, not accepted (which is an UPDATE).
  if NEW.status <> 'pending' then return NEW; end if;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/notify-friend-request',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    body := jsonb_build_object('friendship_id', NEW.id)
  );
  return NEW;
end;
$$;


ALTER FUNCTION "public"."trigger_notify_friend_request"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_notify_rsvp_to_my_event"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  creator_id uuid;
begin
  -- Only notify the event creator, and skip self-RSVPs (event creator
  -- auto-RSVPs their own event on create).
  select created_by into creator_id from public.events where id = NEW.event_id;
  if creator_id is null or creator_id = NEW.user_id then return NEW; end if;
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/notify-rsvp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    body := jsonb_build_object('event_id', NEW.event_id, 'rsvp_user_id', NEW.user_id, 'creator_id', creator_id)
  );
  return NEW;
end;
$$;


ALTER FUNCTION "public"."trigger_notify_rsvp_to_my_event"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."trigger_notify_share"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'supabase_url') || '/functions/v1/notify-share',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_key')
    ),
    body := jsonb_build_object('share_id', NEW.id)
  );
  return NEW;
end;
$$;


ALTER FUNCTION "public"."trigger_notify_share"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."user_phones_set_sha256"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  new.phone_sha256 = encode(extensions.digest(new.phone_e164, 'sha256'), 'hex');
  new.updated_at = now();
  return new;
end
$$;


ALTER FUNCTION "public"."user_phones_set_sha256"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."contact_sync_log" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "synced_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "match_count" integer DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."contact_sync_log" OWNER TO "postgres";


ALTER TABLE "public"."contact_sync_log" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."contact_sync_log_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."event_ingest_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source" "public"."event_source" NOT NULL,
    "external_id" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "candidate" "jsonb" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "retry_count" integer DEFAULT 0 NOT NULL,
    "next_retry_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "event_ingest_queue_kind_check" CHECK (("kind" = ANY (ARRAY['classify'::"text", 'extract'::"text"]))),
    CONSTRAINT "event_ingest_queue_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'failed_permanent'::"text"])))
);


ALTER TABLE "public"."event_ingest_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_interests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "event_id" "uuid" NOT NULL,
    "status" "public"."interest_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."event_interests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_shares" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sender_id" "uuid" NOT NULL,
    "recipient_id" "uuid" NOT NULL,
    "event_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "read_at" timestamp with time zone,
    CONSTRAINT "event_shares_check" CHECK (("sender_id" <> "recipient_id"))
);


ALTER TABLE "public"."event_shares" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "date" timestamp with time zone NOT NULL,
    "venue_name" "text",
    "borough" "text",
    "cover_image_url" "text",
    "external_url" "text",
    "source" "public"."event_source" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "external_id" "text",
    "latitude" double precision,
    "longitude" double precision,
    "neighborhood" "text",
    "series_id" "uuid",
    "street_address" "text",
    "admission_type" "public"."event_admission_type",
    "visibility" "public"."event_visibility" DEFAULT 'public'::"public"."event_visibility" NOT NULL,
    "category" "public"."event_category",
    "last_seen_at" timestamp with time zone,
    "hidden_at" timestamp with time zone,
    "cancelled_at" timestamp with time zone
);


ALTER TABLE "public"."events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."friendships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "requester_id" "uuid" NOT NULL,
    "addressee_id" "uuid" NOT NULL,
    "status" "public"."friendship_status" DEFAULT 'pending'::"public"."friendship_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "accepted_at" timestamp with time zone
);


ALTER TABLE "public"."friendships" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."invite_links" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "target_phone_sha256" "text",
    "expires_at" timestamp with time zone,
    "redeemed_by" "uuid",
    "redeemed_at" timestamp with time zone,
    CONSTRAINT "invite_links_target_hash_format" CHECK ((("target_phone_sha256" IS NULL) OR ("target_phone_sha256" ~ '^[0-9a-f]{64}$'::"text")))
);


ALTER TABLE "public"."invite_links" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notification_preferences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "notification_type" "text" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "notification_preferences_notification_type_check" CHECK (("notification_type" = ANY (ARRAY['share'::"text", 'friend_request'::"text", 'rsvp'::"text"])))
);


ALTER TABLE "public"."notification_preferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notification_tokens" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "token" "text" NOT NULL,
    "platform" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_used_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "notification_tokens_platform_check" CHECK (("platform" = ANY (ARRAY['ios'::"text", 'android'::"text"])))
);


ALTER TABLE "public"."notification_tokens" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profile_links" (
    "user_id" "uuid" NOT NULL,
    "code" "text" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "rotated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "profile_links_code_format" CHECK (("code" ~ '^[A-Za-z0-9]{16,}$'::"text"))
);


ALTER TABLE "public"."profile_links" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."series" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "cadence" "text",
    "venue_name" "text",
    "cover_image_url" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "slug" "text"
);


ALTER TABLE "public"."series" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sync_runs" (
    "id" bigint NOT NULL,
    "source" "text" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "finished_at" timestamp with time zone,
    "ok" boolean,
    "fetched" integer DEFAULT 0 NOT NULL,
    "upserted" integer DEFAULT 0 NOT NULL,
    "cancelled" integer DEFAULT 0 NOT NULL,
    "hidden" integer DEFAULT 0 NOT NULL,
    "geocode_failed" integer DEFAULT 0 NOT NULL,
    "filtered" integer DEFAULT 0 NOT NULL,
    "swept" boolean DEFAULT false NOT NULL,
    "sweep_skipped_reason" "text",
    "error" "text"
);


ALTER TABLE "public"."sync_runs" OWNER TO "postgres";


ALTER TABLE "public"."sync_runs" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."sync_runs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."user_blocks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "blocker_id" "uuid" NOT NULL,
    "blocked_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_blocks_check" CHECK (("blocker_id" <> "blocked_id"))
);


ALTER TABLE "public"."user_blocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_phones" (
    "user_id" "uuid" NOT NULL,
    "phone_e164" "text" NOT NULL,
    "phone_sha256" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "phone_verified_at" timestamp with time zone NOT NULL,
    CONSTRAINT "user_phones_e164_format" CHECK (("phone_e164" ~ '^\+[1-9]\d{1,14}$'::"text"))
);


ALTER TABLE "public"."user_phones" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "name" "text" NOT NULL,
    "bio" "text",
    "profile_photo_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_bridge" boolean DEFAULT true NOT NULL,
    "is_discoverable" boolean DEFAULT true NOT NULL,
    "last_seen_at" timestamp with time zone,
    "email_sha256" "text" GENERATED ALWAYS AS ("encode"("extensions"."digest"("lower"("btrim"("email")), 'sha256'::"text"), 'hex'::"text")) STORED
);


ALTER TABLE "public"."users" OWNER TO "postgres";


ALTER TABLE ONLY "public"."contact_sync_log"
    ADD CONSTRAINT "contact_sync_log_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_ingest_queue"
    ADD CONSTRAINT "event_ingest_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_ingest_queue"
    ADD CONSTRAINT "event_ingest_queue_source_external_id_key" UNIQUE ("source", "external_id");



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_user_id_event_id_key" UNIQUE ("user_id", "event_id");



ALTER TABLE ONLY "public"."event_shares"
    ADD CONSTRAINT "event_shares_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_shares"
    ADD CONSTRAINT "event_shares_sender_id_recipient_id_event_id_key" UNIQUE ("sender_id", "recipient_id", "event_id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_source_external_id_key" UNIQUE ("source", "external_id");



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invite_links"
    ADD CONSTRAINT "invite_links_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."invite_links"
    ADD CONSTRAINT "invite_links_token_key" UNIQUE ("token");



ALTER TABLE ONLY "public"."notification_preferences"
    ADD CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notification_preferences"
    ADD CONSTRAINT "notification_preferences_user_id_notification_type_key" UNIQUE ("user_id", "notification_type");



ALTER TABLE ONLY "public"."notification_tokens"
    ADD CONSTRAINT "notification_tokens_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notification_tokens"
    ADD CONSTRAINT "notification_tokens_user_id_token_key" UNIQUE ("user_id", "token");



ALTER TABLE ONLY "public"."profile_links"
    ADD CONSTRAINT "profile_links_code_key" UNIQUE ("code");



ALTER TABLE ONLY "public"."profile_links"
    ADD CONSTRAINT "profile_links_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."series"
    ADD CONSTRAINT "series_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."series"
    ADD CONSTRAINT "series_slug_uniq" UNIQUE ("slug");



ALTER TABLE ONLY "public"."sync_runs"
    ADD CONSTRAINT "sync_runs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_blocks"
    ADD CONSTRAINT "user_blocks_blocker_id_blocked_id_key" UNIQUE ("blocker_id", "blocked_id");



ALTER TABLE ONLY "public"."user_blocks"
    ADD CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_phones"
    ADD CONSTRAINT "user_phones_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."user_phones"
    ADD CONSTRAINT "user_phones_sha256_unique" UNIQUE ("phone_sha256");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



CREATE INDEX "event_ingest_queue_failed_idx" ON "public"."event_ingest_queue" USING "btree" ("source") WHERE ("status" = 'failed_permanent'::"text");



CREATE INDEX "event_ingest_queue_ready_idx" ON "public"."event_ingest_queue" USING "btree" ("next_retry_at") WHERE ("status" = 'pending'::"text");



CREATE INDEX "event_interests_event_id_idx" ON "public"."event_interests" USING "btree" ("event_id");



CREATE INDEX "event_interests_user_id_idx" ON "public"."event_interests" USING "btree" ("user_id");



CREATE INDEX "events_borough_idx" ON "public"."events" USING "btree" ("borough");



CREATE INDEX "events_category_idx" ON "public"."events" USING "btree" ("category");



CREATE INDEX "events_date_idx" ON "public"."events" USING "btree" ("date");



CREATE INDEX "events_neighborhood_idx" ON "public"."events" USING "btree" ("neighborhood");



CREATE INDEX "events_series_id_idx" ON "public"."events" USING "btree" ("series_id");



CREATE UNIQUE INDEX "events_source_external_id_idx" ON "public"."events" USING "btree" ("source", "external_id") WHERE ("external_id" IS NOT NULL);



CREATE INDEX "events_source_idx" ON "public"."events" USING "btree" ("source");



CREATE INDEX "friendships_addressee_id_idx" ON "public"."friendships" USING "btree" ("addressee_id");



CREATE INDEX "friendships_requester_id_idx" ON "public"."friendships" USING "btree" ("requester_id");



CREATE INDEX "idx_contact_sync_log_user_time" ON "public"."contact_sync_log" USING "btree" ("user_id", "synced_at" DESC);



CREATE INDEX "idx_event_shares_event" ON "public"."event_shares" USING "btree" ("event_id");



CREATE INDEX "idx_event_shares_recipient" ON "public"."event_shares" USING "btree" ("recipient_id");



CREATE INDEX "idx_event_shares_sender" ON "public"."event_shares" USING "btree" ("sender_id");



CREATE INDEX "idx_events_cancelled" ON "public"."events" USING "btree" ("cancelled_at") WHERE ("cancelled_at" IS NOT NULL);



CREATE INDEX "idx_events_hidden" ON "public"."events" USING "btree" ("hidden_at") WHERE ("hidden_at" IS NOT NULL);



CREATE INDEX "idx_events_source_seen" ON "public"."events" USING "btree" ("source", "last_seen_at");



CREATE INDEX "idx_invite_links_target" ON "public"."invite_links" USING "btree" ("target_phone_sha256") WHERE ("target_phone_sha256" IS NOT NULL);



CREATE INDEX "idx_notification_prefs_user" ON "public"."notification_preferences" USING "btree" ("user_id");



CREATE INDEX "idx_notification_tokens_user" ON "public"."notification_tokens" USING "btree" ("user_id");



CREATE INDEX "idx_sync_runs_source_time" ON "public"."sync_runs" USING "btree" ("source", "started_at" DESC);



CREATE INDEX "idx_user_blocks_blocked" ON "public"."user_blocks" USING "btree" ("blocked_id");



CREATE INDEX "idx_user_blocks_blocker" ON "public"."user_blocks" USING "btree" ("blocker_id");



CREATE INDEX "idx_user_phones_sha256" ON "public"."user_phones" USING "btree" ("phone_sha256");



CREATE INDEX "idx_users_email_sha256" ON "public"."users" USING "btree" ("email_sha256");



CREATE UNIQUE INDEX "invite_links_generic_one_per_user" ON "public"."invite_links" USING "btree" ("user_id") WHERE ("target_phone_sha256" IS NULL);



CREATE UNIQUE INDEX "invite_links_one_per_target" ON "public"."invite_links" USING "btree" ("user_id", "target_phone_sha256") WHERE ("target_phone_sha256" IS NOT NULL);



CREATE INDEX "series_created_by_idx" ON "public"."series" USING "btree" ("created_by");



CREATE OR REPLACE TRIGGER "event_ingest_queue_touch_updated_at_trg" BEFORE UPDATE ON "public"."event_ingest_queue" FOR EACH ROW EXECUTE FUNCTION "public"."event_ingest_queue_touch_updated_at"();



CREATE OR REPLACE TRIGGER "on_event_interests_notify" AFTER INSERT ON "public"."event_interests" FOR EACH ROW EXECUTE FUNCTION "public"."trigger_notify_rsvp_to_my_event"();



CREATE OR REPLACE TRIGGER "on_event_shares_notify" AFTER INSERT ON "public"."event_shares" FOR EACH ROW EXECUTE FUNCTION "public"."trigger_notify_share"();



CREATE OR REPLACE TRIGGER "on_friendships_notify" AFTER INSERT ON "public"."friendships" FOR EACH ROW EXECUTE FUNCTION "public"."trigger_notify_friend_request"();



CREATE OR REPLACE TRIGGER "user_phones_set_sha256_trg" BEFORE INSERT OR UPDATE ON "public"."user_phones" FOR EACH ROW EXECUTE FUNCTION "public"."user_phones_set_sha256"();



ALTER TABLE ONLY "public"."contact_sync_log"
    ADD CONSTRAINT "contact_sync_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_shares"
    ADD CONSTRAINT "event_shares_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_shares"
    ADD CONSTRAINT "event_shares_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_shares"
    ADD CONSTRAINT "event_shares_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_addressee_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invite_links"
    ADD CONSTRAINT "invite_links_redeemed_by_fkey" FOREIGN KEY ("redeemed_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."invite_links"
    ADD CONSTRAINT "invite_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notification_preferences"
    ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notification_tokens"
    ADD CONSTRAINT "notification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profile_links"
    ADD CONSTRAINT "profile_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."series"
    ADD CONSTRAINT "series_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_blocks"
    ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_blocks"
    ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_phones"
    ADD CONSTRAINT "user_phones_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Addressee can accept or decline" ON "public"."friendships" FOR UPDATE USING (("auth"."uid"() = "addressee_id")) WITH CHECK ((("auth"."uid"() = "addressee_id") AND ("status" = ANY (ARRAY['pending'::"public"."friendship_status", 'accepted'::"public"."friendship_status"]))));



CREATE POLICY "Authenticated users can read all profiles" ON "public"."users" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can read all series" ON "public"."series" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can read event interests" ON "public"."event_interests" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Users can create events" ON "public"."events" FOR INSERT WITH CHECK ((("auth"."uid"() = "created_by") AND ("source" = 'user_created'::"public"."event_source")));



CREATE POLICY "Users can create series" ON "public"."series" FOR INSERT WITH CHECK (("auth"."uid"() = "created_by"));



CREATE POLICY "Users can delete their own events" ON "public"."events" FOR DELETE USING (("auth"."uid"() = "created_by"));



CREATE POLICY "Users can delete their own friendships" ON "public"."friendships" FOR DELETE USING ((("auth"."uid"() = "requester_id") OR ("auth"."uid"() = "addressee_id")));



CREATE POLICY "Users can delete their own series" ON "public"."series" FOR DELETE USING (("auth"."uid"() = "created_by"));



CREATE POLICY "Users can manage their own event interests" ON "public"."event_interests" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can manage their own invite link" ON "public"."invite_links" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read their own friendships" ON "public"."friendships" FOR SELECT USING ((("auth"."uid"() = "requester_id") OR ("auth"."uid"() = "addressee_id")));



CREATE POLICY "Users can read their own invite link" ON "public"."invite_links" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can send friend requests" ON "public"."friendships" FOR INSERT WITH CHECK (("auth"."uid"() = "requester_id"));



CREATE POLICY "Users can update their own events" ON "public"."events" FOR UPDATE USING (("auth"."uid"() = "created_by")) WITH CHECK ((("auth"."uid"() = "created_by") AND ("source" = 'user_created'::"public"."event_source")));



CREATE POLICY "Users can update their own profile" ON "public"."users" FOR UPDATE USING (("auth"."uid"() = "id")) WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can update their own series" ON "public"."series" FOR UPDATE USING (("auth"."uid"() = "created_by")) WITH CHECK (("auth"."uid"() = "created_by"));



ALTER TABLE "public"."contact_sync_log" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "contact_sync_log_own_select" ON "public"."contact_sync_log" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."event_ingest_queue" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_interests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_shares" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "event_shares_own_select" ON "public"."event_shares" FOR SELECT TO "authenticated" USING ((("auth"."uid"() = "sender_id") OR ("auth"."uid"() = "recipient_id")));



CREATE POLICY "event_shares_recipient_delete" ON "public"."event_shares" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "recipient_id"));



CREATE POLICY "event_shares_recipient_update" ON "public"."event_shares" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "recipient_id")) WITH CHECK (("auth"."uid"() = "recipient_id"));



CREATE POLICY "event_shares_sender_delete" ON "public"."event_shares" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "sender_id"));



CREATE POLICY "event_shares_sender_insert" ON "public"."event_shares" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "sender_id"));



ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "events_read_by_visibility" ON "public"."events" FOR SELECT TO "authenticated" USING ((("source" <> 'user_created'::"public"."event_source") OR ("visibility" = 'public'::"public"."event_visibility") OR ("created_by" = "auth"."uid"()) OR (("visibility" = 'friends_only'::"public"."event_visibility") AND ("created_by" IN ( SELECT "public"."friend_ids_of_viewer"() AS "friend_ids_of_viewer"))) OR (("visibility" = 'friends_of_friends'::"public"."event_visibility") AND ("created_by" IN ( SELECT "get_friend_and_fof_user_ids"."user_id"
   FROM "public"."get_friend_and_fof_user_ids"() "get_friend_and_fof_user_ids"("user_id", "relation")))) OR (EXISTS ( SELECT 1
   FROM "public"."event_shares"
  WHERE (("event_shares"."event_id" = "events"."id") AND ("event_shares"."recipient_id" = "auth"."uid"()))))));



ALTER TABLE "public"."friendships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."invite_links" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."notification_preferences" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notification_prefs_owner_all" ON "public"."notification_preferences" TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."notification_tokens" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notification_tokens_owner_delete" ON "public"."notification_tokens" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "notification_tokens_owner_insert" ON "public"."notification_tokens" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "notification_tokens_owner_select" ON "public"."notification_tokens" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "notification_tokens_owner_update" ON "public"."notification_tokens" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."profile_links" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profile_links_own_select" ON "public"."profile_links" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "profile_links_own_update" ON "public"."profile_links" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."series" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sync_runs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_blocks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_blocks_own_delete" ON "public"."user_blocks" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "blocker_id"));



CREATE POLICY "user_blocks_own_insert" ON "public"."user_blocks" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "blocker_id"));



CREATE POLICY "user_blocks_own_select" ON "public"."user_blocks" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "blocker_id"));



ALTER TABLE "public"."user_phones" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_phones_own_select" ON "public"."user_phones" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_phone_invite"("target_hash" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_phone_invite"("target_hash" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."create_phone_invite"("target_hash" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_phone_invite"("target_hash" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."event_ingest_queue_touch_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."event_ingest_queue_touch_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."event_ingest_queue_touch_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."friend_ids_of_viewer"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."friend_ids_of_viewer"() TO "anon";
GRANT ALL ON FUNCTION "public"."friend_ids_of_viewer"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."friend_ids_of_viewer"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."generate_profile_code"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."generate_profile_code"() TO "anon";
GRANT ALL ON FUNCTION "public"."generate_profile_code"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."generate_profile_code"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_or_create_profile_code"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_or_create_profile_code"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_or_create_profile_code"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_or_create_profile_code"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."invite_preview"("invite_token" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."invite_preview"("invite_token" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."invite_preview"("invite_token" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."invite_preview"("invite_token" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."profile_by_code"("code_in" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."profile_by_code"("code_in" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."profile_by_code"("code_in" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."profile_by_code"("code_in" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."remove_my_phone"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_my_phone"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."remove_my_phone"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."rotate_profile_code"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."rotate_profile_code"() TO "anon";
GRANT ALL ON FUNCTION "public"."rotate_profile_code"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rotate_profile_code"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sweep_unseen_events"("src" "text", "window_start" timestamp with time zone, "window_end" timestamp with time zone, "run_started_at" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sweep_unseen_events"("src" "text", "window_start" timestamp with time zone, "window_end" timestamp with time zone, "run_started_at" timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."sweep_unseen_events"("src" "text", "window_start" timestamp with time zone, "window_end" timestamp with time zone, "run_started_at" timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."sweep_unseen_events"("src" "text", "window_start" timestamp with time zone, "window_end" timestamp with time zone, "run_started_at" timestamp with time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_verified_phone"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_verified_phone"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_verified_phone"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_notify_friend_request"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_notify_friend_request"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_notify_friend_request"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_notify_rsvp_to_my_event"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_notify_rsvp_to_my_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_notify_rsvp_to_my_event"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trigger_notify_share"() TO "anon";
GRANT ALL ON FUNCTION "public"."trigger_notify_share"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trigger_notify_share"() TO "service_role";



GRANT ALL ON FUNCTION "public"."user_phones_set_sha256"() TO "anon";
GRANT ALL ON FUNCTION "public"."user_phones_set_sha256"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."user_phones_set_sha256"() TO "service_role";



GRANT ALL ON TABLE "public"."contact_sync_log" TO "service_role";
GRANT SELECT ON TABLE "public"."contact_sync_log" TO "authenticated";



GRANT ALL ON SEQUENCE "public"."contact_sync_log_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."contact_sync_log_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."contact_sync_log_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."event_ingest_queue" TO "anon";
GRANT ALL ON TABLE "public"."event_ingest_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."event_ingest_queue" TO "service_role";



GRANT ALL ON TABLE "public"."event_interests" TO "anon";
GRANT ALL ON TABLE "public"."event_interests" TO "authenticated";
GRANT ALL ON TABLE "public"."event_interests" TO "service_role";



GRANT ALL ON TABLE "public"."event_shares" TO "anon";
GRANT ALL ON TABLE "public"."event_shares" TO "authenticated";
GRANT ALL ON TABLE "public"."event_shares" TO "service_role";



GRANT ALL ON TABLE "public"."events" TO "anon";
GRANT ALL ON TABLE "public"."events" TO "authenticated";
GRANT ALL ON TABLE "public"."events" TO "service_role";



GRANT ALL ON TABLE "public"."friendships" TO "anon";
GRANT ALL ON TABLE "public"."friendships" TO "authenticated";
GRANT ALL ON TABLE "public"."friendships" TO "service_role";



GRANT ALL ON TABLE "public"."invite_links" TO "anon";
GRANT ALL ON TABLE "public"."invite_links" TO "authenticated";
GRANT ALL ON TABLE "public"."invite_links" TO "service_role";



GRANT ALL ON TABLE "public"."notification_preferences" TO "anon";
GRANT ALL ON TABLE "public"."notification_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."notification_preferences" TO "service_role";



GRANT ALL ON TABLE "public"."notification_tokens" TO "anon";
GRANT ALL ON TABLE "public"."notification_tokens" TO "authenticated";
GRANT ALL ON TABLE "public"."notification_tokens" TO "service_role";



GRANT ALL ON TABLE "public"."profile_links" TO "service_role";
GRANT SELECT ON TABLE "public"."profile_links" TO "authenticated";



GRANT UPDATE("enabled") ON TABLE "public"."profile_links" TO "authenticated";



GRANT ALL ON TABLE "public"."series" TO "anon";
GRANT ALL ON TABLE "public"."series" TO "authenticated";
GRANT ALL ON TABLE "public"."series" TO "service_role";



GRANT ALL ON TABLE "public"."sync_runs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."sync_runs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."sync_runs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."sync_runs_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."user_blocks" TO "anon";
GRANT ALL ON TABLE "public"."user_blocks" TO "authenticated";
GRANT ALL ON TABLE "public"."user_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."user_phones" TO "anon";
GRANT ALL ON TABLE "public"."user_phones" TO "authenticated";
GRANT ALL ON TABLE "public"."user_phones" TO "service_role";



GRANT ALL ON TABLE "public"."users" TO "anon";
GRANT ALL ON TABLE "public"."users" TO "authenticated";
GRANT ALL ON TABLE "public"."users" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







