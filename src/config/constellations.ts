export interface ConstellationSpec {
  id: string
  name: string
  latin: string
  story: string
  lookYaw: number
  lookPitch: number
  /** Pairs of 3D points on sky sphere (radius ~175) forming the constellation line segments */
  segments: Array<[[number, number, number], [number, number, number]]>
}

export const CONSTELLATIONS: ConstellationSpec[] = [
  {
    id: 'big-dipper',
    name: '북두칠성',
    latin: 'Ursa Major',
    story: '깊은 숲속 여행자의 밤길을 묵묵히 비춰주는 일곱 개의 은빛 국자 별입니다.',
    lookYaw: 3.14,
    lookPitch: 0.78,
    segments: [
      [[-58, 126, -98], [-40, 134, -92]],
      [[-40, 134, -92], [-20, 130, -94]],
      [[-20, 130, -94], [-4, 122, -88]],
      [[-4, 122, -88], [16, 120, -82]],
      [[16, 120, -82], [20, 102, -92]],
      [[20, 102, -92], [0, 104, -96]],
      [[0, 104, -96], [-4, 122, -88]],
    ],
  },
  {
    id: 'orion',
    name: '오리온자리',
    latin: 'Orion',
    story: '겨울과 극지 밤하늘의 수호자. 나란히 빛나는 세 개의 허리띠 별이 시선을 사로잡습니다.',
    lookYaw: 2.25,
    lookPitch: 0.65,
    segments: [
      [[64, 128, -74], [84, 122, -62]],
      [[64, 128, -74], [70, 104, -76]],
      [[84, 122, -62], [86, 98, -68]],
      [[70, 104, -76], [78, 101, -72]],
      [[78, 101, -72], [86, 98, -68]],
      [[70, 104, -76], [66, 76, -86]],
      [[86, 98, -68], [94, 72, -74]],
    ],
  },
  {
    id: 'cassiopeia',
    name: '카시오페이아자리',
    latin: 'Cassiopeia',
    story: '은하수 한가운데서 우아한 W자 왕관 모양으로 반짝이는 밤의 여왕입니다.',
    lookYaw: -2.35,
    lookPitch: 0.82,
    segments: [
      [[-92, 118, -62], [-80, 134, -56]],
      [[-80, 134, -56], [-66, 122, -66]],
      [[-66, 122, -66], [-52, 138, -58]],
      [[-52, 138, -58], [-40, 124, -68]],
    ],
  },
  {
    id: 'cygnus',
    name: '백조자리',
    latin: 'Cygnus',
    story: '고요한 밤바다 위로 커다란 십자 날개를 펼치고 은하수를 건너는 백조입니다.',
    lookYaw: 0.85,
    lookPitch: 0.72,
    segments: [
      [[72, 132, 66], [62, 114, 74]],
      [[62, 114, 74], [52, 92, 82]],
      [[42, 120, 84], [62, 114, 74]],
      [[62, 114, 74], [84, 108, 60]],
    ],
  },
  {
    id: 'camporia-tent',
    name: '캠포리아 천막자리',
    latin: 'Tentorium',
    story: '오직 CAMPORIA의 밤하늘에만 떠오르는 아늑한 삼각 텐트와 모닥불 모양의 비밀 별자리입니다.',
    lookYaw: -0.95,
    lookPitch: 0.74,
    segments: [
      [[-74, 104, 76], [-58, 136, 72]],
      [[-58, 136, 72], [-42, 104, 76]],
      [[-74, 104, 76], [-42, 104, 76]],
      [[-58, 136, 72], [-58, 114, 74]],
    ],
  },
]
