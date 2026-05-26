export default async function SeriesPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  return (
    <main className="max-w-5xl mx-auto px-6 py-8">
      <p className="text-[#52525C] text-sm">Series {id} — coming soon.</p>
    </main>
  )
}
