// Search offers are short-lived quotes, not persistent inventory.
export class OfferCache<T> {
  private readonly values = new Map<string, { value: T; expires: number }>()
  constructor(private readonly ttl = 30 * 60_000, private readonly max = 3000) {}
  set(key: string, value: T) {
    this.values.delete(key)
    this.values.set(key, { value, expires: Date.now() + this.ttl })
    while (this.values.size > this.max) this.values.delete(this.values.keys().next().value!)
  }
  get(key: string): T | undefined {
    const entry = this.values.get(key)
    if (!entry) return
    if (entry.expires <= Date.now()) { this.values.delete(key); return }
    return entry.value
  }
}
