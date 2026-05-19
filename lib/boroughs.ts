export const NYC_BOROUGHS = [
  'Manhattan',
  'Brooklyn',
  'Queens',
  'Bronx',
  'Staten Island',
] as const

export type Borough = (typeof NYC_BOROUGHS)[number]
