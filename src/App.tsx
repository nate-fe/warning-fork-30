import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, TriangleAlert, Repeat2 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import {
  DECIDE_MS,
  FINAL_AT_MS,
  GAME_MS,
  WARNING_TRUST,
  apply,
  makeFork,
  outcomeLabel,
  resolve,
  type Fork,
  type Outcome,
  type Side,
} from "@/game"

type Phase = "ready" | "playing" | "over"
type LogItem = { id: number; pick: Side; auto: boolean; outcome: Outcome; me: number; rival: number }

const REVEAL_MS = 450
const sideKo = (s: Side) => (s === "left" ? "왼쪽" : "오른쪽")

export default function App() {
  const [phase, setPhase] = useState<Phase>("ready")
  const [fork, setFork] = useState<Fork>(() => makeFork(1, false))
  const [me, setMe] = useState(0)
  const [rival, setRival] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [forkAge, setForkAge] = useState(0)
  const [reveal, setReveal] = useState<{ pick: Side; outcome: Outcome } | null>(null)
  const [log, setLog] = useState<LogItem[]>([])
  const [round, setRound] = useState(1) // 이번 방문에서 몇 판째인지 (메모리에만, 저장 안 함)

  // 타이머 루프에서 최신 값을 읽기 위한 ref
  const s = useRef({ phase, fork, me, rival, start: 0, forkStart: 0, revealUntil: 0 })
  s.current.phase = phase
  s.current.me = me
  s.current.rival = rival

  const reset = useCallback(() => {
    setPhase("ready")
    const f = makeFork(1, false)
    s.current.fork = f
    s.current.revealUntil = 0
    setFork(f)
    setMe(0)
    setRival(0)
    setElapsed(0)
    setForkAge(0)
    setReveal(null)
    setLog([])
    setRound((r) => r + 1)
  }, [])

  const choose = useCallback(
    (pick: Side, auto = false) => {
      const st = s.current
      const now = performance.now()
      if (st.phase === "over") {
        if (!auto && now >= st.revealUntil) reset() // 결과를 1초는 보게 한다
        return
      }
      if (now < st.revealUntil) return // 결과를 보여 주는 0.45초 동안은 입력 무시
      if (st.phase === "ready") {
        st.start = now
        setPhase("playing")
      }
      const f = st.fork
      const outcome = resolve(f, pick)
      const [m1, r1] = apply(outcome, st.me, st.rival)
      // 그림자도 문 하나마다 0~2점을 번다 (마지막 문에서는 안 움직임)
      const nm = m1
      const nr = f.final ? r1 : r1 + Math.floor(Math.random() * 3)
      st.me = nm
      st.rival = nr
      setMe(nm)
      setRival(nr)
      setReveal({ pick, outcome })
      setLog((l) => [{ id: f.id, pick, auto, outcome, me: nm, rival: nr }, ...l].slice(0, 6))
      st.revealUntil = now + REVEAL_MS
      st.forkStart = now + REVEAL_MS // 결과를 보는 동안은 3초 망설임 시계를 멈춘다
      if (f.final) {
        st.revealUntil = now + 1000
        st.phase = "over"
        setPhase("over")
        return
      }
      const next = makeFork(f.id + 1, false)
      st.fork = next // 다음 틱이 이미 연 문을 다시 열지 않도록 즉시 바꾼다
      window.setTimeout(() => {
        if (s.current.phase !== "playing") return
        setFork(next)
        setReveal(null)
      }, REVEAL_MS)
    },
    [reset],
  )

  // 키보드: ← → 만 쓴다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault()
        if (e.repeat) return
        choose(e.key === "ArrowLeft" ? "left" : "right")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [choose])

  // 탭을 떠나면 시계를 멈추고, 돌아오면 멈춘 시간만큼 밀어 준다 (몰래 3초가 지나 운에 맡겨지지 않게)
  useEffect(() => {
    let hiddenAt = 0
    const onVis = () => {
      const st = s.current
      if (document.hidden) hiddenAt = performance.now()
      else if (hiddenAt && st.phase === "playing") {
        const d = performance.now() - hiddenAt
        st.start += d
        st.forkStart += d
        st.revealUntil += d
        hiddenAt = 0
      }
    }
    document.addEventListener("visibilitychange", onVis)
    return () => document.removeEventListener("visibilitychange", onVis)
  }, [])

  // 게임 시계: 30초, 그림자 점수, 3초 망설이면 운에 맡김
  useEffect(() => {
    if (phase !== "playing") return
    s.current.forkStart = performance.now()
    const id = window.setInterval(() => {
      if (document.hidden) return
      const st = s.current
      const now = performance.now()
      const t = Math.min(GAME_MS, now - st.start)
      setElapsed(t)
      if (now < st.revealUntil) return
      // 25초가 지나면 지금 문을 '마지막 문'으로 바꾼다 (경고 없음, ×2 / ÷2)
      if (t >= FINAL_AT_MS && !st.fork.final) {
        const f = makeFork(st.fork.id, true)
        st.fork = f
        st.forkStart = now
        setFork(f)
        setForkAge(0)
        return
      }
      const age = now - st.forkStart
      setForkAge(age)
      // 3초 망설이거나 30초가 다 되면 운에 맡겨 연다
      if (t >= GAME_MS || age >= DECIDE_MS) choose(Math.random() < 0.5 ? "left" : "right", true)
    }, 50)
    return () => window.clearInterval(id)
  }, [phase, choose])

  const remain = Math.max(0, Math.ceil((GAME_MS - elapsed) / 1000))
  const decideLeft = Math.max(0, DECIDE_MS - forkAge)
  const won = me > rival
  const swaps = log.filter((l) => l.outcome.kind === "swap").length
  const pre = log[1]
  const flipped = phase === "over" && !!pre && (pre.me > pre.rival) !== won

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-3 px-3 py-3 sm:py-6">
      <header className="flex items-baseline justify-between gap-2">
        <h1 className="text-lg font-bold tracking-tight">경고 갈림길 30</h1>
        <span className="text-xs text-muted-foreground">{round}판째 · 기록 저장 안 함</span>
      </header>

      {/* 처음 3초에 보일 것: 경고 + 한 줄 규칙 */}
      <WarningBanner fork={fork} phase={phase} reveal={reveal} />
      {phase !== "over" && <RuleStrip />}

      {phase === "over" ? (
        <ResultCard me={me} rival={rival} won={won} swaps={swaps} flipped={flipped} lastFinal={log[0]} onRestart={reset} />
      ) : (
        <>
          <Scoreboard me={me} rival={rival} remain={remain} elapsed={elapsed} phase={phase} />
          <Doors fork={fork} reveal={reveal} onPick={choose} />
          <p className="text-center text-xs text-muted-foreground" aria-live="polite">
            {phase === "ready"
              ? "← → 를 누르면 시작합니다. 할 일은 둘 중 하나 고르기뿐."
              : `${(decideLeft / 1000).toFixed(1)}초 안에 안 고르면 아무 문이나 열립니다`}
          </p>
        </>
      )}

      <History log={log} />
      <About />
    </main>
  )
}

