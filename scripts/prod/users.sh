#!/bin/bash
# Read-only: list PROD users, newest first, with activity counts.
source "$(dirname "$0")/_lib.sh"
jpy "$(q "select u.name, u.email, to_char(u.created_at, 'YYYY-MM-DD') as joined,
                 to_char(u.last_seen_at, 'YYYY-MM-DD HH24:MI') as last_seen,
                 (select count(*) from public.friendships f where f.status = 'accepted' and (f.requester_id = u.id or f.addressee_id = u.id)) as friends,
                 (select count(*) from public.event_interests ei where ei.user_id = u.id) as rsvps,
                 (dp.user_id is not null) as dating
          from public.users u left join public.dating_profiles dp on dp.user_id = u.id
          order by u.created_at desc")" '
cols=["name","email","joined","last_seen","friends","rsvps","dating"]
w={c:max(len(c),*(len(str(x.get(c) or "")) for x in r)) for c in cols}
print("  ".join(c.ljust(w[c]) for c in cols))
for x in r: print("  ".join(str(x.get(c) if x.get(c) is not None else "").ljust(w[c]) for c in cols))
print(f"\n{len(r)} users")'
