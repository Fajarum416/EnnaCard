import { useSelection } from '../store/useSelection'
import { SlidingTabs } from './Segmented'

export function TypeStyleSwitches({
  mode,
  onModeChange,
}: {
  mode: 'char' | 'word'
  onModeChange?: (m: 'char' | 'word') => void
}) {
  const comp = useSelection((s) => s.comp)
  const setComp = useSelection((s) => s.setComp)
  const setMode = useSelection((s) => s.setMode)
  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-2 sm:gap-4 w-full sm:w-auto">
      <SlidingTabs
        ariaLabel="Tipe"
        value={mode}
        onChange={(m) => {
          setMode(m)
          onModeChange?.(m)
        }}
        className="flex w-full sm:w-auto sm:inline-flex shrink-0 bg-pill border border-line rounded-full p-0.5 sm:p-1"
        buttonClassName="flex-1 sm:flex-initial text-xs sm:text-[15px] font-medium px-2 py-1.5 sm:px-[22px] sm:py-2 rounded-full text-center whitespace-nowrap"
        options={[
          { value: 'char', label: 'Huruf' },
          { value: 'word', label: 'Kata' },
        ]}
      />
      <SlidingTabs
        ariaLabel="Jenis"
        value={comp ? 'comp' : 'single'}
        onChange={(v) => setComp(v === 'comp')}
        className="flex w-full sm:w-auto sm:inline-flex shrink-0 bg-pill border border-line rounded-full p-0.5 sm:p-1"
        buttonClassName="flex-1 sm:flex-initial text-xs sm:text-[15px] font-medium px-2 py-1.5 sm:px-[22px] sm:py-2 rounded-full text-center whitespace-nowrap"
        options={[
          { value: 'single', label: 'Tunggal' },
          { value: 'comp', label: 'Gabungan' },
        ]}
      />
    </div>
  )
}

export const scriptTitle = (sc: 'hiragana' | 'katakana') =>
  sc === 'hiragana' ? (
    <>
      Flashcard Hiragana <span className="jp text-muted font-normal ml-2.5 text-[22px]">ひらがな</span>
    </>
  ) : (
    <>
      Flashcard Katakana <span className="jp text-muted font-normal ml-2.5 text-[22px]">カタカナ</span>
    </>
  )
