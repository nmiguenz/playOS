import { userInitials } from '@/utils/participants'

interface Props {
  user: { first_name: string; last_name: string; profile_photo_url: string | null }
  size?: number
  className?: string
}

export function PlayerAvatar({ user, size = 36, className = '' }: Props) {
  if (user.profile_photo_url) {
    return (
      <img
        src={user.profile_photo_url}
        alt=""
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    )
  }
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full bg-gray-700 flex items-center justify-center text-white font-bold shrink-0 ${className}`}
    >
      <span style={{ fontSize: size * 0.36 }}>{userInitials(user)}</span>
    </div>
  )
}
