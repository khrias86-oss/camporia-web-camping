import { useRef, useState } from 'react'
import { pickBook, type TinyBook } from '../../config/books'
import { TINY_BOOKS } from '../../config/books'
import { useEngine } from '../../engine/EngineContext'
import { useGameStore } from '../../store/gameStore'
import { useProgressStore } from '../../store/progressStore'

function draw(avoid: string | null): TinyBook {
  const { biomeId, weather, hour } = useGameStore.getState()
  return pickBook(useProgressStore.getState().booksRead, { biomeId, weather, night: hour >= 19.5 || hour < 5 }, avoid)
}

/** A little cloth-bound book on your lap. Page 0 is the cover. */
export function BookReader() {
  const engine = useEngine()
  const [book, setBook] = useState<TinyBook>(() => draw(null))
  const [page, setPage] = useState(0)
  const [turn, setTurn] = useState<'next' | 'prev' | 'new'>('new')
  const read = useProgressStore((s) => s.booksRead)
  const finishBook = useProgressStore((s) => s.finishBook)
  const swipe = useRef<number | null>(null)
  const finished = useRef<string | null>(null)
  const last = book.pages.length

  const go = (to: number) => {
    if (to < 0 || to > last || to === page) return
    setTurn(to > page ? 'next' : 'prev')
    setPage(to)
    engine.current?.audio.playPage()
    if (to === last && finished.current !== book.id) {
      finished.current = book.id
      if (finishBook(book.id)) useGameStore.getState().showToast(`📖 《${book.title}》을 다 읽었어요`)
    }
  }
  const another = () => {
    setBook(draw(book.id))
    setTurn('new')
    setPage(0)
    engine.current?.audio.playPage()
  }

  return (
    <div className="book" style={{ ['--cloth' as string]: book.cover }}>
      <div
        className="book-page-wrap"
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          const from = swipe.current
          swipe.current = null
          if (from === null) return
          const dx = e.clientX - from
          const box = e.currentTarget.getBoundingClientRect()
          if (Math.abs(dx) > 36) go(page + (dx < 0 ? 1 : -1))
          else go(page + (e.clientX < box.left + box.width * 0.3 ? -1 : 1))
        }}
      >
        {page === 0 ? (
          <article key={`${book.id}-0`} className={`book-cover ${turn}`}>
            <span className="book-shelf">캠포리아 문고 · {book.shelf}</span>
            <span className="book-mark">{book.mark}</span>
            <h3>{book.title}</h3>
            <small>눌러서 펼치기</small>
          </article>
        ) : (
          <article key={`${book.id}-${page}`} className={`book-page ${turn} ${book.shelf === '시' ? 'verse' : ''}`}>
            <p>{book.pages[page - 1]}</p>
            <footer>
              {page} / {last}
            </footer>
          </article>
        )}
      </div>
      <div className="book-foot">
        <button type="button" onClick={() => go(page - 1)} disabled={page === 0} aria-label="앞 장">
          ‹
        </button>
        <button id="btn-another-book" type="button" onClick={another}>
          다른 책 · 읽은 책 {read.length}/{TINY_BOOKS.length}
        </button>
        <button type="button" onClick={() => go(page + 1)} disabled={page === last} aria-label="다음 장">
          ›
        </button>
      </div>
    </div>
  )
}
