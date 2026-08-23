-- Add Elsewhere and Public Records as event sources. These back the two new
-- Brooklyn nightlife/techno venue-calendar adapters in sync-curated-events.
-- house_of_yes already exists in the enum.
alter type public.event_source add value if not exists 'elsewhere';
alter type public.event_source add value if not exists 'public_records';
