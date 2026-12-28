/**
 * Vitest mock for react-native — maps RN primitives to HTML equivalents.
 * Used in screen component tests running in jsdom.
 */
import React from 'react'

const passThrough =
  (Tag: string) =>
  ({
    children,
    testID,
    style: _style,
    ...rest
  }: React.HTMLAttributes<HTMLElement> & { testID?: string; style?: unknown }) =>
    React.createElement(Tag, { 'data-testid': testID, ...rest }, children)

export const View = passThrough('div')
export const Text = passThrough('span')
export const ScrollView = ({
  children,
  testID,
  style: _style,
  contentContainerStyle: _ccs,
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  testID?: string
  style?: unknown
  contentContainerStyle?: unknown
}) => React.createElement('div', { 'data-testid': testID, ...rest }, children)
export const SafeAreaView = passThrough('div')
// Modal is always in the tree with a `visible` prop (not conditional JSX), so
// mirror RN semantics: render children only when visible.
export const Modal = ({
  visible = true,
  children,
  testID,
  style: _style,
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  visible?: boolean
  testID?: string
  style?: unknown
}) => (visible ? React.createElement('div', { 'data-testid': testID, ...rest }, children) : null)
export const FlatList = ({
  data,
  renderItem,
  keyExtractor,
  ListEmptyComponent,
  ListHeaderComponent,
}: {
  data: unknown[]
  renderItem: (arg: { item: unknown; index: number }) => React.ReactNode
  keyExtractor?: (item: unknown, index: number) => string
  ListEmptyComponent?: React.ReactNode
  ListHeaderComponent?: React.ReactNode
}) => (
  <div>
    {ListHeaderComponent}
    {data.length === 0 && ListEmptyComponent}
    {data.map((item, index) => (
      <div key={keyExtractor ? keyExtractor(item, index) : index}>
        {renderItem({ item, index })}
      </div>
    ))}
  </div>
)

export const SectionList = ({
  sections,
  renderItem,
  renderSectionHeader,
  keyExtractor,
  ListEmptyComponent,
}: {
  sections: { data: unknown[] }[]
  renderItem: (arg: { item: unknown; index: number; section: unknown }) => React.ReactNode
  renderSectionHeader?: (arg: { section: unknown }) => React.ReactNode
  keyExtractor?: (item: unknown, index: number) => string
  ListEmptyComponent?: React.ReactNode
}) => {
  const isEmpty = sections.every((s) => s.data.length === 0)
  return (
    <div>
      {isEmpty && ListEmptyComponent}
      {sections.map((section, si) => (
        <div key={si}>
          {renderSectionHeader?.({ section })}
          {section.data.map((item, index) => (
            <div key={keyExtractor ? keyExtractor(item, index) : index}>
              {renderItem({ item, index, section })}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export const TextInput = ({
  value,
  onChangeText,
  placeholder,
  testID,
  style: _style,
  keyboardType: _kt,
  multiline: _ml,
  clearButtonMode: _cb,
  ...rest
}: {
  value?: string
  onChangeText?: (v: string) => void
  placeholder?: string
  testID?: string
  style?: unknown
  keyboardType?: string
  multiline?: boolean
  clearButtonMode?: string
}) => (
  <input
    data-testid={testID}
    value={value ?? ''}
    placeholder={placeholder}
    onChange={(e) => onChangeText?.(e.target.value)}
    {...(rest as React.InputHTMLAttributes<HTMLInputElement>)}
  />
)

export const TouchableOpacity = ({
  children,
  onPress,
  disabled,
  testID,
  style: _style,
  activeOpacity: _ao,
  accessibilityState: _as,
  ...rest
}: {
  children?: React.ReactNode
  onPress?: () => void
  disabled?: boolean
  testID?: string
  style?: unknown
  activeOpacity?: number
  accessibilityState?: unknown
}) => (
  <button
    data-testid={testID}
    onClick={disabled ? undefined : onPress}
    disabled={disabled}
    type="button"
    {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}
  >
    {children}
  </button>
)

export const ActivityIndicator = ({
  testID,
}: {
  testID?: string
  size?: string | number
  style?: unknown
}) => <div data-testid={testID ?? 'activity-indicator'} role="progressbar" />

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
  flatten: (style: unknown) => style,
}

import { vi, type Mock } from 'vitest'
export const Alert: { alert: Mock } = { alert: vi.fn() }
export const Vibration: { vibrate: Mock } = { vibrate: vi.fn() }
export const Platform = {
  OS: 'ios',
  select: (obj: Record<string, unknown>) => obj.ios ?? obj.default,
}
export const useColorScheme = () => 'light' as const

// Native-only chrome: nothing to render in jsdom
export const StatusBar = () => null

export const Image = ({
  source,
  testID,
  style: _style,
  resizeMode: _resizeMode,
  onError,
  accessibilityLabel,
}: {
  source?: { uri?: string }
  testID?: string
  style?: unknown
  resizeMode?: string
  onError?: () => void
  accessibilityLabel?: string
}) =>
  React.createElement('img', {
    'data-testid': testID,
    src: source?.uri,
    alt: accessibilityLabel,
    onError,
  })
