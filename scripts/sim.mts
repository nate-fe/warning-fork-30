import { makeFork, resolve, apply, type Side } from "../src/game.ts"
const opp = (s: Side): Side => (s === "left" ? "right" : "left")
function play(strategy: "trust" | "random" | "defy", decideSec: number) {
  let me = 0, rival = 0, t = 0, id = 1, swaps = 0, flipped = false
  while (true) {
    const final = t >= 25
    const f = makeFork(id++, final)
    const pick: Side = final || strategy === "random" ? (Math.random() < 0.5 ? "left" : "right") : strategy === "trust" ? opp(f.warned) : f.warned
    const before = me > rival
    const o = resolve(f, pick)
    ;[me, rival] = apply(o, me, rival)
    if (!final) rival += Math.floor(Math.random() * 3)
    if (o.kind === "swap") swaps++
    if (final) { flipped = before !== (me > rival); break }
    t += decideSec + 0.45
  }
  return { win: me > rival, swaps, flipped }
}
const N = 200000
for (const d of [0.4, 1.0, 2.5]) for (const s of ["trust", "random", "defy"] as const) {
  let w = 0, sw = 0, fl = 0
  for (let i = 0; i < N; i++) { const r = play(s, d); w += +r.win; sw += r.swaps; fl += +r.flipped }
  console.log(`decide ${d}s ${s}: win ${(100*w/N).toFixed(1)}%  swaps/game ${(sw/N).toFixed(2)}  final-door flips ${(100*fl/N).toFixed(1)}%`)
}
