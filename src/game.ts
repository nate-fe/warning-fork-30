// 경고 갈림길 30 — 게임 규칙 (화면과 분리된 순수 로직)

export const GAME_MS = 30_000
export const FINAL_AT_MS = 25_000 // 이 시점 이후 나오는 문은 '마지막 문'
export const DECIDE_MS = 3_000 // 3초 안에 안 고르면 운에 맡겨 아무 문이나 열림
export const WARNING_TRUST = 0.7 // 경고가 맞을 확률 (화면에 그대로 보여 줌)
export const SWAP_CHANCE = 0.18 // 안전한 문이 '⇄ 뒤바꿈'일 확률

export type Side = "left" | "right"

export type Fork = {
  id: number
  final: boolean
  warned: Side // 경고가 가리키는 문
  trap: Side // 실제 함정 문 (final 이면 ÷2 문)
  safeIsSwap: boolean
  safeGain: number
}

export type Outcome =
  | { kind: "gain"; amount: number }
  | { kind: "trap"; amount: number }
  | { kind: "swap" }
  | { kind: "double" }
  | { kind: "half" }

const other = (s: Side): Side => (s === "left" ? "right" : "left")

export function makeFork(id: number, final: boolean, rnd = Math.random): Fork {
  const warned: Side = rnd() < 0.5 ? "left" : "right"
  // 마지막 문은 경고가 '없음'(50:50). 그 외에는 70% 확률로 경고가 맞다.
  const trap = final ? (rnd() < 0.5 ? "left" : "right") : rnd() < WARNING_TRUST ? warned : other(warned)
  return {
    id,
    final,
    warned,
    trap,
    safeIsSwap: !final && rnd() < SWAP_CHANCE,
    safeGain: 1 + Math.floor(rnd() * 3),
  }
}

export function resolve(fork: Fork, pick: Side): Outcome {
  if (fork.final) return pick === fork.trap ? { kind: "half" } : { kind: "double" }
  if (pick === fork.trap) return { kind: "trap", amount: 2 }
  if (fork.safeIsSwap) return { kind: "swap" }
  return { kind: "gain", amount: fork.safeGain }
}

export function apply(o: Outcome, me: number, rival: number): [number, number] {
  switch (o.kind) {
    case "gain":
      return [me + o.amount, rival]
    case "trap":
      return [Math.max(0, me - o.amount), rival]
    case "swap":
      return [rival, me]
    case "double":
      return [me * 2, rival]
    case "half":
      return [Math.floor(me / 2), rival]
  }
}

export function outcomeLabel(o: Outcome): string {
  switch (o.kind) {
    case "gain":
      return `안전 +${o.amount}`
    case "trap":
      return `함정 −${o.amount}`
    case "swap":
      return "⇄ 뒤바꿈! 점수가 그림자와 맞바뀜"
    case "double":
      return "마지막 문 ×2"
    case "half":
      return "마지막 문 ÷2"
  }
}
