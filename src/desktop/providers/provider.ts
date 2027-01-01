import type { ProviderStatus, Generation } from '../../domain.ts'
export interface Provider {
  id: string
  status(): Promise<ProviderStatus>
  login(open: (url: string) => Promise<void>): Promise<void>
  run(input: Generation, signal: AbortSignal, onText: (text: string) => void): Promise<void>
}