function WarningBanner({ fork, phase, reveal }: { fork: Fork; phase: Phase; reveal: { pick: Side; outcome: Outcome } | null }) {
  if (phase === "over") return null
  if (fork.final) {
    return (
      <Alert className="border-red-600 bg-red-50 text-red-950 dark:bg-red-950/40 dark:text-red-50">
        <TriangleAlert />
        <AlertTitle className="text-base font-bold">마지막 문 — 경고 없음</AlertTitle>
        <AlertDescription className="text-red-900">
          한쪽은 내 점수 ×2, 한쪽은 ÷2. 50:50 으로 판이 뒤집힙니다.
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert
      key={fork.id}
      className="border-amber-500 bg-amber-50 text-amber-950 motion-safe:animate-in motion-safe:fade-in dark:bg-amber-950/40 dark:text-amber-50"
    >
      <TriangleAlert />
      <AlertTitle className="text-base font-bold">
        {sideKo(fork.warned)} 문에 함정 경고 {fork.warned === "left" ? "◀" : "▶"}
      </AlertTitle>
      <AlertDescription className="text-amber-900">
        {reveal
          ? `경고가 ${fork.trap === fork.warned ? "맞았습니다" : "틀렸습니다"}.`
          : `경고는 ${Math.round(WARNING_TRUST * 100)}%만 맞습니다. 반대쪽엔 가끔 ⇄ 뒤바꿈 문이 있습니다.`}
      </AlertDescription>
    </Alert>
  )
}

function RuleStrip() {
  return (
    <div className="flex flex-wrap gap-1.5 text-xs" aria-label="규칙">
      <Badge variant="secondary">← → 로 문 열기</Badge>
      <Badge variant="secondary">안전 +1~3</Badge>
      <Badge variant="secondary">함정 −2</Badge>
      <Badge variant="secondary">⇄ 점수 맞바꿈</Badge>
      <Badge variant="secondary">그림자: 문마다 +0~2</Badge>
      <Badge variant="secondary">25초 뒤 ×2 / ÷2</Badge>
    </div>
  )
}

function Scoreboard({ me, rival, remain, elapsed, phase }: { me: number; rival: number; remain: number; elapsed: number; phase: Phase }) {
  const lead = me - rival
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-2">
        <div className="grid grid-cols-3 items-end text-center">
          <div>
            <div className="text-xs text-muted-foreground">나</div>
            <div className="text-3xl font-bold tabular-nums">{me}</div>
          </div>
          <div>
            <div className="text-2xl font-semibold tabular-nums">{remain}초</div>
            <Badge variant={lead > 0 ? "default" : lead < 0 ? "destructive" : "secondary"}>
              {lead > 0 ? `${lead}점 앞섬` : lead < 0 ? `${-lead}점 뒤짐` : "동점"}
            </Badge>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">그림자</div>
            <div className="text-3xl font-bold tabular-nums text-muted-foreground">{rival}</div>
          </div>
        </div>
        <Progress value={phase === "ready" ? 0 : (elapsed / GAME_MS) * 100} aria-label="남은 시간" />
      </CardContent>
    </Card>
  )
}

