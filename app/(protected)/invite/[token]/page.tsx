import Link from 'next/link'
import { redirect } from 'next/navigation'
import { processInviteLink } from '@/app/(protected)/friends/actions'

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const result = await processInviteLink(token)

  if (result.success) redirect('/friends')

  return (
    <main className="mx-auto max-w-lg px-6 py-20 text-center">
      <div className="text-4xl mb-4">{result.alreadyFriends ? '👋' : '🤔'}</div>
      <h1 className="text-xl font-bold text-[#F2F2F5] mb-2">
        {result.alreadyFriends ? 'Already friends!' : 'Something went wrong'}
      </h1>
      <p className="text-sm text-[#8E8E98] mb-8">
        {result.alreadyFriends ? "You're already connected." : result.error}
      </p>
      <Link
        href="/friends"
        className="inline-flex rounded-xl bg-brand hover:bg-[#E84E20] px-6 py-2.5 text-sm font-semibold text-white transition-colors"
      >
        Go to Friends
      </Link>
    </main>
  )
}
