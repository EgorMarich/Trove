export type PricePoint = { observedAt:string; amount:number }

// Changes are discrete observations. Unchanged checks do not add weight to the mean.
export function priceHistory(input:PricePoint[]) {
  const valid=input.filter(p=>Number.isFinite(Date.parse(p.observedAt)) && Number.isFinite(p.amount) && p.amount>0)
    .sort((a,b)=>Date.parse(a.observedAt)-Date.parse(b.observedAt))
  const points=valid.filter((p,i)=>!i || p.amount!==valid[i-1].amount).slice(-100)
  if (!points.length) return null
  const cents=points.map(p=>Math.round(p.amount*100))
  const min=Math.min(...cents), max=Math.max(...cents)
  const mean=cents.reduce((a,b)=>a+b,0)/cents.length
  const last=cents[cents.length-1]
  const days=new Set(points.map(p=>new Date(p.observedAt).toISOString().slice(0,10))).size
  const difference=days<3 ? null : Math.round((last/mean-1)*1000)/10
  const start=Date.parse(points[0].observedAt)
  const span=Date.parse(points[points.length-1].observedAt)-start
  const y=(amount:number)=>max===min?50:88-76*(amount-min)/(max-min)
  const series=points.map((point,i)=>({
    ...point, x:span?(Date.parse(point.observedAt)-start)*100/span:50, y:y(cents[i]),
  }))
  return {series,minimum:min/100,average:Math.round(mean)/100,averageY:y(mean),difference,atMinimum:last===min}
}

export function nearestPosition(points:{x:number}[],percent:number) {
  return points.reduce((best,p,i)=>Math.abs(p.x-percent)<=Math.abs(points[best].x-percent)?i:best,0)
}
