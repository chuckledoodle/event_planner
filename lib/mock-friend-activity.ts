import type { FriendActivityEvent, OtherAttendee, SeriesSummary } from '@/components/friends/friend-calendar'

function weekday(weekIndex: number, dayOfWeek: number): string {
  const now = new Date()
  const sunday = new Date(now)
  sunday.setDate(now.getDate() - now.getDay())
  sunday.setHours(19, 0, 0, 0)
  const d = new Date(sunday)
  d.setDate(sunday.getDate() + weekIndex * 7 + dayOfWeek)
  return d.toISOString()
}

const SARAH = { id: 'mock-sarah', name: 'Sarah Kim',   profilePhotoUrl: null }
const MIKE  = { id: 'mock-mike',  name: 'Mike Torres', profilePhotoUrl: null }
const JAKE  = { id: 'mock-jake',  name: 'Jake Osei',   profilePhotoUrl: null }
const ALEX  = { id: 'mock-alex',  name: 'Alex Rivera', profilePhotoUrl: null } // FOF

const JAZZ_SERIES: SeriesSummary = { id: 'mock-series-jazz', name: 'Jazz at Village Vanguard', cadence: 'Every Friday evening' }
const COMEDY_SERIES: SeriesSummary = { id: 'mock-series-comedy', name: 'Late Night at Caveat', cadence: 'Every Wednesday' }

// Non-friend discoverable attendees for Tribeca Film Screening
// Sarah and Mike are bridges (opted in); Jake is not
const TRIBECA_GOING_OTHERS: OtherAttendee[] = [
  {
    id: 'other-chris', name: 'Chris N.', profilePhotoUrl: null,
    bridge: { ...SARAH, isBridge: true },
    commonEvents: [
      { id: 'hist-1', title: 'Jazz at the Village Vanguard', date: '2025-03-15T19:00:00Z' },
      { id: 'hist-2', title: 'Brooklyn Art Opening',         date: '2025-04-05T18:00:00Z' },
      { id: 'hist-3', title: 'Comedy at Caveat',             date: '2025-05-10T20:00:00Z' },
    ],
  },
  {
    id: 'other-sam', name: 'Sam L.', profilePhotoUrl: null,
    bridge: { ...JAKE, isBridge: false },
    commonEvents: [
      { id: 'hist-4', title: 'Greek Food Festival', date: '2025-05-20T17:00:00Z' },
      { id: 'hist-5', title: 'Tech Meetup at DUMBO', date: '2025-06-01T18:30:00Z' },
    ],
  },
]

const TRIBECA_INTERESTED_OTHERS: OtherAttendee[] = [
  {
    id: 'other-dana', name: 'Dana M.', profilePhotoUrl: null,
    bridge: { ...MIKE, isBridge: true },
    commonEvents: [
      { id: 'hist-3', title: 'Comedy at Caveat', date: '2025-05-10T20:00:00Z' },
    ],
  },
  {
    id: 'other-alexp', name: 'Alex P.', profilePhotoUrl: null,
    bridge: { ...SARAH, isBridge: true },
    commonEvents: [
      { id: 'hist-1', title: 'Jazz at the Village Vanguard', date: '2025-03-15T19:00:00Z' },
      { id: 'hist-4', title: 'Greek Food Festival',          date: '2025-05-20T17:00:00Z' },
    ],
  },
  {
    id: 'other-jordan', name: 'Jordan K.', profilePhotoUrl: null,
    bridge: { ...JAKE, isBridge: false },
    commonEvents: [],
  },
]

// Non-friend discoverable attendee for SoHo Gallery Night
const GALLERY_INTERESTED_OTHERS: OtherAttendee[] = [
  {
    id: 'other-riley', name: 'Riley T.', profilePhotoUrl: null,
    bridge: { ...MIKE, isBridge: true },
    commonEvents: [
      { id: 'hist-2', title: 'Brooklyn Art Opening', date: '2025-04-05T18:00:00Z' },
    ],
  },
]

