import { useCallback, useEffect, useRef, useState } from 'react'
import { FALLBACK_STATUS, type OfficeStatus } from './status'

/* ────────────────────────────────────────────────────────────────
 * Firebase Realtime Database (REST + SSE) 연동
 * - 무료 Spark 요금제 · asia-southeast1(싱가포르)
 * - 비밀 경로(office_e6b25c86dd10) 아래에서만 읽기/쓰기 허용
 * - 읽기: EventSource(SSE) → 실시간, 실패 시 15초 폴링
 * - 쓰기: 각 AI가 curl/REST 로 직접 (앱은 보기 전용)
 * ──────────────────────────────────────────────────────────────── */

export const DB_HOST = 'https://seunghui-ai-office-default-rtdb.asia-southeast1.firebasedatabase.app'
export const DB_SECRET = 'office_e6b25c86dd10'
export const DB_ROOT = `${DB_HOST}/${DB_SECRET}`

export type RawReport = {
  agent?: string
  name?: string
  emoji?: string
  kind?: string
  text?: string
  at?: string
  ts?: number
}

export type LiveReport = {
  id: string
  agent: string
  name: string
  emoji: string
  kind: string
  text: string
  at: string
  ts: number
}

export type LiveMeeting = LiveReport

export type LiveMeta = {
  updated_at?: string
  version?: string
  boot_at?: string
}

type LiveTree = {
  status?: OfficeStatus
  reports?: Record<string, RawReport>
  meetings?: Record<string, RawReport>
  meta?: LiveMeta
}

export type Source = 'db' | 'json' | 'builtin'
export type DbState = 'connecting' | 'live' | 'offline'

const AGENT_META: Record<string, { name: string; emoji: string }> = {
  cherry: { name: '체리', emoji: '🍒' },
  aside: { name: '어사이드', emoji: '📝' },
  mango: { name: '망고', emoji: '🥭' },
  hotdeal: { name: '핫딜냥', emoji: '🐱' },
  muse: { name: '뮤즈', emoji: '🎧' },
}

const clone = <T,>(v: T): T => (v == null ? v : (JSON.parse(JSON.stringify(v)) as T))

const segsOf = (path: string) => path.split('/').filter(Boolean)

/** put: 해당 경로를 그대로 교체 */
function putAt(node: unknown, segs: string[], value: unknown): unknown {
  if (segs.length === 0) return value
  const [head, ...rest] = segs
  const base: Record<string, unknown> = node && typeof node === 'object' ? (node as Record<string, unknown>) : {}
  base[head] = putAt(base[head], rest, value)
  return base
}

/** patch: 해당 경로의 객체에 부분 병합 */
function patchAt(node: unknown, segs: string[], value: unknown): unknown {
  if (segs.length === 0) {
    if (value === null || typeof value !== 'object') return value
    const base = node && typeof node === 'object' ? (node as Record<string, unknown>) : {}
    return { ...base, ...(value as Record<string, unknown>) }
  }
  const [head, ...rest] = segs
  const base: Record<string, unknown> = node && typeof node === 'object' ? (node as Record<string, unknown>) : {}
  base[head] = patchAt(base[head], rest, value)
  return base
}

const seoulTime = (d: Date) =>
  new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(d)

const seoulStamp = (ts: number) =>
  new Intl.DateTimeFormat('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Seoul',
  }).format(new Date(ts))

/** push key(-Nx...)는 시간순으로 정렬된다 → ts가 없으면 키 순서로 대체 */
const keyTime = (key: string) => {
  const chars = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'
  let t = 0
  for (const c of key.slice(0, 8)) {
    const i = chars.indexOf(c)
    if (i < 0) return 0
    t = t * 64 + i
  }
  return t
}

