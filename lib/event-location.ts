// Consistent display label for an event's location. venue_name is optional
// on user-created events (users can add just an address if the spot has no
// obvious name), so displays fall back through: venue → street → neighborhood.
export function eventVenueLabel(fields: {
  venue_name?: string | null
  street_address?: string | null
  neighborhood?: string | null
}): string {
  return (
    fields.venue_name?.trim() ||
    fields.street_address?.trim() ||
    fields.neighborhood?.trim() ||
    'Location TBA'
  )
}
