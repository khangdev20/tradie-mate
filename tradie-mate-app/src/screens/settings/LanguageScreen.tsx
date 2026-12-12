import React from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import {
  ListRow,
  NavHeader,
  Screen,
  SelectableRow,
  makeStyles,
} from '@tradiemate/ui-native'
import { useLanguageStore } from '../../store/language.store'
import { SupportedLocale } from '../../i18n/locale'

const LANGUAGE_OPTIONS: Array<{
  value: SupportedLocale
  translationKey: string
}> = [
  { value: 'en-AU', translationKey: 'language.english' },
  { value: 'zh-Hans', translationKey: 'language.chineseSimplified' },
]

export function LanguageScreen({ navigation }: any) {
  const { t } = useTranslation('common')
  const styles = useStyles()
  const language = useLanguageStore((state) => state.language)
  const setLanguage = useLanguageStore((state) => state.setLanguage)
  const resetLanguage = useLanguageStore((state) => state.resetLanguage)

  return (
    <Screen
      header={
        <NavHeader
          title={t('language.title')}
          onLeadingPress={() => navigation.goBack()}
        />
      }
    >
      <View style={styles.list}>
        {LANGUAGE_OPTIONS.map((option) => (
          <SelectableRow
            key={option.value}
            title={t(option.translationKey)}
            selected={language === option.value}
            avatar={false}
            onToggle={() => setLanguage(option.value)}
          />
        ))}
        <ListRow
          title={t('language.systemDefault')}
          onPress={resetLanguage}
          divider={false}
        />
      </View>
    </Screen>
  )
}

const useStyles = makeStyles((t) => ({
  list: {
    marginTop: t.space.sm,
  },
}))
