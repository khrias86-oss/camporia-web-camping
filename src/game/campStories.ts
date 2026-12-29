import type { CampContext, CampEvent } from './campEvents'

/** For campers who have reached the last level: two stories, told a page at a time by things done at one camp. */
export interface StoryChapter {
  hint: string
  page: string
  done(e: CampEvent, c: CampContext): boolean
}
export interface CampStory {
  id: string
  biomeId: string
  emoji: string
  title: string
  /** What the camper may be called once it is finished. */
  honour: string
  chapters: [StoryChapter, StoryChapter, StoryChapter]
}

const night = (c: CampContext) => c.hour >= 19.5 || c.hour < 5
const dusk = (c: CampContext) => c.hour >= 16.5 && c.hour < 20

export const CAMP_STORIES: CampStory[] = [
  {
    id: 'lantern_path',
    biomeId: 'mountain',
    emoji: '🏮',
    title: '토리와 등불 길',
    honour: '등불 길잡이',
    chapters: [
      {
        hint: '밤의 숲 캠프에서 토리에게 손 흔들기',
        page: '토리가 꼬리로 숲 안쪽을 가리켰어요. 오래전 이곳엔 길 잃은 이를 위한 등불 길이 있었대요. “마지막 등불지기가 떠난 뒤로 아무도 불을 켜지 않았어.”',
        done: (e, c) => e.type === 'waved' && night(c),
      },
      {
        hint: '비 오는 숲 캠프에서 장작을 넣어 불씨 지키기',
        page: '비가 퍼붓는데도 불씨는 꺼지지 않았어요. 젖은 발로 돌아온 토리가 낡은 등피 하나를 내려놓았습니다. “이 불이면 다시 켤 수 있을 것 같아.”',
        done: (e, c) => e.type === 'fire_stoked' && c.weather === 'rain',
      },
      {
        hint: '맑은 밤, 숲 캠프에 누워 하늘 보기',
        page: '나란히 누워 있으니 나무 사이로 작은 불빛이 하나, 둘 켜졌어요. 반딧불이들이 옛길을 기억하고 있었던 거예요. 이제 이 숲에서 길을 잃는 이는 없을 거예요.',
        done: (e, c) => e.type === 'sky_gazed' && night(c) && c.weather === 'clear',
      },
    ],
  },
  {
    id: 'far_sea',
    biomeId: 'beach',
    emoji: '🐚',
    title: '코코가 들은 먼 바다',
    honour: '먼 바다의 친구',
    chapters: [
      {
        hint: '노을 지는 해변에서 물고기 낚기',
        page: '갓 낚은 물고기가 비늘을 반짝이며 코코에게 무언가를 속삭였어요. “먼 바다에 내 친구가 산대. 소라에 대고 말하면 들린다는데, 나는 아직 목소리가 작아.”',
        done: (e, c) => e.type === 'fish' && dusk(c),
      },
      {
        hint: '해변 텐트에서 짧은 책 끝까지 읽기',
        page: '책을 소리 내어 읽자 코코도 한 글자씩 따라 읽었어요. 마지막 장을 덮을 즈음에는 파도 소리에도 묻히지 않는 목소리가 되어 있었습니다.',
        done: (e) => e.type === 'book_read',
      },
      {
        hint: '해변의 밤을 사진으로 남기기',
        page: '사진 속 수평선에 아주 작은 등이 하나 떠 있었어요. 코코가 소라에 대고 인사하자, 멀리서 물결이 두 번 반짝였습니다. 대답이 온 거예요.',
        done: (e, c) => e.type === 'photo' && night(c),
      },
    ],
  },
]

export type StoryLog = Record<string, number>

/** Stories may be followed in either order. @returns the chapter this event has just opened, if any */
export function openedChapter(log: StoryLog, e: CampEvent, c: CampContext): { story: CampStory; at: number } | null {
  for (const story of CAMP_STORIES) {
    const at = log[story.id] ?? 0
    if (at < story.chapters.length && story.biomeId === c.biomeId && story.chapters[at].done(e, c)) return { story, at }
  }
  return null
}

/** The honour of the last finished story, for beside the camper's level. */
export const honourOf = (log: StoryLog): string | null =>
  CAMP_STORIES.filter((s) => (log[s.id] ?? 0) >= s.chapters.length).at(-1)?.honour ?? null
