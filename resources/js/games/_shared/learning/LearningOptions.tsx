import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { CARDS_PER_BREAK, GAP_MINUTES, updateLearning, useLearningState } from './state'

interface ChoiceRowProps<Value> {
  label: string
  options: readonly { value: Value, label: string }[]
  value: Value
  onChange: (value: Value) => void
}

function ChoiceRow<Value extends string | number | null>({ label, options, value, onChange }: ChoiceRowProps<Value>): ReactElement {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-1.5 text-sm font-semibold text-[#2f3a44]">{label}</legend>
      <div className="flex flex-wrap gap-1 rounded-xl bg-[#e9e3d5] p-1">
        {options.map((option) => (
          <label
            className={cn(
              'flex min-h-11 min-w-20 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-[15px] font-semibold leading-tight text-[#4d5761] has-focus-visible:ring-4 has-focus-visible:ring-[#d9a441]/60',
              option.value === value && 'bg-white text-[#2f3a44] shadow-sm',
            )}
            key={String(option.value)}
          >
            <input checked={option.value === value} className="sr-only" name={label} type="radio" onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** The same choices wherever they are shown: the home page, or the gear on a card. */
export function LearningOptions(): ReactElement {
  const settings = useLearningState()

  return (
    <div className="flex flex-col gap-4 text-left">
      <ChoiceRow
        label={t('What to learn')}
        options={[
          { value: null, label: t('Nothing') },
          { value: 'mandarin' as const, label: t('Mandarin') },
          { value: 'geography' as const, label: t('World capitals') },
          { value: 'vocabulary' as const, label: t('English vocabulary') },
          { value: 'math' as const, label: t('Mental math') },
        ]}
        value={settings.subject}
        onChange={(subject) => updateLearning({ subject })}
      />
      {settings.subject !== null && (
        <>
          <ChoiceRow
            label={t('Cards each time')}
            options={CARDS_PER_BREAK.map((value) => ({ value, label: String(value) }))}
            value={settings.cardsPerBreak}
            onChange={(cardsPerBreak) => updateLearning({ cardsPerBreak })}
          />
          <ChoiceRow
            label={t('How often')}
            options={GAP_MINUTES.map((value) => ({ value, label: value === 0 ? t('Every level') : t(':minutes minutes', { minutes: value }) }))}
            value={settings.gapMinutes}
            onChange={(gapMinutes) => updateLearning({ gapMinutes })}
          />
          {settings.subject === 'mandarin' && <ChoiceRow
            label={t('Show pinyin')}
            options={[{ value: 'after-answer' as const, label: t('After I answer') }, { value: 'always' as const, label: t('Always') }]}
            value={settings.pinyin}
            onChange={(pinyin) => updateLearning({ pinyin })}
          />}
        </>
      )}
    </div>
  )
}
