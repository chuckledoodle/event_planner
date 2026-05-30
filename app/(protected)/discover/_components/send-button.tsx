'use client'

import FriendPickerPopup from '@/components/friends/friend-picker-popup'

type Props = { eventId: string; eventTitle: string }

export default function SendButton({ eventId, eventTitle }: Props) {
  return (
    <FriendPickerPopup
      eventId={eventId}
      eventTitle={eventTitle}
      buttonClassName="text-xs font-semibold text-[#8E8E98] border border-white/10 rounded-xl px-3 py-2 hover:border-white/20 hover:text-[#F2F2F5] transition-all"
    />
  )
}
