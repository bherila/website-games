import type { ReactElement } from 'react'

import { t } from '@/i18n/translate'
import { cn } from '@/lib/utils'

import { CARDS_PER_BREAK, GAP_MINUTES, updateLearningSettings, useLearningSettings } from './learningSettings'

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
      <div className="flex gap-1 rounded-xl bg-[#e9e3d5] p-1">
        {options.map((option) => (
          <label
            className={cn(
              'flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-[15px] font-semibold leading-tight text-[#4d5761] has-focus-visible:ring-4 has-focus-visible:ring-[#d9a441]/60',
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
  const settings = useLearningSettings()

  return (
    <div className="flex flex-col gap-4 text-left">
      <ChoiceRow
        label={t('What to learn')}
        options={[{ value: null, label: t('Nothing') }, { value: 'mandarin' as const, label: t('Mandarin') }]}
        value={settings.subject}
        onChange={(subject) => updateLearningSettings({ subject })}
      />
      {settings.subject !== null && (
        <>
          <ChoiceRow
            label={t('Cards each time')}
            options={CARDS_PER_BREAK.map((value) => ({ value, label: String(value) }))}
            value={settings.cardsPerBreak}
            onChange={(cardsPerBreak) => updateLearningSettings({ cardsPerBreak })}
          />
          <ChoiceRow
            label={t('How often')}
            options={GAP_MINUTES.map((value) => ({ value, label: value === 0 ? t('Every level') : t(':minutes minutes', { minutes: value }) }))}
            value={settings.gapMinutes}
            onChange={(gapMinutes) => updateLearningSettings({ gapMinutes })}
          />
          <ChoiceRow
            label={t('Show pinyin')}
            options={[{ value: 'after-answer' as const, label: t('After I answer') }, { value: 'always' as const, label: t('Always') }]}
            value={settings.pinyin}
            onChange={(pinyin) => updateLearningSettings({ pinyin })}
          />
        </>
      )}
    </div>
  )
}