function toList(raw: Record<string, RawReport> | undefined, fallbackKind: string): LiveReport[] {
  if (!raw || typeof raw !== 'object') return []
  const rows = Object.entries(raw)
    .filter(([, v]) => v && typeof v === 'object' && typeof v.text === 'string' && v.text.trim())
    .map(([key, v]) => {
      const agent = typeof v.agent === 'string' && v.agent ? v.agent : 'cherry'
      const meta = AGENT_META[agent] ?? { name: agent, emoji: '🤖' }
      const ts = typeof v.ts === 'number' ? v.ts : keyTime(key)
      return {
        id: key,
        agent,
        name: v.name?.trim() || meta.name,
        emoji: v.emoji?.trim() || meta.emoji,
        kind: v.kind?.trim() || fallbackKind,
        text: (v.text as string).trim(),
        at: v.at?.trim() || (ts ? seoulStamp(ts) : seoulTime(new Date())),
        ts,
      }
    })
  rows.sort((a, b) => b.ts - a.ts || (a.id < b.id ? 1 : -1))
  return rows.slice(0, 60)
}

function validStatus(v: unknown): v is OfficeStatus {
  const s = v as OfficeStatus | undefined
  return Boolean(s && Array.isArray(s.agents) && s.agents.length > 0 && Array.isArray(s.rooms))
}

const AGENT_ORDER = ['cherry', 'aside', 'mango', 'hotdeal', 'muse']
const ROOM_ORDER = ['meeting', 'command', 'lounge']

/**
 * RTDB는 배열을 숫자 키 객체로 돌려줄 수 있고, AI가 `agents/망고` 처럼 키로 쓰면
 * 객체가 된다. 둘 다 받아서 화면이 기대하는 배열 모양으로 맞춘다.
 */
function toArray<T extends Record<string, unknown>>(raw: unknown, order?: string[]): T[] | null {
  if (Array.isArray(raw)) return raw as T[]
  if (!raw || typeof raw !== 'object') return null
  const rows = Object.entries(raw as Record<string, unknown>)
    .filter(([, v]) => v && typeof v === 'object')
    .map(([key, v]) => ({ ...(v as Record<string, unknown>), id: (v as Record<string, unknown>).id ?? key }) as unknown as T)
  if (order) {
    const rank = (id: string) => {
      const i = order.indexOf(id)
      return i < 0 ? order.length : i
    }
    rows.sort((a, b) => rank(String((a as { id?: string }).id)) - rank(String((b as { id?: string }).id)))
  }
  return rows
}

function normalizeStatus(raw: unknown): OfficeStatus | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const agents = toArray<OfficeStatus['agents'][number]>(s.agents, AGENT_ORDER)
  const rooms = toArray<OfficeStatus['rooms'][number]>(s.rooms, ROOM_ORDER)
  if (!agents || agents.length === 0 || !rooms) return null
  return {
    updated_at: typeof s.updated_at === 'string' ? s.updated_at : new Date().toISOString(),
    summary: typeof s.summary === 'string' ? s.summary : '',
    rooms: rooms.map((r) => ({ ...r, members: Array.isArray(r?.members) ? r.members : [] })),
    agents: agents.map((a) => ({
      ...a,
      status: a?.status ?? '대기',
      current: a?.current ?? '',
      bubble: a?.bubble ?? '',
      greeting: a?.greeting ?? '',
      tasks: Array.isArray(a?.tasks) ? a.tasks : [],
      recent: Array.isArray(a?.recent) ? a.recent : [],
    })),
  }
}

export type LiveOffice = {
  status: OfficeStatus
  source: Source
  dbState: DbState
  reports: LiveReport[]
  meetings: LiveReport[]
  lastSync: number | null
  reload: () => void
}

