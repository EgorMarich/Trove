// Search offers are short-lived quotes, not persistent inventory.
export class OfferCache<T> {
  private readonly values = new Map<string, { value: T; expires: number }>()
  constructor(private readonly ttl = 30 * 60_000, private readonly max = 3000) {}
  set(key: string, value: T) {
    this.values.delete(key)
    this.values.set(key, { value, expires: Date.now() + this.ttl })
    while (this.values.size > this.max) this.values.delete(this.values.keys().next().value!)
  }
  recent(limit:number): T[] {
    const items:T[]=[]
    for (const key of [...this.values.keys()].reverse()) {
      const value=this.get(key)
      if (value!==undefined) items.push(value)
      if (items.length>=limit) break
    }
    return items
  }
  get(key: string): T | undefined {
    const entry = this.values.get(key)
    if (!entry) return
    if (entry.expires <= Date.now()) { this.values.delete(key); return }
    return entry.value
  }
}
