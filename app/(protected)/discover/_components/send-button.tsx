'use client'

type Props = { eventId: string }

export default function SendButton({ eventId: _eventId }: Props) {
  return (
    <button
      onClick={() => {/* TODO: open friend picker and send event */}}
      className="text-xs font-semibold text-[#8E8E98] border border-white/10 rounded-xl px-3 py-2 hover:border-white/20 hover:text-[#F2F2F5] transition-all"
    >
      Send
    </button>
  )
}
