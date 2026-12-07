import { useState, type FormEvent } from 'react'
import { ArrowLeft, Eye, EyeOff, Sprout } from 'lucide-react'
import { apiRequest, type CurrentUser } from './api'
import { useTranslation } from 'react-i18next'

type AuthResponse = {
  access_token: string
  language?: string
  preferred_theme?: 'light' | 'dark'
}

type AuthScreensProps = {
  onAuthenticated: (profile: CurrentUser) => void
  notice: string
}

type AuthPage = 'login' | 'register' | 'recovery'

const phonePattern = /^\+?[\d\s()-]{8,20}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AuthScreens({ onAuthenticated, notice }: AuthScreensProps) {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState<AuthPage>('login')
  const [phone, setPhone] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [registerPhone, setRegisterPhone] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showRegisterPassword, setShowRegisterPassword] = useState(false)
  const [recoveryContact, setRecoveryContact] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const navigate = (nextPage: AuthPage) => {
    setPage(nextPage)
    setError('')
    setSuccess('')
  }
  const changeLanguage = (language: string) => {
    if (language !== 'en' && language !== 'hi' && language !== 'mr') return
    void i18n.changeLanguage(language)
    localStorage.setItem('krishisetu-language', language)
  }

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (phone.includes('@')) {
      setError(t('Email sign-in is not available yet. Use your registered phone number.'))
      return
    }
    if (!phonePattern.test(phone.trim())) {
      setError(t('Enter a valid phone number.'))
      return
    }
    if (!loginPassword) {
      setError(t('Enter your password.'))
      return
    }

    setBusy(true)
    try {
      const response = await apiRequest<AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile: phone.trim(), password: loginPassword }),
      })
      sessionStorage.setItem('krishisetu-token', response.access_token)
      const language = response.language === 'hi' || response.language === 'mr' ? response.language : 'en'
      await i18n.changeLanguage(language)
      localStorage.setItem('krishisetu-language', language)
      const profile = await apiRequest<CurrentUser>('/profile')
      localStorage.setItem('krishisetu-theme', profile.preferred_theme)
      onAuthenticated(profile)
    } catch (requestError) {
      sessionStorage.removeItem('krishisetu-token')
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to sign in. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const submitRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (name.trim().length < 2) {
      setError(t('Enter your full name.'))
      return
    }
    if (!emailPattern.test(email.trim())) {
      setError(t('Enter a valid email address.'))
      return
    }
    if (!phonePattern.test(registerPhone.trim())) {
      setError(t('Enter a valid phone number.'))
      return
    }
    if (registerPassword.length < 8) {
      setError(t('Password must be at least 8 characters.'))
      return
    }
    if (registerPassword !== confirmPassword) {
      setError(t('Passwords do not match.'))
      return
    }

    setBusy(true)
    try {
      const response = await apiRequest<AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          mobile: registerPhone.trim(),
          password: registerPassword,
          language: i18n.language,
          preferred_theme: localStorage.getItem('krishisetu-theme') === 'dark' ? 'dark' : 'light',
        }),
      })
      sessionStorage.setItem('krishisetu-token', response.access_token)
      const language = response.language === 'hi' || response.language === 'mr' ? response.language : 'en'
      await i18n.changeLanguage(language)
      const profile = await apiRequest<CurrentUser>('/profile')
      localStorage.setItem('krishisetu-language', language)
      localStorage.setItem('krishisetu-theme', profile.preferred_theme)
      onAuthenticated(profile)
    } catch (requestError) {
      sessionStorage.removeItem('krishisetu-token')
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to register. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const submitRecovery = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    const contact = recoveryContact.trim()
    if (!emailPattern.test(contact) && !phonePattern.test(contact)) {
      setError(t('Enter a valid email address or phone number.'))
      return
    }
    setError(t('Password recovery is not available yet because this server has no reset or OTP endpoint. Contact your administrator for help.'))
  }

  return <main className="auth-page">
    <section className="auth-card" aria-labelledby="auth-title">
      <header className="auth-brand">
        <div className="auth-brand-mark"><Sprout size={24} /></div>
        <span>{t('appName')}</span>
        <label className="auth-language-label">
          <span>{t('Language')}</span>
          <select aria-label={t('Language')} value={i18n.language} onChange={event => changeLanguage(event.target.value)}>
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="mr">मराठी</option>
          </select>
        </label>
      </header>

      {page === 'login' && <>
        <div className="auth-heading">
          <h1 id="auth-title">{t('Welcome Back!')}</h1>
          <p>{t('Login to continue to your account.')}</p>
        </div>
        {notice && <p className="auth-message auth-error" role="status">{notice}</p>}
        {success && <p className="auth-message auth-success" role="status">{success}</p>}
        <form className="auth-form" onSubmit={submitLogin} noValidate>
          <label>
            {t('Email Address / Phone Number')}
            <input
              type="text"
              autoComplete="username"
              value={phone}
              onChange={event => setPhone(event.target.value)}
              placeholder={t('Enter your phone number')}
              required
            />
          </label>
          <label>
            {t('Password')}
            <span className="auth-password-wrap">
              <input
                type={showLoginPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={loginPassword}
                onChange={event => setLoginPassword(event.target.value)}
                placeholder={t('Enter your password')}
                required
              />
              <button className="auth-password-toggle" type="button" onClick={() => setShowLoginPassword(value => !value)} aria-label={t(showLoginPassword ? 'Hide password' : 'Show password')}>
                {showLoginPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          <div className="auth-forgot-row">
            <button type="button" className="auth-link" onClick={() => navigate('recovery')}>{t('Forgot Password?')}</button>
          </div>
          {error && <p className="auth-message auth-error" role="alert">{error}</p>}
          <button className="primary auth-submit" type="submit" disabled={busy}>{busy ? t('Logging in…') : t('LOGIN')}</button>
        </form>
        <p className="auth-note">{t('Sign-in currently uses your registered phone number. Email sign-in is not supported.')}</p>
        <p className="auth-switch">{t('New user?')} <button className="auth-link" type="button" onClick={() => navigate('register')}>{t('Register')}</button></p>
      </>}

      {page === 'register' && <>
        <div className="auth-heading">
          <h1 id="auth-title">{t('Create your account')}</h1>
          <p>{t('Join KrishiSetu AI to get started.')}</p>
        </div>
        <form className="auth-form auth-register-form" onSubmit={submitRegistration} noValidate>
          <label>
            {t('Full Name')}
            <input type="text" autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder={t('Enter your full name')} required />
          </label>
          <label>
            {t('Email Address')}
            <input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder={t('Enter your email address')} required />
          </label>
          <p className="auth-note auth-field-note">{t('The current account service does not save email addresses. Your phone number will be used to sign in.')}</p>
          <label>
            {t('Phone Number')}
            <input type="tel" autoComplete="tel" value={registerPhone} onChange={event => setRegisterPhone(event.target.value)} placeholder={t('Enter your phone number')} required />
          </label>
          <label>
            {t('Password')}
            <span className="auth-password-wrap">
              <input type={showRegisterPassword ? 'text' : 'password'} autoComplete="new-password" value={registerPassword} onChange={event => setRegisterPassword(event.target.value)} placeholder={t('At least 8 characters')} required />
              <button className="auth-password-toggle" type="button" onClick={() => setShowRegisterPassword(value => !value)} aria-label={t(showRegisterPassword ? 'Hide password' : 'Show password')}>
                {showRegisterPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          <label>
            {t('Confirm Password')}
            <input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder={t('Re-enter your password')} required />
          </label>
          {error && <p className="auth-message auth-error" role="alert">{error}</p>}
          <button className="primary auth-submit" type="submit" disabled={busy}>{busy ? t('Creating account…') : t('REGISTER')}</button>
        </form>
        <p className="auth-switch">{t('Already have an account?')} <button className="auth-link" type="button" onClick={() => navigate('login')}>{t('Login')}</button></p>
      </>}

      {page === 'recovery' && <>
        <button type="button" className="auth-back" onClick={() => navigate('login')}><ArrowLeft size={17} /> {t('Back to login')}</button>
        <div className="auth-heading">
          <h1 id="auth-title">{t('Forgot Password?')}</h1>
          <p>{t('Enter your registered email address or phone number.')}</p>
        </div>
        <form className="auth-form" onSubmit={submitRecovery} noValidate>
          <label>
            {t('Email Address / Phone Number')}
            <input type="text" autoComplete="username" value={recoveryContact} onChange={event => setRecoveryContact(event.target.value)} placeholder={t('Enter your email or phone number')} required />
          </label>
          {error && <p className="auth-message auth-error" role="alert">{error}</p>}
          <button className="primary auth-submit" type="submit">{t('CONTINUE')}</button>
        </form>
      </>}
    </section>
  </main>
}
