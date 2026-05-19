import Link from 'next/link'
import { redirect } from 'next/navigation'
import { processInviteLink } from '@/app/(protected)/friends/actions'

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const result = await processInviteLink(token)

  if (result.success) redirect('/friends')

  return (
    <main className="mx-auto max-w-lg px-6 py-10 text-center">
      <h1 className="text-xl font-semibold text-gray-900 mb-2">
        {result.alreadyFriends ? 'Already friends!' : 'Oops'}
      </h1>
      <p className="text-sm text-gray-500 mb-6">
        {result.alreadyFriends ? "You're already connected." : result.error}
      </p>
      <Link href="/friends" className="rounded-md bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700">
        Go to Friends
      </Link>
    </main>
  )
}