export function useLiveOffice(): LiveOffice {
  const [tree, setTree] = useState<LiveTree | null>(null)
  const [jsonStatus, setJsonStatus] = useState<OfficeStatus | null>(null)
  const [dbState, setDbState] = useState<DbState>('connecting')
  const [lastSync, setLastSync] = useState<number | null>(null)
  const [tick, setTick] = useState(0)
  const esRef = useRef<EventSource | null>(null)

  /* 1) 폴백: status.json */
  const loadJson = useCallback(async () => {
    try {
      const res = await fetch(`./status.json?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const json = (await res.json()) as OfficeStatus
      if (!normalizeStatus(json)) throw new Error('empty status')
      setJsonStatus(json)
    } catch {
      setJsonStatus(null)
    }
  }, [])

  /* 2) 1회 전체 읽기 (SSE 초기값 보정·재연결용) */
  const snapshot = useCallback(async () => {
    try {
      const res = await fetch(`${DB_ROOT}.json?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const json = (await res.json()) as LiveTree | null
      if (json && typeof json === 'object') {
        setTree(json)
        setLastSync(Date.now())
        setDbState('live')
      }
    } catch {
      setDbState((prev) => (prev === 'live' ? prev : 'offline'))
    }
  }, [])

  useEffect(() => { void loadJson() }, [loadJson])

  /* 3) 실시간 스트림 */
  useEffect(() => {
    let stopped = false
    let retry: number | undefined

    const connect = () => {
      if (stopped) return
      try {
        const es = new EventSource(`${DB_ROOT}.json`)
        esRef.current = es
        es.onopen = () => setDbState('live')

        const apply = (ev: MessageEvent, mode: 'put' | 'patch') => {
          if (!ev.data) return
          let payload: { path?: string; data?: unknown }
          try { payload = JSON.parse(ev.data) as { path?: string; data?: unknown } } catch { return }
          const path = typeof payload.path === 'string' ? payload.path : '/'
          const segs = segsOf(path)
          setTree((prev) => {
            const base = clone(prev ?? {})
            const next = mode === 'put' ? putAt(base, segs, payload.data) : patchAt(base, segs, payload.data)
            return (next ?? {}) as LiveTree
          })
          setLastSync(Date.now())
          setDbState('live')
        }

        es.addEventListener('put', (e) => apply(e as MessageEvent, 'put'))
        es.addEventListener('patch', (e) => apply(e as MessageEvent, 'patch'))
        es.addEventListener('keep-alive', () => setDbState('live'))

        es.onerror = () => {
          es.close()
          esRef.current = null
          if (stopped) return
          setDbState((prev) => (prev === 'live' ? prev : 'offline'))
          // EventSource 자동 재연결에 맡기지 않고 8초 뒤 다시 시도 + 그 사이 폴링
          retry = window.setTimeout(connect, 8000)
        }
      } catch {
        setDbState('offline')
        retry = window.setTimeout(connect, 8000)
      }
    }

    void snapshot()
    connect()

    const poll = window.setInterval(() => {
      if (!esRef.current || esRef.current.readyState !== 1) void snapshot()
    }, 15000)

    return () => {
      stopped = true
      if (retry) window.clearTimeout(retry)
      window.clearInterval(poll)
      esRef.current?.close()
      esRef.current = null
    }
  }, [snapshot, tick])

  const reload = useCallback(() => {
    setDbState('connecting')
    setTick((v) => v + 1)
    void loadJson()
  }, [loadJson])

  const dbStatus = normalizeStatus(tree?.status)
  const status = dbStatus ?? jsonStatus ?? FALLBACK_STATUS
  const source: Source = dbStatus ? 'db' : jsonStatus ? 'json' : 'builtin'

  return {
    status,
    source,
    dbState,
    reports: toList(tree?.reports, '보고'),
    meetings: toList(tree?.meetings, '발언'),
    lastSync,
    reload,
  }
}

export const liveUrl = {
  root: DB_ROOT,
  status: `${DB_ROOT}/status`,
  agents: `${DB_ROOT}/status/agents`,
  reports: `${DB_ROOT}/reports`,
  meetings: `${DB_ROOT}/meetings`,
  meta: `${DB_ROOT}/meta`,
}
