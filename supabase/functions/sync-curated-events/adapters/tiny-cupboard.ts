// The Tiny Cupboard adapter. Bushwick comedy/variety venue whose calendar page
// (thetinycupboard.com/calendar) embeds ~180 schema.org events as JSON-LD
// (ComedyEvent + Offer + Place). Single venue, so we pin fixed coords and read
// admission from each event's offer price ($0 → free walk-in, else a ticket).
// Canonical is the venue's own site; the Eventbrite/Fever duplicates are
// ignored (we never fetch them).

import type { Candidate, FetchOptions } from '../types.ts'
import { fetchJsonLdEvents, type SchemaEvent } from '../jsonld.ts'
import type { FixedVenue } from '../venues/fixed-venue.ts'
import { classifyEvent, type EventCategory } from '../../_shared/event-categories.ts'

// 10 Cooper St, Brooklyn 11207. Neighborhood left to the processor's
// reverse-geocode for consistency with the rest of the events table.
const TINY_CUPBOARD: FixedVenue = {
  name: 'The Tiny Cupboard',
  street_address: '10 Cooper St, Brooklyn, NY 11207',
  borough: 'Brooklyn',
  latitude: 40.6839,
  longitude: -73.8963,
}

function firstOfferPrice(ev: SchemaEvent): number | null {
  const offers = ev.offers
  const offer = Array.isArray(offers) ? offers[0] : offers
  if (!offer || offer.price === undefined || offer.price === null) return null
  const n = typeof offer.price === 'number' ? offer.price : Number(offer.price)
  return Number.isNaN(n) ? null : n
}

function admissionFor(ev: SchemaEvent) {
  const price = firstOfferPrice(ev)
  if (price === null) return null
  return price === 0 ? 'walk_in' as const : 'ticket_paid' as const
}

// Mostly comedy (titles usually contain "comedy"/"stand-up"/"open mic"), with
// genuine film and board-game nights too — so we keep the classifier's result
// as-is rather than forcing unmatched titles to comedy (that would mislabel the
// game nights).
function category(ev: SchemaEvent): EventCategory {
  return classifyEvent({ title: ev.name ?? '' })
}

export function fetchTinyCupboardEvents(opts: FetchOptions): Promise<Candidate[]> {
  return fetchJsonLdEvents(
    {
      source: 'tiny_cupboard',
      sourceDisplayName: 'The Tiny Cupboard',
      listingUrl: 'https://www.thetinycupboard.com/calendar',
      fixedVenue: TINY_CUPBOARD,
      admissionFor,
    },
    opts,
  )
}
