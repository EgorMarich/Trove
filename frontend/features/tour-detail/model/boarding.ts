export function flightDay(value?: string) {
  const iso = value?.trim().slice(0, 10).replace(/^(\d{2})\.(\d{2})\.(\d{4})$/, '$3-$2-$1')
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const date = new Date(iso + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return ''
  return new Intl.DateTimeFormat('ru-RU', {
    day:'numeric', month:'long', year:'numeric', timeZone:'UTC',
  }).format(date).replace(/ г\.$/, '')
}

// Retain the local clock supplied by the operator. Do not convert to device time.
export function flightClock(value?: string) {
  return value?.trim().match(/(?:^|T| )(\d{1,2}:[0-5]\d)(?::\d\d)?(?:[.,]\d+)?(?:Z|[+-]\d\d:?\d\d)?$/)?.[1]
    ?.replace(/^(\d):/, '0$1:').match(/^(?:[01]\d|2[0-3]):\d\d$/)?.[0] ?? ''
}

export function tearDistance(width: number) {
  return Math.min(108, Math.max(64, width * .42))
}
