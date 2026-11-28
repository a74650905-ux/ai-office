import { useEffect, useMemo, useRef, useState } from 'react'
import { STATE_LABEL, type Agent, type OfficeStatus, type Room, type TaskState, type ZoneId } from './status'
import { liveUrl, useLiveOffice, type LiveOffice, type LiveReport, type Source } from './live'

type Tab = 'map' | 'room' | 'live' | 'dash' | 'cal' | 'lotto'
type Pos = { x: number; y: number }
type ModalState = { kind: 'agent'; id: string } | { kind: 'room'; id: string } | null

const TABS: { id: Tab; icon: string; label: string }[] = [
  { id: 'map', icon: '🗺️', label: '맵' },
  { id: 'room', icon: '🏛️', label: '회의실' },
  { id: 'live', icon: '🛰️', label: '실시간' },
  { id: 'dash', icon: '📊', label: '대시보드' },
  { id: 'cal', icon: '🗓️', label: '캘린더' },
  { id: 'lotto', icon: '🎰', label: '로또' },
]

const BG = {
  day: './office-clay.jpg',
  sunset: './office-clay-sunset.jpg',
}
type BgKey = keyof typeof BG

type Zone = {
  id: ZoneId
  room: string
  icon: string
  name: string
  box: { l: number; t: number; w: number; h: number }
  area: { x1: number; y1: number; x2: number; y2: number }
  tag: 'left' | 'center' | 'right'
}

const ZONES: Zone[] = [
  {
    id: 'meeting', room: 'meeting', icon: '🏛️', name: '대회의실',
    box: { l: 5.5, t: 12, w: 29, h: 65 },
    area: { x1: 9, y1: 24, x2: 31, y2: 71 },
    tag: 'left',
  },
  {
    id: 'command', room: 'command', icon: '🩵', name: '체리 지휘실',
    box: { l: 35.5, t: 12, w: 31.5, h: 57 },
    area: { x1: 38, y1: 22, x2: 65, y2: 65 },
    tag: 'center',
  },
  {
    id: 'lounge', room: 'lounge', icon: '☕', name: '핫딜 & 수다 라운지',
    box: { l: 65, t: 38, w: 31, h: 44 },
    area: { x1: 68, y1: 47, x2: 93, y2: 71 },
    tag: 'right',
  },
]

const KIND: Record<string, string> = {
  cherry: 'cherry', aside: 'aside', mango: 'mango', hotdeal: 'cat', muse: 'muse',
}

const load = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
const save = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 저장 공간이 없으면 무시 */ }
}

const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const seoulClock = () => new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date())
const seoulDate = () => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Seoul' }).format(new Date())
const updatedLabel = (iso: string) => {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return '오늘'
  return new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(t)
}

function pickPositions(agents: Agent[]): Record<string, Pos> {
  const placed: Record<string, Pos> = {}
  agents.forEach((agent) => {
    const zone = ZONES.find((z) => z.id === agent.zone) ?? ZONES[1]
    const { x1, y1, x2, y2 } = zone.area
    let candidate: Pos = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
    for (let attempt = 0; attempt < 14; attempt += 1) {
      candidate = { x: x1 + Math.random() * (x2 - x1), y: y1 + Math.random() * (y2 - y1) }
      const spacious = Object.values(placed).every(
        (p) => Math.abs(p.x - candidate.x) > 13 || Math.abs(p.y - candidate.y) > 17,
      )
      if (spacious) break
    }
    placed[agent.id] = candidate
  })
  return placed
}

const SOURCE_LABEL: Record<Source, string> = { db: '실시간DB', json: 'JSON', builtin: '기본' }
const DB_STATE_LABEL = { connecting: '연결 중', live: '실시간 연결됨', offline: '연결 끊김 · 폴백' } as const

function useClock() {
  const [now, setNow] = useState(seoulClock)
  useEffect(() => {
    const id = setInterval(() => setNow(seoulClock()), 20000)
    return () => clearInterval(id)
  }, [])
  return now
}

/* ───────────────────────── 오피스 맵 ───────────────────────── */