function Doors({ fork, reveal, onPick }: { fork: Fork; reveal: { pick: Side; outcome: Outcome } | null; onPick: (s: Side) => void }) {
  const door = (side: Side) => {
    const picked = reveal?.pick === side
    const isTrap = fork.trap === side
    let face: string = fork.final ? "×2 ?  ÷2 ?" : fork.warned === side ? "⚠ 경고" : "?"
    if (reveal) face = picked ? outcomeLabel(reveal.outcome) : fork.final ? (isTrap ? "÷2" : "×2") : isTrap ? "함정" : fork.safeIsSwap ? "⇄" : `+${fork.safeGain}`
    const tone = !reveal
      ? fork.warned === side && !fork.final
        ? "border-amber-500"
        : ""
      : picked
        ? reveal.outcome.kind === "trap" || reveal.outcome.kind === "half"
          ? "border-red-600 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-100"
          : reveal.outcome.kind === "swap"
            ? "border-violet-600 bg-violet-50 text-violet-900 dark:bg-violet-950/50 dark:text-violet-100"
            : "border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100"
        : "opacity-50"
    return (
      <Button
        variant="outline"
        onClick={() => onPick(side)}
        aria-label={`${sideKo(side)} 문 열기`}
        className={`h-40 flex-1 flex-col gap-2 border-2 text-base whitespace-normal sm:h-48 ${tone}`}
      >
        {side === "left" ? <ArrowLeft className="size-7" /> : <ArrowRight className="size-7" />}
        <span className="text-lg font-semibold">{sideKo(side)} 문</span>
        <span className="text-sm">{face}</span>
      </Button>
    )
  }
  return (
    <div className="flex gap-3" aria-live="polite">
      {door("left")}
      {door("right")}
    </div>
  )
}

function ResultCard({
  me,
  rival,
  won,
  swaps,
  flipped,
  lastFinal,
  onRestart,
}: {
  flipped: boolean
  me: number
  rival: number
  won: boolean
  swaps: number
  lastFinal?: LogItem
  onRestart: () => void
}) {
  const tie = me === rival
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">{tie ? "무승부" : won ? "그림자를 이겼다" : "그림자에게 졌다"}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {flipped && (
          <Badge className="w-fit bg-violet-700 text-white">마지막 문이 승패를 뒤집었다</Badge>
        )}
        <p className="text-4xl font-bold tabular-nums">
          {me} <span className="text-xl text-muted-foreground">: {rival}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {lastFinal ? outcomeLabel(lastFinal.outcome) : ""}
          {lastFinal?.auto ? " (운에 맡김)" : ""} · 뒤바꿈 {swaps}번
        </p>
        <div className="flex gap-3">
          <Button className="h-12 flex-1 text-base" onClick={onRestart}>
            <ArrowLeft /> 한 판 더
          </Button>
          <Button variant="outline" className="h-12 flex-1 text-base" onClick={onRestart}>
            한 판 더 <ArrowRight />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">← 나 → 아무거나 누르면 바로 다시 시작합니다. 점수는 어디에도 저장되지 않습니다.</p>
      </CardContent>
    </Card>
  )
}

