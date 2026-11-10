import type { ReactNode } from 'react'
import type { BitratePreference, Settings, Theme } from '@shared/ipc'
import { Icon } from '@renderer/components/Icon'
import { Page } from '@renderer/components/Page'
import { isMac } from '@renderer/lib/yb'
import { useApp } from '@renderer/state/app'

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <div>
        <div className="field__label">{label}</div>
        {hint && <div className="field__hint">{hint}</div>}
      </div>
      <div className="field__control">{children}</div>
    </div>
  )
}

function Select<T extends string | number>({
  value,
  options,
  onChange,
  label
}: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (v: T) => void
  label: string
}) {
  return (
    <select
      className="select"
      aria-label={label}
      value={String(value)}
      onChange={(e) => {
        const opt = options.find((o) => String(o.value) === e.target.value)
        if (opt) onChange(opt.value)
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function Toggle({
  checked,
  onChange,
  label
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
      />
      <span className="toggle__track" />
    </label>
  )
}

const seconds = (values: number[]) => values.map((v) => ({ value: v, label: `${v} с` }))

export function SettingsPage() {
  const { auth, settings, info, login, logout, updateSettings, loginPending } = useApp()
  const set =
    <K extends keyof Settings>(key: K) =>
    (value: Settings[K]) =>
      void updateSettings({ [key]: value } as Partial<Settings>)

  return (
    <Page title="Настройки">
      <section className="panel">
        <h2>Аккаунт</h2>
        {auth?.status === 'authorized' ? (
          <div className="account-card">
            {auth.profile?.avatar ? (
              <img className="avatar avatar--lg" src={auth.profile.avatar} alt="" />
            ) : (
              <span className="avatar avatar--lg avatar--empty">
                <Icon name="user" />
              </span>
            )}
            <div>
              <div className="field__label">{auth.profile?.name ?? 'Аккаунт Яндекса'}</div>
              {auth.profile?.login && <div className="muted">{auth.profile.login}</div>}
            </div>
            <button className="btn" onClick={() => void logout()}>
              Выйти
            </button>
          </div>
        ) : (
          <div className="account-card">
            <div className="muted">
              Вход нужен для библиотеки, полных аудиокниг и синхронизации прогресса.
            </div>
            <button
              className="btn btn--primary"
              disabled={loginPending}
              onClick={() => void login().catch(() => {})}
            >
              Войти через Яндекс ID
            </button>
          </div>
        )}
        {auth && !auth.secureStorage && (
          <div className="note note--warn">
            Системное хранилище ключей недоступно (backend: {auth.storageBackend}). Токен хранится без
            шифрования ОС. Установите и разблокируйте GNOME Keyring или KWallet.
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Внешний вид</h2>
        <Field label="Тема">
          <Select<Theme>
            label="Тема"
            value={settings.theme}
            onChange={set('theme')}
            options={[
              { value: 'system', label: 'Как в системе' },
              { value: 'light', label: 'Светлая' },
              { value: 'dark', label: 'Тёмная' }
            ]}
          />
        </Field>
        <Field label="Стартовый экран">
          <Select<Settings['startPage']>
            label="Стартовый экран"
            value={settings.startPage}
            onChange={set('startPage')}
            options={[
              { value: 'library', label: 'Библиотека' },
              { value: 'site', label: 'Витрина' }
            ]}
          />
        </Field>
      </section>

      <section className="panel">
        <h2>Аудиоплеер</h2>
        <Field label="Качество звука" hint="Высокое ≈ 210 кбит/с, экономное ≈ 90 кбит/с">
          <Select<BitratePreference>
            label="Качество звука"
            value={settings.bitrate}
            onChange={set('bitrate')}
            options={[
              { value: 'high', label: 'Высокое' },
              { value: 'low', label: 'Экономное' },
              { value: 'auto', label: 'Автоматически' }
            ]}
          />
        </Field>
        <Field label="Перемотка назад">
          <Select<number>
            label="Перемотка назад"
            value={settings.skipBackSec}
            onChange={set('skipBackSec')}
            options={seconds([5, 10, 15, 30, 60])}
          />
        </Field>
        <Field label="Перемотка вперёд">
          <Select<number>
            label="Перемотка вперёд"
            value={settings.skipForwardSec}
            onChange={set('skipForwardSec')}
            options={seconds([10, 15, 30, 60, 120])}
          />
        </Field>
        <Field
          label="Синхронизировать прогресс прослушивания"
          hint="Позиция отправляется в Яндекс Книги и видна в мобильном приложении"
        >
          <Toggle
            label="Синхронизация прогресса"
            checked={settings.syncProgress}
            onChange={set('syncProgress')}
          />
        </Field>
      </section>

      {!isMac && (
        <section className="panel">
          <h2>Поведение</h2>
          <Field
            label="Сворачивать в трей при закрытии"
            hint="Воспроизведение продолжится. На GNOME нужно расширение AppIndicator."
          >
            <Toggle label="Сворачивать в трей" checked={settings.closeToTray} onChange={set('closeToTray')} />
          </Field>
        </section>
      )}

      <section className="panel">
        <h2>О программе</h2>
        <p>
          <b>YaBooks</b> {info?.version} — неофициальный клиент Яндекс Книг. Не связан с ООО «Яндекс».
        </p>
        <ul className="list">
          <li>
            Книги открываются в официальной веб-читалке: текст защищён, приложение его не расшифровывает и не
            сохраняет.
          </li>
          <li>Аудиокниги воспроизводятся потоково, офлайн-режима нет.</li>
          <li>
            Используется внутреннее API сервиса — оно может измениться, тогда часть разделов временно
            откроется только на сайте.
          </li>
        </ul>
        <div className="muted small">
          Electron {info?.electron} · {info?.platform} · данные: {info?.userData}
        </div>
      </section>
    </Page>
  )
}
