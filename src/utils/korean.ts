/**
 * Lightweight Korean particle (조사) helper based on Hangul final consonant (받침).
 * Turns awkward "토리이(가)" / "별떡을(를)" into natural "토리가" / "별떡을".
 */
export function hasKoreanBatchim(word: string): boolean {
  const trimmed = word.trim()
  if (!trimmed) return false
  const lastChar = trimmed.charCodeAt(trimmed.length - 1)
  if (lastChar < 0xac00 || lastChar > 0xd7a3) return false
  return (lastChar - 0xac00) % 28 !== 0
}

export function josa(word: string, withBatchim: string, withoutBatchim: string): string {
  return `${word}${hasKoreanBatchim(word) ? withBatchim : withoutBatchim}`
}