function History({ log }: { log: LogItem[] }) {
  if (log.length === 0) return null
  return (
    <ul className="flex flex-col gap-1 text-sm" aria-label="최근 문">
      {log.map((l) => (
        <li key={l.id} className="flex items-center justify-between gap-2 border-b py-1 last:border-0">
          <span className="text-muted-foreground">
            {l.id}번 문 · {sideKo(l.pick)}
            {l.auto ? " (운에 맡김)" : ""}
          </span>
          <span className="flex items-center gap-1 font-medium">
            {l.outcome.kind === "swap" && <Repeat2 className="size-4" />}
            {outcomeLabel(l.outcome)} → {l.me}:{l.rival}
          </span>
        </li>
      ))}
    </ul>
  )
}

function About() {
  return (
    <Card size="sm" className="mt-4">
      <CardHeader>
        <CardTitle>왜 이렇게 만들었나</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
        <p>
          <b className="text-foreground">문제.</b> 짧은 쉬는 시간에 30초 게임을 여는 사람은, 규칙을 읽거나 손이 서툴러 첫 판에 지면 바로 닫습니다.
        </p>
        <p>
          <b className="text-foreground">해법.</b> 할 일은 매번 ← / → 둘 중 하나. 화면 맨 위 경고가 70%만 맞아서 실력(경고 읽기)과 운이 섞이고, ⇄ 뒤바꿈 문과 25초 뒤 마지막 ×2 / ÷2 문이 지고 있던 판을 뒤집습니다.
        </p>
        <p>
          <b className="text-foreground">기존 피하기 게임과 다른 점.</b> 반사신경 게임은 못하는 사람이 첫 판에서 떨어져 나갑니다. 여기서는 경고를 믿을지 말지가 유일한 판단이라, 손이 느려도 마지막 문까지 역전 기회가 남습니다.
        </p>
        <div>
          <b className="text-foreground">숫자로 본 운과 실력 (이 코드로 20만 판 모의 실행).</b>
          <table className="mt-1 w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="text-foreground">
                <th className="py-0.5 font-medium">문 하나에 1초 쓰는 사람</th>
                <th className="py-0.5 font-medium">승률</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>경고 반대쪽 문을 연다</td><td>43.7%</td></tr>
              <tr><td>아무 문이나 연다</td><td>31.4%</td></tr>
              <tr><td>경고한 문을 연다</td><td>18.9%</td></tr>
            </tbody>
          </table>
          <p className="mt-1">
            경고를 잘 읽으면 승률이 1.4배지만, 아무렇게나 해도 세 판에 한 판은 이깁니다. 경고를 따른 판의 37%는 마지막 문이 승패를 뒤집습니다. 다시 돌려 보려면 레포의 scripts/sim.mts.
          </p>
        </div>
        <p>
          <b className="text-foreground">경계 상황.</b> 시간은 프레임 수가 아니라 실제 시각(performance.now)으로 재서 느린 기기에서도 30초입니다. 탭을 떠나면 시계가 멈춥니다. 키를 꾹 눌러 생기는 반복 입력과 결과를 보여 주는 0.45초 동안의 입력은 무시하고, 판이 끝난 뒤 1초 동안은 다시 시작하지 않아 결과를 놓치지 않습니다. 캔버스·외부 글꼴·이미지 없이 그려서 처음 받는 파일은 모두 합쳐 약 100KB(gzip)입니다.
        </p>
        <p>
          <b className="text-foreground">일부러 하지 않은 것.</b> 최고 기록·랭킹·이어하기 같은 저장 기능은 없습니다. 새로고침하면 처음입니다. 사운드, 설정도 없습니다.
        </p>
        <p>
          <b className="text-foreground">임팩트 (추정).</b> 한 판 30초라 쉬는 시간 5분에 최대 10판입니다. 측정은 결과 화면에서 10초 안에 '한 판 더'를 누른 비율로 하고, 30% 미만이면 실패로 봅니다. 아직 실측 수치는 없습니다(저장을 하지 않아 이 데모에서는 집계하지 않음).
        </p>
      </CardContent>
    </Card>
  )
}