export const MOCK_FRIEND_ACTIVITY: FriendActivityEvent[] = [
  // Week 0 — direct friends
  { eventId: 'm1',  title: 'Tribeca Film Screening',      date: weekday(0, 2), venueName: 'Tribeca Cinemas',          borough: 'Manhattan', neighborhood: 'SoHo',              externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: SARAH, creator: null, isFriend: true, otherGoingAttendees: TRIBECA_GOING_OTHERS, otherInterestedAttendees: TRIBECA_INTERESTED_OTHERS },
  { eventId: 'm1x', title: 'Tribeca Film Screening',      date: weekday(0, 2), venueName: 'Tribeca Cinemas',          borough: 'Manhattan', neighborhood: 'SoHo',              externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: MIKE,  creator: null, isFriend: true, otherGoingAttendees: TRIBECA_GOING_OTHERS, otherInterestedAttendees: TRIBECA_INTERESTED_OTHERS },
  { eventId: 'm1b', title: 'SoHo Gallery Night',          date: weekday(0, 2), venueName: 'Fotografiska',             borough: 'Manhattan', neighborhood: 'SoHo',              externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: MIKE,  creator: null, isFriend: true, otherInterestedAttendees: GALLERY_INTERESTED_OTHERS },
  { eventId: 'm1c', title: 'SoHo Gallery Night',          date: weekday(0, 2), venueName: 'Fotografiska',             borough: 'Manhattan', neighborhood: 'SoHo',              externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: JAKE,  creator: null, isFriend: true, otherInterestedAttendees: GALLERY_INTERESTED_OTHERS },
  { eventId: 'm2',  title: 'Comedy at Caveat',             date: weekday(0, 3), venueName: 'Caveat NYC',               borough: 'Manhattan', neighborhood: 'Lower East Side',    externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: MIKE,  creator: null, series: COMEDY_SERIES, isFriend: true },
  { eventId: 'm3',  title: 'Brooklyn Art Opening',         date: weekday(0, 4), venueName: 'Superchief Gallery',       borough: 'Brooklyn',  neighborhood: 'Williamsburg',       externalUrl: null, source: 'user_created', status: 'going',      friend: SARAH, creator: null, isFriend: true },
  { eventId: 'm3b', title: 'Brooklyn Art Opening',         date: weekday(0, 4), venueName: 'Superchief Gallery',       borough: 'Brooklyn',  neighborhood: 'Williamsburg',       externalUrl: null, source: 'user_created', status: 'going',      friend: JAKE,  creator: null, isFriend: true },
  { eventId: 'm4',  title: 'Greek Food Festival',          date: weekday(0, 5), venueName: 'Astoria Park',             borough: 'Queens',    neighborhood: 'Astoria',            externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: JAKE,  creator: null, isFriend: true },
  { eventId: 'm5',  title: 'Jazz at the Village Vanguard', date: weekday(0, 4), venueName: 'Village Vanguard',         borough: 'Manhattan', neighborhood: 'Greenwich Village',  externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: JAKE,  creator: null, series: JAZZ_SERIES, isFriend: true },

  // Week 0 — FOF only (Alex)
  { eventId: 'f1',  title: 'Greenpoint Vintage Market',   date: weekday(0, 3), venueName: 'McGolrick Park',           borough: 'Brooklyn',  neighborhood: 'Greenpoint',         externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: ALEX,  creator: null, isFriend: false },
  { eventId: 'f2',  title: 'Riverside Yoga in the Park',  date: weekday(0, 5), venueName: 'Riverside Park',           borough: 'Manhattan', neighborhood: 'Upper West Side',    externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: ALEX,  creator: null, isFriend: false },

  // Week 1 — direct friends
  { eventId: 'm6',  title: 'Gallery Hop Chelsea',          date: weekday(1, 2), venueName: 'Gagosian',                 borough: 'Manhattan', neighborhood: 'Chelsea',            externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: MIKE,  creator: null, isFriend: true },
  { eventId: 'm7',  title: 'Harlem Jazz Festival',         date: weekday(1, 3), venueName: 'Marcus Garvey Park',       borough: 'Manhattan', neighborhood: 'Harlem',             externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: JAKE,  creator: null, isFriend: true },
  { eventId: 'm8',  title: 'Tech Meetup at DUMBO',         date: weekday(1, 2), venueName: 'DUMBO Startup Hub',        borough: 'Brooklyn',  neighborhood: 'DUMBO',              externalUrl: null, source: 'user_created', status: 'interested', friend: SARAH, creator: null, isFriend: true },
  { eventId: 'm9',  title: "Punk Night at Arlene's",       date: weekday(1, 5), venueName: "Arlene's Grocery",         borough: 'Manhattan', neighborhood: 'Lower East Side',    externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: MIKE,  creator: null, isFriend: true },
  { eventId: 'm10', title: 'Rooftop Party LIC',            date: weekday(1, 4), venueName: 'Long Island City Rooftop', borough: 'Queens',    neighborhood: 'Long Island City',   externalUrl: null, source: 'user_created', status: 'going',      friend: SARAH, creator: null, isFriend: true },

  // Week 1 — FOF only (Alex)
  { eventId: 'f3',  title: 'East Village Poetry Slam',     date: weekday(1, 3), venueName: 'Nuyorican Poets Cafe',    borough: 'Manhattan', neighborhood: 'East Village',       externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: ALEX,  creator: null, isFriend: false },

  // Week 2 — direct friends
  { eventId: 'm11', title: 'Philharmonic in the Park',     date: weekday(2, 2), venueName: 'Damrosch Park',            borough: 'Manhattan', neighborhood: 'Upper West Side',    externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: JAKE,  creator: null, isFriend: true },
  { eventId: 'm12', title: 'Makers Market Greenpoint',     date: weekday(2, 3), venueName: 'The Foundry',              borough: 'Brooklyn',  neighborhood: 'Greenpoint',         externalUrl: null, source: 'nyc_gov',      status: 'interested', friend: SARAH, creator: null, isFriend: true },
  { eventId: 'm13', title: 'Startup Demo Day',             date: weekday(2, 4), venueName: 'General Assembly',         borough: 'Manhattan', neighborhood: 'Flatiron District',  externalUrl: null, source: 'user_created', status: 'going',      friend: MIKE,  creator: null, isFriend: true },
  { eventId: 'm14', title: 'East Village Block Party',     date: weekday(2, 5), venueName: 'Tompkins Square Park',     borough: 'Manhattan', neighborhood: 'East Village',       externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: JAKE,  creator: null, isFriend: true },

  // Week 3 — direct friends
  { eventId: 'm15', title: 'Park Slope Food Coop Fair',    date: weekday(3, 2), venueName: 'Park Slope Coop',          borough: 'Brooklyn',  neighborhood: 'Park Slope',         externalUrl: null, source: 'user_created', status: 'interested', friend: SARAH, creator: null, isFriend: true },
  { eventId: 'm16', title: 'Upper East Art Walk',          date: weekday(3, 3), venueName: 'Met Museum Area',          borough: 'Manhattan', neighborhood: 'Upper East Side',    externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: MIKE,  creator: null, isFriend: true },
  { eventId: 'm17', title: 'BedStuy Block Fest',           date: weekday(3, 4), venueName: 'Fulton Street',            borough: 'Brooklyn',  neighborhood: 'Bedford-Stuyvesant', externalUrl: null, source: 'nyc_gov',      status: 'going',      friend: JAKE,  creator: null, isFriend: true },
]
