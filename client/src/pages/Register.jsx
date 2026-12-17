import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand.jsx'
import { EnvControls } from '../components/layout/topbar.jsx'
import { pick, useI18n } from '../state/i18n.jsx'
import { useRegister } from '../state/session.js'

export default function Register() {
  const { lang, t } = useI18n()
  const navigate = useNavigate()
  const {
    loaded,
    roles,
    kinds,
    kind,
    changeKind,
    regions,
    districts,
    organizations,
    tracks,
    studentClasses,
    role,
    setRole,
    grade,
    setGrade,
    liter,
    setLiter,
    trackId,
    changeTrack,
    trackName,
    setTrackName,
    classId,
    setClassId,
    groupName,
    setGroupName,
    regionId,
    changeRegion,
    districtId,
    changeDistrict,
    organizationId,
    changeOrganization,
    firstName,
    setFirstName,
    lastName,
    setLastName,
    password,
    setPassword,
    error,
    pending,
    created,
    submit,
    enterCabinet,
  } = useRegister(navigate)
  const [copied, setCopied] = useState(false)

  async function copyLogin() {
    if (!created?.login) return
    try {
      await navigator.clipboard.writeText(created.login)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard API может быть недоступен
    }
  }

  if (created) {
    return (
      <main className="auth">
        <div className="card">
          <div className="auth-top">
            <Brand to="/" />
            <EnvControls />
          </div>
          <h1>{t('Регистрация завершена')}</h1>
          <p className="muted">
            {t('Сохраните логин — он понадобится для входа в кабинет.')}
          </p>
          {created.classLabel && <p>{t('Ваш класс')}: <strong>{t(created.classLabel)}</strong></p>}
          <div className="register-login-box">
            <div>
              <span className="muted">{t('Ваш логин')}</span>
              <strong><code>{created.login}</code></strong>
            </div>
            <button className="ghost" type="button" onClick={copyLogin}>
              {t(copied ? 'Скопировано' : 'Скопировать')}
            </button>
          </div>
          <button className="primary" type="button" onClick={enterCabinet}>
            {t('Перейти в кабинет')}
          </button>
        </div>
      </main>
    )
  }

  const isStudent = kind === 'student'
  const customTrack = !tracks.length || trackId === '__custom__'
  const customGroup = customTrack || !studentClasses.length || classId === '__custom__'
  const canSubmit = Boolean(
    organizationId && (isStudent
      ? (customTrack ? trackName.trim() : trackId) && (customGroup ? groupName.trim() : classId)
      : grade && liter.trim()),
  )

  return (
    <main className="auth">
      <form className="card" onSubmit={submit}>
        <div className="auth-top">
          <Brand to="/" />
          <EnvControls />
        </div>
        <h1>{t('Регистрация')}</h1>
        <p className="muted">
          {t(isStudent
            ? 'Укажите фамилию и имя, учебное заведение, курс и группу. Логин создастся автоматически.'
            : 'Укажите фамилию и имя, школу, класс и литер. Логин создастся автоматически.')}
        </p>
        <div className="mode-tabs" role="group" aria-label={t('Тип обучения')}>
          {kinds.map((item) => (
            <button
              key={item.id}
              type="button"
              className={kind === item.id ? 'primary' : 'ghost'}
              onClick={() => changeKind(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        {roles.length > 1 && (
          <label>
            {t('Роль')}
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              {roles.map((item) => (
                <option key={item.id} value={item.id}>{t(item.label)}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t('Фамилия')}
          <input
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
          />
        </label>
        <label>
          {t('Имя')}
          <input
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
          />
        </label>
        <label>
          {t('Регион')}
          <select value={regionId} onChange={(event) => changeRegion(event.target.value)} disabled={!regions.length}>
            {!regions.length && <option value="">{t('Нет регионов')}</option>}
            {regions.map((item) => (
              <option key={item.id} value={item.id}>{pick(lang, item.name, item.nameKk)}</option>
            ))}
          </select>
        </label>
        {districts.length > 0 && (
          <label>
            {t('Район')}
            <select value={districtId} onChange={(event) => changeDistrict(event.target.value)}>
              <option value="">{t('Все районы')}</option>
              {districts.map((item) => (
                <option key={item.id} value={item.id}>{pick(lang, item.name, item.nameKk)}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t(isStudent ? 'Учебное заведение' : 'Школа')}
          <select value={organizationId} onChange={(event) => changeOrganization(event.target.value)} disabled={!organizations.length}>
            {!organizations.length && <option value="">{t('Нет организаций')}</option>}
            {organizations.map((item) => (
              <option key={item.id} value={item.id}>{pick(lang, item.name, item.nameKk)}</option>
            ))}
          </select>
        </label>
        {loaded && !organizations.length && (
          <p className="muted">
            {t(isStudent
              ? 'В выбранном регионе пока нет вузов и колледжей для регистрации.'
              : 'В выбранном регионе пока нет школ для регистрации.')}
          </p>
        )}
        {isStudent ? (
          <>
            {tracks.length > 0 && (
              <label>
                {t('Курс')}
                <select value={trackId} onChange={(event) => changeTrack(event.target.value)}>
                  {tracks.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                  <option value="__custom__">{t('+ Другой курс')}</option>
                </select>
              </label>
            )}
            {customTrack && (
              <label>
                {t('Название курса')}
                <input
                  value={trackName}
                  maxLength={40}
                  placeholder={t('Например, 1 курс')}
                  onChange={(event) => setTrackName(event.target.value)}
                />
              </label>
            )}
            {!customTrack && studentClasses.length > 0 && (
              <label>
                {t('Группа')}
                <select value={classId} onChange={(event) => setClassId(event.target.value)}>
                  {studentClasses.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                  <option value="__custom__">{t('+ Другая группа')}</option>
                </select>
              </label>
            )}
            {customGroup && (
              <label>
                {t('Название группы')}
                <input
                  value={groupName}
                  maxLength={20}
                  placeholder={t('Например, ИС-21')}
                  onChange={(event) => setGroupName(event.target.value)}
                />
              </label>
            )}
          </>
        ) : (
          <>
            <label>
              {t('Класс')}
              <select value={grade} onChange={(event) => setGrade(event.target.value)}>
                <option value="">{t('Выберите класс')}</option>
                {Array.from({ length: 11 }, (_, index) => index + 1).map((item) => (
                  <option key={item} value={item}>{t('{n} класс', { n: item })}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Литер')}
              <input
                value={liter}
                maxLength={3}
                placeholder={t('Например, а')}
                autoCapitalize="off"
                onChange={(event) => setLiter(event.target.value)}
              />
            </label>
          </>
        )}
        <label>
          {t('Пароль')}
          <input
            type="password"
            autoComplete="new-password"
            placeholder={t('От 6 символов')}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <p className="form-error">{t(error)}</p>}
        <button className="primary" type="submit" disabled={pending || !canSubmit}>
          {t(pending ? 'Регистрация…' : 'Зарегистрироваться')}
        </button>
        <Link className="text-link" to="/login">{t('Уже есть аккаунт? Войти')}</Link>
        <Link className="text-link" to="/">{t('На главную')}</Link>
      </form>
    </main>
  )
}
