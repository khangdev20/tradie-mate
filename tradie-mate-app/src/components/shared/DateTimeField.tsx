import React, { useState } from 'react'
import { Keyboard, Platform, View } from 'react-native'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { ListRow, useTheme } from '@tradiemate/ui-native'
import { formatWhen } from '../../utils/when'

interface DateTimeFieldProps {
  label: string
  value: Date
  onChange: (value: Date) => void
}

/** A "When" row that opens the system date and time picker. */
export function DateTimeField({ label, value, onChange }: DateTimeFieldProps) {
  const { colors, scheme } = useTheme()
  const [open, setOpen] = useState(false)

  const pick = () => {
    Keyboard.dismiss()
    if (Platform.OS !== 'android') {
      setOpen((current) => !current)
      return
    }
    // Android has no combined picker: ask for the day, then the time.
    DateTimePickerAndroid.open({
      value,
      mode: 'date',
      onValueChange: (_, day) =>
        DateTimePickerAndroid.open({ value: day, mode: 'time', onValueChange: (__, time) => onChange(time) }),
    })
  }

  return (
    <View>
      <ListRow
        title={label}
        value={formatWhen(value)}
        chevron
        accessibilityHint="Opens date and time picker"
        onPress={pick}
      />
      {open ? (
        <DateTimePicker
          value={value}
          mode="datetime"
          display="inline"
          minuteInterval={5}
          themeVariant={scheme}
          accentColor={colors.accent}
          onValueChange={(_, next) => onChange(next)}
        />
      ) : null}
    </View>
  )
}
