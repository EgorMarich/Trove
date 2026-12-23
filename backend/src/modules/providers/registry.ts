import { providers } from './index'

export type ProviderHealthStatus = 'ready' | 'disabled' | 'degraded' | 'configured'

export interface ProviderHealth {
  id: string
  name: string
  status: ProviderHealthStatus
  capabilities: { search: boolean; priceCheck: boolean; booking: boolean; redirect: boolean; details?: boolean }
  checkedAt: string
  reason?: string
}

export async function getProviderHealth(): Promise<ProviderHealth[]> {
  const checkedAt = new Date().toISOString()
  return providers.map((provider) => {
    const enabled = 'enabled' in provider ? Boolean(provider.enabled) : true
    if (!enabled) return { id: provider.id, name: provider.name, status: 'disabled', capabilities: provider.capabilities, checkedAt, reason: 'Настройки или ключи отсутствуют либо некорректны' }
    return { id: provider.id, name: provider.name, status: 'configured', capabilities: provider.capabilities, checkedAt, reason: 'Настройки заполнены; соединение с API ещё не проверено' }
  })
}
