import { useState, type ReactNode } from 'react'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { ThemeProvider } from './ThemeProvider'
import { Toaster } from './ui/sonner'
import { TooltipProvider } from './ui/tooltip'

export default function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false
          }
        }
      })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme='light'>
        <TooltipProvider>
          {children}
          <Toaster richColors position='top-right' />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
