import FALLBACK_JSON from './fallback.json'

export type TaskState = 'done' | 'doing' | 'wait'
export type ZoneId = 'meeting' | 'command' | 'lounge'

export type AgentTask = { label: string; state: TaskState }
export type AgentEvent = { kind: '완료' | '진행' | '협업' | '대기'; text: string; at: string }

export type Agent = {
  id: string
  name: string
  emoji: string
  role: string
  room: string
  zone: ZoneId
  status: '작업 중' | '대기' | '완료'
  current: string
  bubble: string
  greeting: string
  tasks: AgentTask[]
  recent: AgentEvent[]
}

export type Room = {
  id: string
  icon: string
  name: string
  state: string
  agenda: string
  latest: string
  members: string[]
}

export type OfficeStatus = {
  updated_at: string
  summary: string
  rooms: Room[]
  agents: Agent[]
}

/**
 * status.json 도 실시간 DB도 못 불러왔을 때 쓰는 내장 기본값.
 * 실제 값은 status.json 과 같은 파일을 그대로 import 한다 (빌드 시점 스냅샷).
 */
export const FALLBACK_STATUS: OfficeStatus = FALLBACK_JSON as unknown as OfficeStatus

export const STATE_LABEL: Record<TaskState, string> = { done: '완료', doing: '진행', wait: '대기' }
