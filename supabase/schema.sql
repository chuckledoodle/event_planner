-- ============================================================
-- Auto-generated schema snapshot for reference.
-- Regenerate: supabase db dump --schema public > supabase/schema.sql
-- Source of truth is supabase/migrations/, not this file.
-- ============================================================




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



CREATE TYPE "public"."event_source" AS ENUM (
    'nyc_gov',
    'user_created',
    'ticketmaster'
);


ALTER TYPE "public"."event_source" OWNER TO "postgres";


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
    bridging_friends as (
      select f.friend_id
      from my_friends f
      join public.users u on u.id = f.friend_id
      where u.is_bridge = true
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
    union all
    select f.fof_id as user_id, 'fof'::text as relation
    from fofs f
    where f.fof_id != caller_id
      and f.fof_id not in (select friend_id from my_friends);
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
    )
    select f.friend_id as user_id
    from my_friends f
    where f.friend_id in (select friend_id from their_friends);
end;
$$;


ALTER FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") OWNER TO "postgres";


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


CREATE OR REPLACE FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  inviter_id uuid;
  caller_id uuid;
  existing_row record;
begin
  caller_id := auth.uid();
  if caller_id is null then
    return json_build_object('status', 'unauthenticated');
  end if;

  select user_id into inviter_id from public.invite_links where token = invite_token;
  if inviter_id is null then
    return json_build_object('status', 'invalid');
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

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."event_interests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "event_id" "uuid" NOT NULL,
    "status" "public"."interest_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."event_interests" OWNER TO "postgres";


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
    "street_address" "text"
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
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."invite_links" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."series" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "cadence" "text",
    "venue_name" "text",
    "cover_image_url" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."series" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."users" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "name" "text" NOT NULL,
    "bio" "text",
    "profile_photo_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_bridge" boolean DEFAULT true NOT NULL
);


ALTER TABLE "public"."users" OWNER TO "postgres";


ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_user_id_event_id_key" UNIQUE ("user_id", "event_id");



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



ALTER TABLE ONLY "public"."invite_links"
    ADD CONSTRAINT "invite_links_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."series"
    ADD CONSTRAINT "series_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_email_key" UNIQUE ("email");



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");



CREATE INDEX "event_interests_event_id_idx" ON "public"."event_interests" USING "btree" ("event_id");



CREATE INDEX "event_interests_user_id_idx" ON "public"."event_interests" USING "btree" ("user_id");



CREATE INDEX "events_borough_idx" ON "public"."events" USING "btree" ("borough");



CREATE INDEX "events_date_idx" ON "public"."events" USING "btree" ("date");



CREATE INDEX "events_neighborhood_idx" ON "public"."events" USING "btree" ("neighborhood");



CREATE INDEX "events_series_id_idx" ON "public"."events" USING "btree" ("series_id");



CREATE UNIQUE INDEX "events_source_external_id_idx" ON "public"."events" USING "btree" ("source", "external_id") WHERE ("external_id" IS NOT NULL);



CREATE INDEX "events_source_idx" ON "public"."events" USING "btree" ("source");



CREATE INDEX "friendships_addressee_id_idx" ON "public"."friendships" USING "btree" ("addressee_id");



CREATE INDEX "friendships_requester_id_idx" ON "public"."friendships" USING "btree" ("requester_id");



CREATE INDEX "series_created_by_idx" ON "public"."series" USING "btree" ("created_by");



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."event_interests"
    ADD CONSTRAINT "event_interests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."events"
    ADD CONSTRAINT "events_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_addressee_id_fkey" FOREIGN KEY ("addressee_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."invite_links"
    ADD CONSTRAINT "invite_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."series"
    ADD CONSTRAINT "series_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."users"
    ADD CONSTRAINT "users_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Addressee can accept or decline" ON "public"."friendships" FOR UPDATE USING (("auth"."uid"() = "addressee_id")) WITH CHECK ((("auth"."uid"() = "addressee_id") AND ("status" = ANY (ARRAY['pending'::"public"."friendship_status", 'accepted'::"public"."friendship_status"]))));



CREATE POLICY "Authenticated users can read all profiles" ON "public"."users" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can read all series" ON "public"."series" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can read event interests" ON "public"."event_interests" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can read events" ON "public"."events" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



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



ALTER TABLE "public"."event_interests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."friendships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."invite_links" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."series" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_friend_and_fof_user_ids"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_mutual_friends"("target_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."redeem_invite_link"("invite_token" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."event_interests" TO "anon";
GRANT ALL ON TABLE "public"."event_interests" TO "authenticated";
GRANT ALL ON TABLE "public"."event_interests" TO "service_role";



GRANT ALL ON TABLE "public"."events" TO "anon";
GRANT ALL ON TABLE "public"."events" TO "authenticated";
GRANT ALL ON TABLE "public"."events" TO "service_role";



GRANT ALL ON TABLE "public"."friendships" TO "anon";
GRANT ALL ON TABLE "public"."friendships" TO "authenticated";
GRANT ALL ON TABLE "public"."friendships" TO "service_role";



GRANT ALL ON TABLE "public"."invite_links" TO "anon";
GRANT ALL ON TABLE "public"."invite_links" TO "authenticated";
GRANT ALL ON TABLE "public"."invite_links" TO "service_role";



GRANT ALL ON TABLE "public"."series" TO "anon";
GRANT ALL ON TABLE "public"."series" TO "authenticated";
GRANT ALL ON TABLE "public"."series" TO "service_role";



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







