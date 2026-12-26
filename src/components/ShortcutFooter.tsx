export function ShortcutFooter() {
  return (
    <footer className="hidden w-full py-3.5 opacity-75 transition-opacity hover:opacity-100 sm:block">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-4 font-mono text-[11px] text-muted">
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            Space
          </kbd>{' '}
          Lật
        </span>
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            ←
          </kbd>{' '}
          Chưa thuộc
        </span>
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            →
          </kbd>{' '}
          Đã thuộc
        </span>
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            1–4
          </kbd>{' '}
          FSRS
        </span>
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            R
          </kbd>{' '}
          Nghe
        </span>
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            E
          </kbd>{' '}
          Ghi chú
        </span>
        <span>
          <kbd className="rounded-md border border-line/80 bg-surface/80 px-1.5 py-0.5 text-ink">
            Esc
          </kbd>{' '}
          Đóng
        </span>
      </div>
    </footer>
  );
}
