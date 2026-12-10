/**
 * 2026 멋사 연말 보고서: 숫자, 행사, 사진, 문구를 모두 여기서 고칩니다. (서버는 쓰지 않아요. 사진은 공개돼도 괜찮은 것만!)
 *
 * ## 사진 바꾸는 법
 * 1. 사진을 `public/report/<slug>/` 폴더에 넣습니다. 예: `public/report/ot/1.webp`
 *    - 세로 사진 권장(3:4 정도), 가로 약 1080px, WebP 또는 JPG, 한 장에 300KB 이하.
 *    - 얼굴이 가운데 오게 잘라 두면 카드 표지·켄 번스 효과에서 덜 잘려요.
 * 2. 아래 EVENTS 의 `photos` 목록을 새 파일 이름으로 바꿉니다. 첫 번째 사진이 추억 카드 표지예요.
 *    예: `photos: ['/report/ot/1.webp', '/report/ot/2.webp', ...]` (사진 수는 자유, 4~6장이 보기 좋아요)
 * 3. 지금 들어 있는 `*.svg` 는 임시 그림입니다. 진짜 사진으로 바꾼 뒤 지워도 돼요.
 *
 * `captions` 는 사진 위에 한 줄씩 차례로 뜨는 문구예요. 몇 개든 괜찮고, 사진보다 적으면 나머지 사진엔 문구가 없어요.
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

const photos = (slug: string, count: number) => Array.from({ length: count }, (_, i) => `/report/${slug}/${i + 1}.svg`)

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
    captions: ['도착하자마자 다 같이 저녁 한 끼 🍚', '밤공기 맞으며 다 같이 한 컷 📸', '게임, 불꽃놀이, 그리고 건배까지 🎇', '바닷가에서 다 함께 어흥! 🦁'],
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
    subtitle: '전국의 사자들과 함께한 밤샘',
    date: '2026-08-25',
    emoji: '💻',
    colors: ['#0b1d3a', '#6c8cff'],
    photos: [1, 2, 3, 4].map((n) => `/report/central-hackathon/${n}.jpg`),
    captions: ['코엑스 마곡, 해커톤 입장! 🎟️', '버거로 충전하고, 무대에서 발표까지 🎤', '애니멀 리그 앞에서 다 함께 어흥! 🦁'],
  },
  {
    slug: 'sinchon-thon',
    title: '신촌톤',
    subtitle: '신촌의 사자들이 한자리에',
    date: '2026-08-29',
    emoji: '🔥',
    colors: ['#4a0d1f', '#ff7a59'],
    photos: [1, 2, 3, 4, 5, 6, 7].map((n) => `/report/sinchon-thon/${n}.jpg`),
    captions: ['이름표부터 설렜던 아침 🪪', '다섯 학교 사자들이 한자리에', '팀마다 포즈는 제각각 🙌', '아침부터 밤까지, 끝까지 파이팅 ✌️', '마지막은 역시 사자처럼, 어흥! 🦁'],
  },
  {
    slug: 'kickoff',
    title: '킥오프',
    subtitle: '데모데이 수익화의 시작을 알린 날',
    date: '2026-10-31',
    emoji: '🚀',
    colors: ['#06263a', '#4fd1c5'],
    photos: [1, 2, 3, 4, 5].map((n) => `/report/kickoff/${n}.jpg`),
    captions: ['수익화의 첫걸음, 킥오프 🚀', '풀고 싶은 문제를 숫자로 짚어 보고 📊', '팀마다 준비한 서비스를 처음 공개했어요', '데모데이를 향해, 이제 시작이에요 ✨'],
  },
  {
    slug: 'demoday',
    title: '신촌연합 데모데이',
    subtitle: '한 해 동안 만든 것을 보여준 날',
    date: '2026-11-21',
    emoji: '🏆',
    colors: ['#1c1446', '#f6c453'],
    photos: photos('demoday', 6),
    captions: ['한 해의 결실을 보여준 날 🏆', '무대 위의 우리, 멋있었어요', '박수 소리가 아직도 들려요 👏', '고생 많았어요, 모두들 🦁'],
  },
]

/** 엔딩 크레딧의 '함께한 순간들'에만 이어서 나오는 행사 (추억 카드는 없어요). EVENTS 다음에 차례대로. */
export const CREDIT_EXTRAS: { title: string; date: string }[] = [{ title: '종무식', date: '2026-12-17' }]
