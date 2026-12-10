import type { CreditSection } from './logic'

/**
 * 2026 멋사 연말 보고서: 숫자, 행사, 사진, 문구를 모두 여기서 고칩니다. (서버는 쓰지 않아요. 사진은 공개돼도 괜찮은 것만!)
 *
 * ## 사진 바꾸는 법
 * 1. 사진을 `public/report/<slug>/` 폴더에 넣습니다. 예: `public/report/ot/1.webp`
 *    - 세로 사진 권장(3:4 정도), 가로 약 1080px, WebP 또는 JPG, 한 장에 300KB 이하.
 *    - 얼굴이 가운데 오게 잘라 두면 카드 표지·켄 번스 효과에서 덜 잘려요.
 * 2. 아래 EVENTS 의 `photos` 목록을 새 파일 이름으로 바꿉니다. 첫 번째 사진이 추억 카드 표지예요.
 *    예: `photos: ['/report/ot/1.webp', '/report/ot/2.webp', ...]` (사진 수는 자유, 4~6장이 보기 좋아요)
 *
 * `captions` 는 같은 순서의 사진 위에 뜨는 문구예요 (사진 한 장에 한 줄). 사진보다 적으면 나머지 사진엔 문구가 없고,
 * 중간 사진만 문구 없이 두려면 그 자리에 `''` 를 넣으세요.
 * 문구 없이 사진만 보여 주려면 `captions: []` 로 비워 두세요.
 */

export interface ReportEvent {
  slug: string
  title: string
  subtitle: string
  /** 'YYYY-MM-DD' (한국 날짜). */
  date: string
  /** 표지 위 작은 그림과 임시 사진에 쓰는 이모지. */
  emoji: string
  /** 이 추억의 색: 슬라이드 배경 그라디언트 [진한 색, 밝은 색]. */
  colors: [string, string]
  photos: string[]
  captions: string[]
  /**
   * 멤버 모두가 사진을 올리는 추억 (종무식): 위의 photos 는 비워 두고, 올라온 사진이 순서대로 들어가요. 다른 추억은
   * 여기 적힌 사진 그대로이고 앱에서 바꿀 수 없어요.
   */
  open?: boolean
}

export const REPORT_YEAR = 2026
export const CLUB_NAME = '멋쟁이사자처럼 홍익대학교'

/** 오프닝 숫자들. */
export const STATS = {
  /** 올해 모인 횟수. */
  meetings: 19,
  /** 올해 들어온 아기사자 수. */
  babyLions: 29,
  /** 올해 남긴 커밋 수. (모르게 되면 null: "커밋 수백 개를 남겼어요" 라고 보여 줘요.) */
  commits: 5727 as number | null,
}

/** 배경 음악: 나중에 public/report/ 에 음원을 넣고 경로를 적으면 확인하기를 누른 뒤부터 재생돼요. 지금은 없음. */
export const SOUNDTRACK: string | null = null

