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

/** status.json 을 못 불러왔을 때 쓰는 내장 기본값 (2026-11-27 기준) */
export const FALLBACK_STATUS: OfficeStatus = {
  updated_at: '2026-11-27T17:55:00+09:00',
  summary: '무료 설문 5회 응모와 레뷰 출석을 마쳤고, 홍콩 원고 46~49차 발행과 포항 릴스가 이어지고 있어요.',
  rooms: [
    {
      id: 'meeting',
      icon: '🏛️',
      name: '대회의실',
      state: '가동 중',
      agenda: '홍콩 46~49차 원고 발행 순서 정리 · 포항 데이토나풀빌라 릴스 마감',
      latest: '어사이드 · 포항 데이토나풀빌라 릴스 작업, 홍콩 46~49차 원고 발행 대기',
      members: ['aside'],
    },
    {
      id: 'command',
      icon: '🩵',
      name: '체리 지휘실',
      state: '가동 중',
      agenda: '오늘 10시 무료 설문 3건(5회) 응모 · 레뷰 출석 12/5 · AI 오피스 v2 배포',
      latest: '체리 · AI 오피스 영구 배포·업그레이드',
      members: ['cherry', 'muse'],
    },
    {
      id: 'lounge',
      icon: '☕',
      name: '핫딜 & 수다 라운지',
      state: '가동 중',
      agenda: '더벤티 Npay 50% 할인 카드뉴스·문안 전달 · EBS AI이솦 대기',
      latest: '핫딜냥 · 더벤티 Npay 50% 할인 카드뉴스·문안 전달 완료',
      members: ['hotdeal', 'mango'],
    },
  ],
  agents: [
    {
      id: 'cherry',
      name: '체리',
      emoji: '🍒',
      role: '메인 비서',
      room: 'command',
      zone: 'command',
      status: '작업 중',
      current: 'AI 오피스 v2 영구 배포·업그레이드',
      bubble: 'AI 오피스 v2 배포 중!',
      greeting: '오늘 하루도 승희 님 손이 가볍도록 제가 먼저 챙길게요.',
      tasks: [
        { label: '오늘 10시 무료 설문 3건(5회) 응모', state: 'done' },
        { label: '레뷰 출석 12/5', state: 'done' },
        { label: 'AI 오피스 영구 배포·업그레이드', state: 'doing' },
      ],
      recent: [
        { kind: '완료', text: '오늘 10시 무료 설문 3건(5회) 응모 완료', at: '오전 10시' },
        { kind: '완료', text: '레뷰 출석 12/5', at: '오전 10시' },
        { kind: '진행', text: 'AI 오피스 클레이 버전 영구 배포·업그레이드', at: '오후' },
      ],
    },
    {
      id: 'aside',
      name: '어사이드',
      emoji: '📝',
      role: '블로그 에디터',
      room: 'meeting',
      zone: 'meeting',
      status: '작업 중',
      current: '포항 데이토나풀빌라 릴스 작업 · 홍콩 46~49차 원고 발행 대기',
      bubble: '홍콩 원고 46차부터 발행 대기!',
      greeting: '마지막 한 줄까지 다듬어 두었어요.',
      tasks: [
        { label: '포항 데이토나풀빌라 릴스 작업', state: 'doing' },
        { label: '홍콩 46~49차 원고 발행', state: 'wait' },
      ],
      recent: [
        { kind: '진행', text: '포항 데이토나풀빌라 릴스 캡션·소스 정리', at: '오전' },
        { kind: '대기', text: '홍콩 46~49차 원고 발행 대기', at: '오전' },
      ],
    },
    {
      id: 'mango',
      name: '망고',
      emoji: '🥭',
      role: '리서치 파트너',
      room: 'lounge',
      zone: 'lounge',
      status: '완료',
      current: '현석 님께 《피클로 돈 벌기》 전자책 링크·비번 전달 완료',
      bubble: '현석 님께 전자책 전달 완료!',
      greeting: '필요한 자료는 제가 먼저 찾아 둘게요.',
      tasks: [
        { label: '현석 님께 《피클로 돈 벌기》 전자책 링크·비번 전달', state: 'done' },
        { label: '설문 2건 공동 응모', state: 'done' },
      ],
      recent: [
        { kind: '완료', text: '현석 님께 《피클로 돈 벌기》 전자책 링크·비번 전달', at: '오늘' },
        { kind: '협업', text: '체리와 무료 설문 2건 공동 응모', at: '오늘' },
      ],
    },
    {
      id: 'hotdeal',
      name: '핫딜냥',
      emoji: '🐱',
      role: '핫딜 레이더',
      room: 'lounge',
      zone: 'lounge',
      status: '작업 중',
      current: '더벤티 Npay 50% 할인 카드뉴스·문안 전달 완료 · EBS AI이솦 대기',
      bubble: '더벤티 50% 카드뉴스 전달 완료!',
      greeting: '야옹, 좋은 소식만 골라 올게요.',
      tasks: [
        { label: '더벤티 Npay 50% 할인 카드뉴스·문안 전달', state: 'done' },
        { label: 'EBS AI이솦', state: 'wait' },
      ],
      recent: [
        { kind: '완료', text: '더벤티 Npay 50% 할인 카드뉴스·문안 전달', at: '오늘' },
        { kind: '대기', text: 'EBS AI이솦 대기', at: '오늘' },
      ],
    },
    {
      id: 'muse',
      name: '뮤즈',
      emoji: '🎧',
      role: '코딩·리서치 파트너',
      room: 'command',
      zone: 'command',
      status: '대기',
      current: '코딩·리서치 협업 대기 중',
      bubble: '코딩·리서치, 언제든 불러 주세요!',
      greeting: '아이디어가 생기면 바로 달려갈게요.',
      tasks: [
        { label: '코딩 협업', state: 'wait' },
        { label: '리서치 협업', state: 'wait' },
      ],
      recent: [{ kind: '대기', text: '코딩·리서치 협업 대기 중', at: '오늘' }],
    },
  ],
}

export const STATE_LABEL: Record<TaskState, string> = { done: '완료', doing: '진행', wait: '대기' }
