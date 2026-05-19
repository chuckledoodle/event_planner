import { createClient } from '@/lib/supabase/server'

export default async function HomePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  return (
    <main className="min-h-screen p-8">
      <h1 className="text-2xl font-semibold text-gray-900">event_planner</h1>
      <p className="mt-2 text-gray-500">Signed in as {user?.email}</p>
    </main>
  )
}