export const EVENTS: ReportEvent[] = [
  {
    slug: 'ot',
    title: '아기사자 OT',
    subtitle: '처음 만난 날, 모든 게 시작됐어요',
    date: '2026-03-10',
    emoji: '🦁',
    colors: ['#3b1d60', '#f6a6c1'],
    photos: ['/report/ot/1.jpg', '/report/ot/2.jpg', '/report/ot/3.jpg'],
    captions: [],
  },
  {
    slug: 'mt',
    title: 'MT',
    subtitle: '밤새 웃고 떠들던 첫 여행',
    date: '2026-03-13',
    emoji: '🏕️',
    colors: ['#12355b', '#7fd1c7'],
    photos: [1, 2, 3, 4, 5, 6].map((n) => `/report/mt/${n}.jpg`),
    captions: [
      '도착하자마자 다 같이 저녁 한 끼 🍚',
      '밤공기 맞으며 다 같이 한 컷 📸',
      '게임 한 판에 웃음이 빵 터지고 🤣',
      '밤바다 모래사장 위에서 🌙',
      '마주 앉아 만든 하트 🫶',
      '바닷가에서 다 함께, 잊지 못할 MT 🌊',
    ],
  },
  {
    slug: 'agedon',
    title: '애거돈',
    subtitle: '여름 한가운데, 아이디어가 쏟아진 날',
    date: '2026-07-23',
    emoji: '💡',
    colors: ['#5a2a0c', '#ffcf5c'],
    photos: [1, 2, 3].map((n) => `/report/agedon/${n}.jpg`),
    captions: ['노트북 앞에서 모두가 진지했던 하루 💻', '수상팀, 축하해요! 🏆', '또 하나의 수상팀, 박수 👏'],
  },
  {
    slug: 'central-hackathon',
    title: '중앙해커톤',
    subtitle: '전국의 사자들과 함께한 해커톤',
    date: '2026-08-25',
    emoji: '💻',
    colors: ['#0b1d3a', '#6c8cff'],
    photos: [1, 2, 3, 4].map((n) => `/report/central-hackathon/${n}.jpg`),
    captions: ['코엑스 마곡, 해커톤 입장! 🎟️', '둘러앉아 버거로 든든하게 충전 🍔', '무대에 올라 발표까지 🎤', '애니멀 리그 앞에서 다 함께 📸'],
  },
  {
    slug: 'sinchon-thon',
    title: '신촌톤',
    subtitle: '신촌의 사자들이 한자리에',
    date: '2026-08-29',
    emoji: '🔥',
    colors: ['#4a0d1f', '#ff7a59'],
    photos: [1, 2, 3, 4, 5, 6, 7].map((n) => `/report/sinchon-thon/${n}.jpg`),
    captions: [
      '이름표부터 설렜던 아침 🪪',
      '다섯 학교 사자들이 한자리에',
      '팀마다 포즈는 제각각 📸',
      '두 손 활짝, 신난 우리 팀 🙌',
      '나란히 서서 브이 ✌️',
      '아침부터 밤까지, 끝까지 파이팅 💪',
      '마지막까지 웃으며, 신촌톤 끝! 🔥',
    ],
  },
  {
    slug: 'kickoff',
    title: '킥오프',
    subtitle: '데모데이 수익화의 시작을 알린 날',
    date: '2026-10-31',
    emoji: '🚀',
    colors: ['#06263a', '#4fd1c5'],
    photos: [1, 2, 3, 4, 5].map((n) => `/report/kickoff/${n}.jpg`),
    captions: [
      '수익화의 첫걸음, 킥오프 🚀',
      '풀고 싶은 문제를 숫자로 짚어 보고 📊',
      '팀마다 준비한 서비스를 처음 공개했어요',
      '팀원들과 나란히 서서 발표 🎤',
      '데모데이를 향해, 이제 시작이에요 ✨',
    ],
  },
  {
    slug: 'demoday',
    title: '신촌연합 데모데이',
    subtitle: '한 학기 동안 만든 것을 보여준 날',
    date: '2026-11-21',
    emoji: '🏆',
    colors: ['#1c1446', '#f6c453'],
    photos: [1, 2, 3, 4, 5].map((n) => `/report/demoday/${n}.jpg`),
    captions: [
      '부스 앞에서 우리 서비스 자랑 📣',
      'COZ:E 동상 수상! 🥉',
      'hama도 동상 수상! 🥉',
      '한 학기를 함께한 모두, 다 같이 한 컷 📸',
      '수고했어요, 뒤풀이까지 완벽 🍻',
    ],
  },
  {
    slug: 'closing',
    title: '종무식',
    subtitle: '멋사의 마지막을 기록해보세요',
    date: '2026-12-17',
    emoji: '🎄',
    colors: ['#3b0d16', '#f3dc9b'],
    photos: [],
    captions: [],
    open: true,
  },
]

/** 엔딩 크레딧의 '함께한 순간들'에만 이어서 나오는 행사 (추억 카드는 없어요). EVENTS 다음에 차례대로. */
export const CREDIT_EXTRAS: { title: string; date: string }[] = []

/** 엔딩 크레딧 명단: 적힌 그대로, 이 순서대로 올라가요. 보고 있는 사람의 이름은 금색으로 빛나요. */
export const CREDITS: CreditSection[] = [
  { title: '대표', parts: [{ names: ['황신애'] }] },
  {
    title: '운영진',
    parts: [
      { part: '기획/디자인', names: ['강채원', '고다현'] },
      { part: '프론트엔드', names: ['김준희', '이윤서', '이정인'] },
      { part: '백엔드', names: ['박서영', '윤서현', '최우혁', '황신애'] },
    ],
  },
  {
    title: '아기사자',
    parts: [
      { part: '기획/디자인', names: ['권소윤', '김유진', '박성찬', '박예원', '이호석'] },
      {
        part: '프론트엔드',
        names: ['강기명', '권오진', '김민준', '안정규', '윤서영', '이남혁', '이상빈', '이주희', '조민서', '진려원', '한정후'],
      },
      {
        part: '백엔드',
        names: ['강상준', '김지윤', '김호준', '박수민', '배승원', '송승환', '신현성', '원지현', '유현준', '이한재', '장선우', '주해윤', '피윤혁'],
      },
    ],
  },
]
