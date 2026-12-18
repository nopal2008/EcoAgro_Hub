import Echo from 'laravel-echo'
import Pusher from 'pusher-js'

// Optional Laravel Reverb client with graceful fallback when Reverb server is offline
export function createReverbEcho(accessToken: string): Echo<'reverb'> | null {
  if (typeof window === 'undefined') return null

  const key = import.meta.env.VITE_REVERB_APP_KEY

  if (!key) return null

  try {
    ;(window as unknown as { Pusher: typeof Pusher }).Pusher = Pusher

    return new Echo({
      broadcaster: 'reverb',
      key,
      wsHost: import.meta.env.VITE_REVERB_HOST ?? 'localhost',
      wsPort: Number(import.meta.env.VITE_REVERB_PORT ?? 8080),
      wssPort: Number(import.meta.env.VITE_REVERB_PORT ?? 8080),
      forceTLS: (import.meta.env.VITE_REVERB_SCHEME ?? 'http') === 'https',
      enabledTransports: ['ws', 'wss'],
      auth: {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    })
  } catch {
    return null
  }
}
