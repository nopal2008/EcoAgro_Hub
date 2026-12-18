import { API_BASE_URL } from '@/lib/api/client'

export function startSseStream(accessToken: string, onEvent: (event: string, data: unknown) => void): () => void {
  const controller = new AbortController()
  let active = true

  async function connect() {
    try {
      const response = await fetch(`${API_BASE_URL}/stream`, {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${accessToken}`
        },
        signal: controller.signal
      })

      if (!response.ok || !response.body) return

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let currentEvent = 'message'

      while (active) {
        const { done, value } = await reader.read()

        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')

        buffer = lines.pop() ?? ''

        for (const rawLine of lines) {
          const line = rawLine.trim()

          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim()
          } else if (line.startsWith('data:')) {
            const rawData = line.slice(5).trim()

            try {
              onEvent(currentEvent, JSON.parse(rawData))
            } catch {
              onEvent(currentEvent, rawData)
            }
          }
        }
      }
    } catch {
      // Graceful fallback when SSE closes or aborts
    }
  }

  void connect()

  return () => {
    active = false
    controller.abort()
  }
}