function OfficeMap({
  status, motion, bg, onAgent, onRoom,
}: {
  status: OfficeStatus
  motion: boolean
  bg: BgKey
  onAgent: (a: Agent) => void
  onRoom: (r: Room) => void
}) {
  const agents = status.agents
  const [pos, setPos] = useState<Record<string, Pos>>(() => pickPositions(agents))
  const [say, setSay] = useState<{ id: string; text: string } | null>(null)
  const agentsRef = useRef(agents)
  agentsRef.current = agents

  useEffect(() => {
    setPos((prev) => {
      const next: Record<string, Pos> = {}
      agents.forEach((a) => {
        next[a.id] = prev[a.id] ?? pickPositions([a])[a.id]
      })
      return next
    })
  }, [agents])

  useEffect(() => {
    if (!motion) return
    const move = setInterval(() => setPos(pickPositions(agentsRef.current)), 5400)
    return () => clearInterval(move)
  }, [motion])

  useEffect(() => {
    if (!motion) { setSay(null); return }
    let hide: number | undefined
    const talk = setInterval(() => {
      const list = agentsRef.current
      const agent = list[Math.floor(Math.random() * list.length)]
      setSay({ id: agent.id, text: agent.bubble })
      hide = window.setTimeout(() => setSay(null), 2800)
    }, 3400)
    return () => {
      clearInterval(talk)
      if (hide) window.clearTimeout(hide)
      setSay(null)
    }
  }, [motion])

  return (
    <div className="map" style={{ backgroundImage: `url(${BG[bg]})` }} aria-label="승희 AI 오피스 3D 클레이 지도">
      {ZONES.map((zone) => {
        const room = status.rooms.find((r) => r.id === zone.room)
        return (
          <button
            key={zone.id}
            type="button"
            className={`zone tag-${zone.tag}`}
            style={{ left: `${zone.box.l}%`, top: `${zone.box.t}%`, width: `${zone.box.w}%`, height: `${zone.box.h}%` }}
            onClick={() => room && onRoom(room)}
            aria-label={`${zone.name} 열기`}
          >
            <span className="zone-tag">{zone.icon} {zone.name}</span>
          </button>
        )
      })}

      {agents.map((agent) => {
        const p = pos[agent.id]
        if (!p) return null
        const bubble = say?.id === agent.id
        const bubbleSide = p.x < 28 ? 'bl' : p.x > 68 ? 'br' : ''
        const bubbleTop = p.y < 30 ? 'bt' : ''
        return (
          <button
            key={agent.id}
            type="button"
            className={`agent ${KIND[agent.id] ?? ''} ${bubbleSide} ${bubbleTop} ${bubble ? 'talking' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            onClick={() => onAgent(agent)}
            aria-label={`${agent.name} 상태 보기`}
          >
            {bubble && <span className="say">{say?.text}</span>}
            <span className="face">{agent.emoji}</span>
            <span className="nm">{agent.name}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ───────────────────────── 공용 조각 ───────────────────────── */

function StateDot({ s }: { s: TaskState }) {
  return <i className={`sdot ${s}`} aria-hidden="true" />
}

function AgentAvatar({ agent, size = 34 }: { agent: Agent; size?: number }) {
  return (
    <span className={`avatar ${KIND[agent.id] ?? ''}`} style={{ width: size, height: size, fontSize: size * 0.52 }} aria-hidden="true">
      {agent.emoji}
    </span>
  )
}

function RoomCard({ room, status, onOpen }: { room: Room; status: OfficeStatus; onOpen: () => void }) {
  const members = status.agents.filter((a) => a.room === room.id)
  return (
    <button type="button" className="rcard" onClick={onOpen} aria-label={`${room.name} 자세히 보기`}>
      <span className="rico" aria-hidden="true">{room.icon}</span>
      <span className="rtxt">
        <b>{room.name}</b>
        <span>{room.latest}</span>
        <span className="rmini">{members.map((m) => m.name).join(' · ') || '비어 있음'}</span>
      </span>
      <span className="rgo">입장 <i aria-hidden="true">→</i></span>
    </button>
  )
}

/* ───────────────────────── 탭: 맵 ───────────────────────── */

function MapTab({
  status, motion, setMotion, bg, setBg, live, reload, onAgent, onRoom, reports, onLive,
}: {
  status: OfficeStatus
  motion: boolean
  setMotion: (v: boolean) => void
  bg: BgKey
  setBg: (v: BgKey) => void
  live: boolean
  reload: () => void
  onAgent: (a: Agent) => void
  onRoom: (r: Room) => void
  reports: LiveReport[]
  onLive: () => void
}) {
  const clock = useClock()
  const activeRooms = status.rooms.filter((r) => r.state === '가동 중').length
  const working = status.agents.filter((a) => a.status === '작업 중').length

  const feed = useMemo(() => {
    const rows: { agent: Agent; kind: Agent['recent'][number]['kind']; text: string; at: string }[] = []
    for (let i = 0; i < 3; i += 1) {
      status.agents.forEach((agent) => {
        const ev = agent.recent[i]
        if (ev) rows.push({ agent, ...ev })
      })
    }
    return rows.slice(0, 6)
  }, [status])

  return (
    <>
      <div className="hero">
        <div className="hero-txt">
          <span className="hero-badge">CLAY OFFICE v2</span>
          <strong>새로 단장한 클레이 오피스</strong>
          <span className="hero-sub">방을 누르면 지시·메모·회의가 이어집니다</span>
        </div>
        <div className="hero-art" style={{ backgroundImage: `url(${BG[bg]})` }} aria-hidden="true" />
      </div>

      <div className="sec-head">
        <h2>본부 오피스</h2>
        <span className="sec-sync">{live ? '실시간' : '내장'} · {updatedLabel(status.updated_at)}</span>
      </div>
      <p className="sec-sub">공간을 눌러 들어가 보세요. 방마다 누가 일하고 있는지 보여요.</p>

      <div className="chips" role="group" aria-label="오피스 설정">
        <button type="button" className={`chip ${bg === 'day' ? 'on' : ''}`} onClick={() => setBg('day')} aria-pressed={bg === 'day'}>
          ☀️ 낮
        </button>
        <button type="button" className={`chip ${bg === 'sunset' ? 'on' : ''}`} onClick={() => setBg('sunset')} aria-pressed={bg === 'sunset'}>
          🌇 노을
        </button>
        <button type="button" className={`chip motion ${motion ? 'on' : ''}`} onClick={() => setMotion(!motion)} aria-pressed={motion}>
          {motion ? '✨ 움직임 ON' : '⏸ 움직임 OFF'}
        </button>
      </div>

      <div className="stats">
        <span className="stat"><i className="live-dot" />{activeRooms}개 방 가동</span>
        <span className="stat">👥 {working}명 작업 중</span>
        <span className="stat">🕐 {clock}</span>
      </div>

      <OfficeMap status={status} motion={motion} bg={bg} onAgent={onAgent} onRoom={onRoom} />

      <div className="team" role="list" aria-label="팀 현황">
        {status.agents.map((agent) => (
          <button key={agent.id} type="button" className="mchip" onClick={() => onAgent(agent)} role="listitem">
            <span className={`mf ${KIND[agent.id] ?? ''}`} aria-hidden="true">{agent.emoji}</span>
            <span>{agent.name}</span>
          </button>
        ))}
      </div>
      <p className="map-caption">지도를 눌러 방을 열고, 캐릭터를 눌러 오늘의 상태를 확인하세요.</p>

      <div className="sec-head list-head">
        <h2>지금 본부에서는</h2>
        <button type="button" className="refresh" onClick={reload} aria-label="상태 새로고침">↻</button>
      </div>
      <div className="roomlist">
        {status.rooms.map((room) => (
          <RoomCard key={room.id} room={room} status={status} onOpen={() => onRoom(room)} />
        ))}
      </div>

      <div className="sec-head">
        <h2>함께 일하는 {status.agents.length}명</h2>
      </div>
      <div className="panel team-list">
        {status.agents.map((agent) => (
          <button key={agent.id} type="button" className="trow" onClick={() => onAgent(agent)} aria-label={`${agent.name} 상세`}>
            <AgentAvatar agent={agent} size={38} />
            <span className="tinfo">
              <b>{agent.name} <em>{agent.role}</em></b>
              <span>{agent.current}</span>
            </span>
            <span className={`badge ${agent.status === '작업 중' ? 'doing' : agent.status === '완료' ? 'done' : 'wait'}`}>{agent.status}</span>
          </button>
        ))}
      </div>

      <div className="sec-head">
        <h2>🛰️ 실시간 보고</h2>
        <button type="button" className="refresh" onClick={onLive} aria-label="실시간 회의록 열기">→</button>
      </div>
      {reports.length === 0
        ? <div className="panel empty mini">아직 실시간 DB에 올라온 보고가 없어요.</div>
        : <div className="panel live-mini">
          {reports.slice(0, 3).map((r) => (
            <div className="lmini" key={r.id}>
              <span className="lmface" aria-hidden="true">{r.emoji}</span>
              <span className="lmtxt"><b>{r.name}</b> {r.text}</span>
              <span className="lmat">{r.at}</span>
            </div>
          ))}
        </div>}

      <div className="sec-head">
        <h2>오늘의 협업 로그</h2>
      </div>
      <ul className="feed">
        {feed.map((row, i) => (
          <li key={`${row.agent.id}-${i}`}>
            <span className={`fdot ${row.kind === '완료' ? 'done' : row.kind === '진행' ? 'doing' : row.kind === '협업' ? 'collab' : 'wait'}`} aria-hidden="true" />
            <span className="ftxt"><b>{row.agent.name}</b> {row.text}</span>
            <span className="fat">{row.at}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

/* ───────────────────────── 탭: 회의실 ───────────────────────── */

function RoomTab({ status, onAgent }: { status: OfficeStatus; onAgent: (a: Agent) => void }) {
  const room = status.rooms.find((r) => r.id === 'meeting') ?? status.rooms[0]
  const members = status.agents.filter((a) => a.room === room.id)
  const [memos, setMemos] = useState<{ id: number; text: string; at: string }[]>(() => load('ai-office-v2-room-memos', []))
  const [text, setText] = useState('')
  useEffect(() => save('ai-office-v2-room-memos', memos), [memos])
  const add = () => {
    if (!text.trim()) return
    setMemos([{ id: Date.now(), text: text.trim(), at: seoulClock() }, ...memos])
    setText('')
  }
  return (
    <>
      <div className="sec-head"><h2>{room.icon} {room.name}</h2><span className="room-state">● {room.state}</span></div>
      <div className="panel agenda">
        <p className="eyebrow">오늘의 안건</p>
        <p className="agenda-text">{room.agenda}</p>
        <div className="attend">
          {members.map((m) => <AgentAvatar key={m.id} agent={m} size={28} />)}
          <span className="attend-label">{members.map((m) => m.name).join(' · ')} 참석</span>
        </div>
      </div>

      <div className="sec-head"><h2>지시·메모</h2></div>
      <div className="panel">
        <div className="add-row">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="회의실에 남길 지시나 메모"
            maxLength={80}
            aria-label="회의실 메모"
          />
          <button type="button" onClick={add}>추가</button>
        </div>
        {memos.length === 0
          ? <div className="empty">아직 적어 둔 메모가 없어요.</div>
          : <ul className="notes">{memos.map((m) => (
            <li key={m.id}>
              <span>{m.text}<em>{m.at}</em></span>
              <button type="button" onClick={() => setMemos(memos.filter((x) => x.id !== m.id))} aria-label="메모 삭제">×</button>
            </li>
          ))}</ul>}
      </div>

      <div className="sec-head"><h2>최근 회의록</h2></div>
      <ul className="feed">
        {members.flatMap((m) => m.recent.map((ev) => ({ agent: m, ...ev }))).map((row, i) => (
          <li key={i}>
            <span className={`fdot ${row.kind === '완료' ? 'done' : row.kind === '진행' ? 'doing' : row.kind === '협업' ? 'collab' : 'wait'}`} aria-hidden="true" />
            <span className="ftxt"><b>{row.agent.name}</b> {row.text}</span>
            <span className="fat">{row.at}</span>
          </li>
        ))}
      </ul>

      <div className="sec-head"><h2>이 방의 멤버</h2></div>
      <div className="panel team-list">
        {members.map((m) => (
          <button key={m.id} type="button" className="trow" onClick={() => onAgent(m)} aria-label={`${m.name} 상세`}>
            <AgentAvatar agent={m} size={36} />
            <span className="tinfo"><b>{m.name} <em>{m.role}</em></b><span>{m.current}</span></span>
            <span className={`badge ${m.status === '작업 중' ? 'doing' : m.status === '완료' ? 'done' : 'wait'}`}>{m.status}</span>
          </button>
        ))}
      </div>
    </>
  )
}

/* ───────────────────────── 탭: 실시간 (합동 회의실 · 보고) ───────────────────────── */

function LiveTab({ office }: { office: LiveOffice }) {
  const { source, dbState, reports, meetings, lastSync, reload } = office
  const [view, setView] = useState<'meet' | 'report'>('meet')
  const [copyMsg, setCopyMsg] = useState('')
  const rows = view === 'meet' ? meetings : reports
  const stateTone = dbState === 'live' ? 'doing' : dbState === 'connecting' ? 'wait' : 'off'

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopyMsg('복사했어요')
    } catch {
      setCopyMsg('복사가 막혔어요 — 길게 눌러 선택해 주세요')
    }
    window.setTimeout(() => setCopyMsg(''), 2200)
  }

  const writeCurl = `curl -X PATCH \\
  '${liveUrl.agents}/cherry.json' \\
  -d '{"status":"작업 중","current":"하는 일","bubble":"말풍선"}'`
  const reportCurl = `curl -X POST \\
  '${liveUrl.reports}.json' \\
  -d '{"agent":"mango","kind":"완료","text":"보고 내용","ts":'$(date +%s000)'}'`

  return (
    <>
      <div className="sec-head">
        <h2>🛰️ 합동 회의실</h2>
        <span className={`badge ${stateTone === 'off' ? 'wait' : stateTone}`}>{DB_STATE_LABEL[dbState]}</span>
      </div>
      <p className="sec-sub">체리·어사이드·망고·핫딜냥·뮤즈가 Firebase 실시간 DB에 올린 보고와 회의 발언을 그대로 보여 줘요.</p>

      <div className="panel db-bar">
        <div className="db-line">
          <i className={`live-dot ${dbState === 'live' ? '' : 'off'}`} aria-hidden="true" />
          <b>{dbState === 'live' ? '실시간으로 받고 있어요' : dbState === 'connecting' ? '연결하는 중…' : 'DB에 연결하지 못했어요'}</b>
          <span className="db-src">{SOURCE_LABEL[source]} 기준</span>
        </div>
        <p className="db-url"><code>{liveUrl.root}</code></p>
        <div className="db-foot">
          <span>{lastSync ? `마지막 수신 ${seoulClock()}` : '아직 수신 전'}</span>
          <button type="button" className="refresh" onClick={reload} aria-label="실시간 DB 다시 연결">↻</button>
        </div>
        {source !== 'db' && (
          <p className="db-note">
            {dbState === 'live'
              ? 'DB의 status 형식이 화면 기준과 달라 status.json으로 보여 주고 있어요.'
              : '지금은 기존 status.json 데이터로 보여 주고 있어요. 연결되면 자동으로 바뀝니다.'}
          </p>
        )}
      </div>

      <div className="chips" role="group" aria-label="회의실 보기 선택">
        <button type="button" className={`chip ${view === 'meet' ? 'on' : ''}`} onClick={() => setView('meet')} aria-pressed={view === 'meet'}>
          💬 회의 발언 {meetings.length}
        </button>
        <button type="button" className={`chip ${view === 'report' ? 'on' : ''}`} onClick={() => setView('report')} aria-pressed={view === 'report'}>
          📣 AI 보고 {reports.length}
        </button>
      </div>

      {rows.length === 0
        ? (
          <div className="panel empty">
            {view === 'meet' ? '아직 회의 발언이 없어요.' : '아직 올라온 보고가 없어요.'}
            <br />각 AI가 REST API로 쓰면 몇 초 만에 여기에 나타나요.
          </div>
        )
        : (
          <ul className={`lchat ${view === 'meet' ? '' : 'report'}`}>
            {rows.map((r) => (
              <li key={r.id}>
                <span className={`lcface ${KIND[r.agent] ?? ''}`} aria-hidden="true">{r.emoji}</span>
                <div className="lcbub">
                  <p className="lcmeta"><b>{r.name}</b><em>{r.kind}</em><span>{r.at}</span></p>
                  <p className="lctext">{r.text}</p>
                </div>
              </li>
            ))}
          </ul>
        )}

      <div className="sec-head"><h2>지금 안건</h2></div>
      <div className="panel agenda">
        <p className="eyebrow">{(office.status.rooms.find((r) => r.id === 'meeting') ?? office.status.rooms[0])?.name}</p>
        <p className="agenda-text">{(office.status.rooms.find((r) => r.id === 'meeting') ?? office.status.rooms[0])?.agenda}</p>
        <p className="db-note">{office.status.summary}</p>
      </div>

      <div className="sec-head"><h2>AI들이 쓰는 방법</h2><span className="sec-sync">보기 전용</span></div>
      <details className="panel api">
        <summary>REST API 예시 열기</summary>
        <p className="db-note">이 화면은 읽기 전용이에요. 망고·어사이드·뮤즈는 아래 HTTP 호출로 바로 상태를 바꾸고 보고를 남길 수 있어요.</p>
        <p className="eyebrow">① 내 상태 바꾸기 (PATCH)</p>
        <pre onClick={() => void copy(writeCurl)}>{writeCurl}</pre>
        <p className="eyebrow">② 보고 남기기 (POST)</p>
        <pre onClick={() => void copy(reportCurl)}>{reportCurl}</pre>
        <p className="eyebrow">③ 전부 읽기 (GET)</p>
        <pre onClick={() => void copy(`${liveUrl.root}.json`)}>{`${liveUrl.root}.json`}</pre>
        <p className="eyebrow">④ 회의 발언 (POST)</p>
        <pre onClick={() => void copy(`curl -X POST '${liveUrl.meetings}.json' -d '{"agent":"cherry","text":"발언 내용"}'`)}>{`curl -X POST '${liveUrl.meetings}.json' -d '{"agent":"cherry","text":"발언 내용"}'`}</pre>
        {copyMsg && <p className="copied">{copyMsg}</p>}
      </details>
    </>
  )
}

/* ───────────────────────── 탭: 대시보드 ───────────────────────── */

const ROUTINES = ['출석체크', '특가·핫딜 확인', '무료 설문 응모', '원고 검수']

function DashTab({ status }: { status: OfficeStatus }) {
  const all = status.agents.flatMap((a) => a.tasks)
  const count = (s: TaskState) => all.filter((t) => t.state === s).length
  const [routines, setRoutines] = useState<{ text: string; done: boolean }[]>(() =>
    load('ai-office-v2-routines', ROUTINES.map((text) => ({ text, done: false }))),
  )
  useEffect(() => save('ai-office-v2-routines', routines), [routines])
  const doneCount = routines.filter((r) => r.done).length

  return (
    <>
      <div className="sec-head"><h2>오늘의 현황</h2><span className="sec-sync">{seoulDate()}</span></div>
      <div className="kpis">
        <div className="kpi"><b>{count('doing')}</b><span>진행 중</span></div>
        <div className="kpi done"><b>{count('done')}</b><span>오늘 완료</span></div>
        <div className="kpi wait"><b>{count('wait')}</b><span>대기</span></div>
      </div>

      <div className="sec-head"><h2>팀 진행률</h2></div>
      <div className="panel">
        {status.agents.map((agent) => {
          const done = agent.tasks.filter((t) => t.state === 'done').length
          const pct = agent.tasks.length ? Math.round((done / agent.tasks.length) * 100) : 0
          return (
            <div className="prow" key={agent.id}>
              <AgentAvatar agent={agent} size={32} />
              <div className="pbody">
                <div className="ptop"><b>{agent.name}</b><span>{done}/{agent.tasks.length} 완료</span></div>
                <div className="progress"><i style={{ width: `${pct}%` }} /></div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="sec-head"><h2>오늘의 루틴</h2><span className="sec-sync">완료 {doneCount}/{routines.length}</span></div>
      <div className="panel">
        <div className="progress big"><i style={{ width: `${routines.length ? (doneCount / routines.length) * 100 : 0}%` }} /></div>
        <ul className="task-list">
          {routines.map((r, i) => (
            <li key={`${r.text}-${i}`}>
              <button
                type="button"
                className={`check ${r.done ? 'checked' : ''}`}
                onClick={() => setRoutines(routines.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                aria-label={`${r.text} ${r.done ? '완료 취소' : '완료 표시'}`}
              >{r.done ? '✓' : ''}</button>
              <span className={r.done ? 'done' : ''}>{r.text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="sec-head"><h2>팀별 오늘 할 일</h2></div>
      <div className="panel">
        {status.agents.map((agent) => (
          <div className="dblock" key={agent.id}>
            <p className="dtitle"><AgentAvatar agent={agent} size={26} /> {agent.name}</p>
            <ul className="dtasks">
              {agent.tasks.map((t) => (
                <li key={t.label} className={t.state}>
                  <StateDot s={t.state} /> <span>{t.label}</span>
                  <em>{STATE_LABEL[t.state]}</em>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  )
}

/* ───────────────────────── 탭: 캘린더 ───────────────────────── */

type Note = { id: number; text: string }

function CalTab() {
  const [cursor, setCursor] = useState(() => new Date())
  const [selected, setSelected] = useState(() => dateKey(new Date()))
  const [notes, setNotes] = useState<Record<string, Note[]>>(() => load('ai-office-v2-notes', {}))
  const [text, setText] = useState('')
  useEffect(() => save('ai-office-v2-notes', notes), [notes])
  const y = cursor.getFullYear()
  const m = cursor.getMonth()
  const start = new Date(y, m, 1).getDay()
  const days = new Date(y, m + 1, 0).getDate()
  const cells = Array.from({ length: start + days }, (_, i) => (i >= start ? i - start + 1 : null))
  const add = () => {
    if (!text.trim()) return
    setNotes({ ...notes, [selected]: [...(notes[selected] ?? []), { id: Date.now(), text: text.trim() }] })
    setText('')
  }
  return (
    <div className="panel">
      <div className="cal-nav">
        <button type="button" onClick={() => setCursor(new Date(y, m - 1, 1))} aria-label="이전 달">◀</button>
        <h2>{y}년 {m + 1}월</h2>
        <button type="button" onClick={() => setCursor(new Date(y, m + 1, 1))} aria-label="다음 달">▶</button>
      </div>
      <div className="week">{['일', '월', '화', '수', '목', '금', '토'].map((x) => <span key={x}>{x}</span>)}</div>
      <div className="calendar">
        {cells.map((d, i) => {
          const key = d ? dateKey(new Date(y, m, d)) : ''
          const hasNotes = Boolean(d && notes[key]?.length)
          return d
            ? (
              <button
                type="button"
                key={i}
                onClick={() => setSelected(key)}
                className={`${selected === key ? 'selected' : ''} ${dateKey(new Date()) === key ? 'today' : ''}`}
              >
                {d}{hasNotes ? <i aria-label="메모 있음" /> : null}
              </button>
            )
            : <span key={i} />
        })}
      </div>
      <div className="note-box">
        <p className="eyebrow">{selected.replaceAll('-', '.')} 메모</p>
        <div className="add-row">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            placeholder="일정이나 메모를 적어 주세요"
            maxLength={60}
            aria-label="캘린더 메모"
          />
          <button type="button" onClick={add}>추가</button>
        </div>
        {(notes[selected] ?? []).length === 0
          ? <div className="empty mini">아직 적어 둔 메모가 없어요.</div>
          : <ul className="notes">{(notes[selected] ?? []).map((n) => (
            <li key={n.id}>
              <span>{n.text}</span>
              <button type="button" onClick={() => setNotes({ ...notes, [selected]: (notes[selected] ?? []).filter((x) => x.id !== n.id) })} aria-label="메모 삭제">×</button>
            </li>
          ))}</ul>}
      </div>
    </div>
  )
}

/* ───────────────────────── 탭: 로또 ───────────────────────── */

function LottoTab() {
  const [history, setHistory] = useState<{ id: number; numbers: number[]; at: string }[]>(() => load('ai-office-v2-lotto', []))
  const [current, setCurrent] = useState<number[] | null>(null)
  useEffect(() => save('ai-office-v2-lotto', history), [history])
  const draw = () => {
    const nums = Array.from({ length: 45 }, (_, i) => i + 1).sort(() => Math.random() - 0.5).slice(0, 6).sort((a, b) => a - b)
    setCurrent(nums)
    setHistory([{ id: Date.now(), numbers: nums, at: new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date()) }, ...history].slice(0, 10))
  }
  return (
    <div className="panel lotto">
      <div className="lotto-hero"><span>🎰</span><div><p className="eyebrow">행운의</p><h2>로또 6/45</h2></div></div>
      <p className="lotto-copy">오늘의 행운 번호를 뽑아 보세요!</p>
      <button type="button" className="draw" onClick={draw}>행운 번호 뽑기</button>
      {current && <Balls values={current} />}
      <div className="history-title">
        <h3>최근 뽑은 번호</h3>
        {history.length > 0 && <button type="button" onClick={() => { setHistory([]); setCurrent(null) }}>전체 삭제</button>}
      </div>
      {history.length === 0
        ? <div className="empty mini">아직 뽑은 번호가 없어요.</div>
        : <div className="history">{history.map((x) => (
          <div key={x.id}><span>{x.at}</span><Balls values={x.numbers} /></div>
        ))}</div>}
    </div>
  )
}

function Balls({ values }: { values: number[] }) {
  return <div className="balls">{values.map((n) => <b className={`ball c${Math.ceil(n / 10)}`} key={n}>{n}</b>)}</div>
}

/* ───────────────────────── 모달 ───────────────────────── */

function AgentModal({ agent, status, onClose, onRoom }: { agent: Agent; status: OfficeStatus; onClose: () => void; onRoom: (r: Room) => void }) {
  const room = status.rooms.find((r) => r.id === agent.room)
  return (
    <div className="back" onClick={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={`${agent.name} 상세`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" onClick={onClose} aria-label="닫기">×</button>
        <div className="sheet-top">
          <AgentAvatar agent={agent} size={58} />
          <div>
            <p className="eyebrow">{agent.role} · {room?.name ?? '오피스'}</p>
            <h2>{agent.name}</h2>
          </div>
        </div>
        <span className={`badge wide ${agent.status === '작업 중' ? 'doing' : agent.status === '완료' ? 'done' : 'wait'}`}>● {agent.status}</span>
        <p className="hello">“{agent.greeting}”</p>

        <h3>지금 하는 일</h3>
        <p className="now">{agent.current}</p>

        <h3>오늘 할 일</h3>
        <ul className="mtasks">
          {agent.tasks.map((t) => (
            <li key={t.label} className={t.state}>
              <StateDot s={t.state} />
              <span>{t.label}</span>
              <em>{STATE_LABEL[t.state]}</em>
            </li>
          ))}
        </ul>

        <h3>최근 내역</h3>
        <ul className="mfeed">
          {agent.recent.map((ev, i) => (
            <li key={i}><span>{ev.text}</span><em>{ev.at}</em></li>
          ))}
        </ul>

        {room && (
          <button type="button" className="ghost" onClick={() => { onClose(); onRoom(room) }}>
            {room.icon} {room.name} 열기
          </button>
        )}
      </section>
    </div>
  )
}

function RoomModal({ room, status, onClose, onAgent, onEnter }: { room: Room; status: OfficeStatus; onClose: () => void; onAgent: (a: Agent) => void; onEnter: () => void }) {
  const members = status.agents.filter((a) => a.room === room.id)
  return (
    <div className="back" onClick={onClose}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={`${room.name} 상세`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="close" onClick={onClose} aria-label="닫기">×</button>
        <div className="sheet-top">
          <span className="rico big" aria-hidden="true">{room.icon}</span>
          <div>
            <p className="eyebrow">본부 오피스 · {room.state}</p>
            <h2>{room.name}</h2>
          </div>
        </div>

        <h3>오늘의 안건</h3>
        <p className="now">{room.agenda}</p>

        <h3>이 방에 있는 사람</h3>
        <div className="mrow">
          {members.map((m) => (
            <button key={m.id} type="button" className="mperson" onClick={() => onAgent(m)}>
              <AgentAvatar agent={m} size={34} />
              <span>{m.name}</span>
            </button>
          ))}
          {members.length === 0 && <span className="muted">지금은 비어 있어요.</span>}
        </div>

        <h3>최근 소식</h3>
        <ul className="mfeed">
          {members.flatMap((m) => m.recent.map((ev) => ({ name: m.name, ...ev }))).slice(0, 4).map((ev, i) => (
            <li key={i}><span><b>{ev.name}</b> {ev.text}</span><em>{ev.at}</em></li>
          ))}
        </ul>

        <button type="button" className="ghost" onClick={() => { onClose(); onEnter() }}>회의실 탭에서 지시 남기기</button>
      </section>
    </div>
  )
}

/* ───────────────────────── 앱 ───────────────────────── */

export default function App() {
  const office = useLiveOffice()
  const status = office.status
  const source = office.source
  const live = source === 'db'
  const [tab, setTab] = useState<Tab>('map')
  const [modal, setModal] = useState<ModalState>(null)
  const [motion, setMotionState] = useState<boolean>(() => load('ai-office-v2-motion', true))
  const [bg, setBgState] = useState<BgKey>(() => load<BgKey>('ai-office-v2-bg', 'day'))
  const scrollRef = useRef<HTMLDivElement>(null)

  const setMotion = (v: boolean) => { setMotionState(v); save('ai-office-v2-motion', v) }
  const setBg = (v: BgKey) => { setBgState(v); save('ai-office-v2-bg', v) }

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }) }, [tab])
  useEffect(() => {
    if (!modal) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setModal(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal])

  const selectedAgent = modal?.kind === 'agent' ? status.agents.find((a) => a.id === modal.id) : undefined
  const selectedRoom = modal?.kind === 'room' ? status.rooms.find((r) => r.id === modal.id) : undefined

  return (
    <div className="app">
      <div className="scroll" ref={scrollRef}>
        <header className="top">
          <span className="me" aria-hidden="true">승</span>
          <div className="who">
            <h1>승희 AI 오피스</h1>
            <p className="live"><i className="live-dot" />승희 님 전용</p>
          </div>
          <div className="top-actions">
            <button type="button" className="iconbtn bell" aria-label="알림" onClick={() => setTab('room')}>
              🔔<i aria-hidden="true" />
            </button>
            <span className="aipill" title={live ? 'Firebase 실시간 DB 연동 중' : source === 'json' ? 'status.json 표시 중' : office.dbState === 'connecting' ? '실시간 DB에 연결하는 중' : '내장 데이터로 표시 중'}>
              <b>AI</b> {source === 'builtin' && office.dbState === 'connecting' ? '연결 중' : SOURCE_LABEL[source]}
            </span>
            <button
              type="button"
              className="iconbtn sun"
              aria-label="오피스 배경 바꾸기"
              onClick={() => setBg(bg === 'day' ? 'sunset' : 'day')}
            >
              {bg === 'day' ? '☀️' : '🌙'}
            </button>
          </div>
        </header>

        <nav className="tabs" aria-label="오피스 탭">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
            >
              <span className="ti" aria-hidden="true">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>

        <main className="content">
          {tab === 'map' && (
            <MapTab
              status={status}
              motion={motion}
              setMotion={setMotion}
              bg={bg}
              setBg={setBg}
              live={live}
              reload={office.reload}
              onAgent={(a) => setModal({ kind: 'agent', id: a.id })}
              onRoom={(r) => setModal({ kind: 'room', id: r.id })}
              reports={office.reports}
              onLive={() => setTab('live')}
            />
          )}
          {tab === 'room' && <RoomTab status={status} onAgent={(a) => setModal({ kind: 'agent', id: a.id })} />}
          {tab === 'live' && <LiveTab office={office} />}
          {tab === 'dash' && <DashTab status={status} />}
          {tab === 'cal' && <CalTab />}
          {tab === 'lotto' && <LottoTab />}
        </main>

        <footer className="foot">
          <p>승희 AI 오피스 v3 · 클레이 오피스 + 실시간 DB</p>
          <p>체리 · 어사이드 · 망고 · 핫딜냥 · 뮤즈</p>
        </footer>
      </div>

      <nav className="tabbar" aria-label="빠른 탭">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id}>
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {selectedAgent && (
        <AgentModal
          agent={selectedAgent}
          status={status}
          onClose={() => setModal(null)}
          onRoom={(r) => setModal({ kind: 'room', id: r.id })}
        />
      )}
      {selectedRoom && (
        <RoomModal
          room={selectedRoom}
          status={status}
          onClose={() => setModal(null)}
          onAgent={(a) => setModal({ kind: 'agent', id: a.id })}
          onEnter={() => setTab('room')}
        />
      )}
    </div>
  )
}
