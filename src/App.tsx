import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import './i18n'
import i18n from './i18n'
import AuthScreens from './AuthScreens'
import { ApiError, apiRequest, type CurrentUser } from './api'
import {
  LayoutDashboard, ShoppingBasket, Users, Wheat, Calculator, TrendingUp,
  BadgeIndianRupee, Bot, History, Settings, Bell, Search, ChevronDown,
  ArrowRight, MapPin, Mic, Send, Plus, SlidersHorizontal, LogOut,
  Package, CheckCircle2, CloudSun, Sprout, User, Moon, Sun,
  ClipboardCheck, BookOpen, Camera, ShoppingBag
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const getLocale = () => i18n.language === 'hi' ? 'hi-IN' : i18n.language === 'mr' ? 'mr-IN' : 'en-IN'
const formatINR = (n: number) => new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
const formatDate = (date: string) => new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date.slice(0, 10)}T12:00:00`))

const mandiData = [
  { name: 'Lasalgaon', modal: 2200, arrivals: 840, distance: '18 km', trend: '+4.2%' },
  { name: 'Nashik APMC', modal: 2100, arrivals: 620, distance: '31 km', trend: '+2.1%' },
  { name: 'Pimpalgaon', modal: 1950, arrivals: 510, distance: '42 km', trend: '-1.4%' },
  { name: 'Manmad', modal: 1880, arrivals: 380, distance: '64 km', trend: '+0.8%' },
]

type PlanSummary = { id: string; crop: string; district: string; land_area: number; progress_percent: number; current_stage: string; sowing_date: string }
type FarmingStageRecord = { id: string; name: string; description: string; status: 'pending' | 'in_progress' | 'completed'; tasks: string[] }
type DiaryRecord = { id: string; entry_date: string; activity_type: string; title: string; notes?: string; expense: number }
type AnalysisRecord = { possible_problem: string; confidence_level: string; crop_identified: string; recommended_actions: string; follow_up: string }
type ProductRecord = { id: string; name: string; brand: string; category: string; purpose: string; specifications: string; suitable_crops: string; package_size: string; estimated_price: number; is_estimated: boolean; availability: string; source: string }

function App() {
  const { t, i18n } = useTranslation()
  const [launchPhase, setLaunchPhase] = useState<'splash' | 'exit' | 'ready'>('splash')
  const [authStatus, setAuthStatus] = useState<'checking' | 'unauthenticated' | 'authenticated'>(() =>
    sessionStorage.getItem('krishisetu-token') ? 'checking' : 'unauthenticated'
  )
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    localStorage.getItem('krishisetu-theme') === 'dark' ? 'dark' : 'light'
  )
  const [authMessage, setAuthMessage] = useState('')
  const [languageSaveError, setLanguageSaveError] = useState(false)
  const [themeSaveError, setThemeSaveError] = useState(false)
  const [active, setActive] = useState('dashboard')
  const [languageOpen, setLanguageOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [topSearch, setTopSearch] = useState('')
  const [crop, setCrop] = useState('Tomato')
  const [quantity, setQuantity] = useState(10)
  const [sellingPrice, setSellingPrice] = useState(2100)
  const [transport, setTransport] = useState(700)
  const [loading, setLoading] = useState(180)
  const [handling, setHandling] = useState(120)

  useEffect(() => {
    const timeout = window.setTimeout(() => setLaunchPhase('exit'), 1400)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    if (launchPhase !== 'exit') return
    const timeout = window.setTimeout(() => setLaunchPhase('ready'), 520)
    return () => window.clearTimeout(timeout)
  }, [launchPhase])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('krishisetu-theme', theme)
  }, [theme])

  useEffect(() => {
    if (launchPhase !== 'ready') return
    if (!sessionStorage.getItem('krishisetu-token')) return

    let active = true
    apiRequest<CurrentUser>('/profile')
      .then(profile => {
        if (!active) return
        setCurrentUser(profile)
        const language = profile.language
        if (language !== i18n.language) {
          i18n.changeLanguage(language)
          localStorage.setItem('krishisetu-language', language)
        }
        setTheme(profile.preferred_theme)
        setAuthStatus('authenticated')
      })
      .catch((requestError: unknown) => {
        const sessionRejected = requestError instanceof ApiError && [401, 403].includes(requestError.status)
        if (active) {
          sessionStorage.removeItem('krishisetu-token')
          setCurrentUser(null)
          setAuthMessage(i18n.t(sessionRejected
            ? 'Your session has expired. Please sign in again.'
            : 'Unable to verify your session. Check your connection, then sign in.'))
          setAuthStatus('unauthenticated')
        }
      })

    return () => { active = false }
  }, [launchPhase, i18n])

  const changeLanguage = (lng: string) => {
    if (lng !== 'en' && lng !== 'hi' && lng !== 'mr') return
    void i18n.changeLanguage(lng)
    localStorage.setItem('krishisetu-language', lng)
    setLanguageOpen(false)
    setLanguageSaveError(false)
    if (authStatus === 'authenticated') {
      apiRequest('/profile/language', { method: 'PATCH', body: JSON.stringify({ language: lng }) })
        .catch(() => setLanguageSaveError(true))
    }
  }
  const changeTheme = (nextTheme: 'light' | 'dark') => {
    setTheme(nextTheme)
    setThemeSaveError(false)
    if (authStatus === 'authenticated') {
      apiRequest<CurrentUser>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferred_theme: nextTheme }),
      }).then(setCurrentUser).catch(() => setThemeSaveError(true))
    }
  }
  const go = (key: string) => { setActive(key); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const logout = () => {
    sessionStorage.removeItem('krishisetu-token')
    setCurrentUser(null)
    setActive('dashboard')
    setTopSearch('')
    setCrop('Tomato')
    setQuantity(10)
    setSellingPrice(2100)
    setTransport(700)
    setLoading(180)
    setHandling(120)
    setLanguageOpen(false)
    setAccountOpen(false)
    setLanguageSaveError(false)
    setThemeSaveError(false)
    setAuthMessage('')
    setAuthStatus('unauthenticated')
  }

  const calcOptions = useMemo(() => [
    { name: t('mA'), price: 2000, expenses: 2000 },
    { name: t('mB'), price: 2200, expenses: 2500 },
    { name: t('buyerC'), price: 2100, expenses: 1000 },
  ].map(o => { const gross = quantity * o.price; const net = gross - o.expenses; return { ...o, gross, net } }).sort((a, b) => b.net - a.net), [t, quantity])

  const renderContent = () => {
    if (active === 'calculator') return <CalculatorPage {...{ crop, setCrop, quantity, setQuantity, sellingPrice, setSellingPrice, transport, setTransport, loading, setLoading, handling, setHandling, calcOptions, t, formatINR }} />
    if (active === 'mandi') return <MandiPage t={t} />
    if (active === 'buyers') return <BuyersPage t={t} />
    if (active === 'lots') return <LotsPage t={t} />
    if (active === 'forecast') return <ForecastPage t={t} />
    if (active === 'advisor') return <AdvisorPage t={t} />
    if (active === 'assistant') return <AssistantPage t={t} language={i18n.language} />
    if (active === 'journey') return <JourneyPage t={t} />
    if (active === 'progress') return <ProgressPage t={t} />
    if (active === 'diary') return <DiaryPage t={t} />
    if (active === 'scan') return <CropScanPage t={t} />
    if (active === 'products') return <ProductAdvisorPage t={t} />
    if (active === 'decisions') return <DecisionsPage t={t} />
    if (active === 'profile' && currentUser) return <ProfilePage
      t={t} user={currentUser} language={i18n.language} theme={theme}
      onLanguageChange={changeLanguage} onThemeChange={changeTheme}
      onProfileUpdated={setCurrentUser}
    />
    if (active === 'notifications') return <NotificationsPage t={t} />
    return currentUser ? <Dashboard onNavigate={go} user={currentUser} /> : null
  }

  if (launchPhase !== 'ready') {
    return <div className={`launch-screen ${launchPhase === 'exit' ? 'launch-screen-exit' : ''}`} role="status" aria-label="Loading KrishiSetu AI">
      <div className="launch-glow launch-glow-one" />
      <div className="launch-glow launch-glow-two" />
      <div className="launch-content">
        <div className="launch-logo"><Sprout size={38} strokeWidth={1.7} /></div>
        <p className="launch-kicker">{t('SMART FARMING. BETTER FUTURES.')}</p>
        <h1>{t('appName')}</h1>
        <p className="launch-tagline">{t('tagline')}</p>
        <div className="launch-loader" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <span className="launch-loading-label">{t('Preparing your workspace')}</span>
      </div>
      <span className="launch-footer">{t('GROWING TOGETHER')}</span>
    </div>
  }

  if (authStatus === 'checking') {
    return <main className="auth-checking" role="status"><span className="auth-spinner" />{t('Checking your session…')}</main>
  }

  if (authStatus === 'unauthenticated') {
    return <AuthScreens notice={authMessage} onAuthenticated={profile => {
      setAuthMessage('')
      setCurrentUser(profile)
      setTheme(profile.preferred_theme)
      setAuthStatus('authenticated')
    }} />
  }

  return <div data-theme={theme} className={`app-shell app-shell-enter ${active === 'dashboard' ? 'home-shell' : 'feature-shell'}`}>
    <main className="main-area">
      <header className="topbar">
        <div className="mobile-brand"><div className="mobile-brand-mark"><Sprout size={20} /></div><strong>KrishiSetu <span>AI</span></strong></div>
        <div className="header-search-controls">
          <div className="top-search"><Search size={18} /><input aria-label={t('search')} value={topSearch} onChange={event => setTopSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && topSearch.trim()) go('mandi') }} placeholder={t('search')} /></div>
          <button
            type="button"
            className="icon-btn header-theme-toggle"
            aria-label={t(theme === 'dark' ? 'Light mode' : 'Dark mode')}
            title={t(theme === 'dark' ? 'Light mode' : 'Dark mode')}
            onClick={() => changeTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
        <div className="top-actions">
          <div className="language-wrap">
            <button className="language-btn" onClick={() => setLanguageOpen(!languageOpen)}>{i18n.language === 'hi' ? 'हिन्दी' : i18n.language === 'mr' ? 'मराठी' : 'English'}<ChevronDown size={15} /></button>
            {languageOpen && <div className="language-menu"><button onClick={() => changeLanguage('en')}>English</button><button onClick={() => changeLanguage('mr')}>मराठी</button><button onClick={() => changeLanguage('hi')}>हिन्दी</button></div>}
          </div>
          <button className="icon-btn notification-btn" aria-label={t('Notifications')} onClick={() => go('notifications')}><Bell size={20} /><span className="notify-dot" /><span className="notification-count">3</span></button>
          <div className="account-wrap">
            <button className="avatar" onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen}>
              <span className="avatar-initial">{currentUser?.name.trim().charAt(0).toLocaleUpperCase() || <User size={16} />}</span>
              <span className="avatar-name">{currentUser?.name || t('Farmer')}<small>{t(currentUser?.role === 'buyer' ? 'Buyer' : currentUser?.role === 'admin' ? 'Admin' : 'Farmer')}</small></span><ChevronDown size={14} />
            </button>
            {accountOpen && <div className="account-menu">
              <button onClick={() => { go('profile'); setAccountOpen(false) }}><User size={16} />{t('Profile & Settings')}</button>
              <button onClick={logout}><LogOut size={16} />{t('logout')}</button>
            </div>}
          </div>
        </div>
      </header>
      {languageSaveError && <p className="language-save-error" role="status">{t('Language preference could not be saved to your account. It is saved on this device.')}</p>}
      {themeSaveError && <p className="language-save-error" role="status">{t('Theme preference could not be saved to your account.')}</p>}
      <div className="content">{active === 'dashboard' && currentUser
        ? <Dashboard onNavigate={go} user={currentUser} />
        : renderContent()}</div>
      <nav className="mobile-bottom-nav" aria-label={t('Primary navigation')}>
        <button className={active === 'dashboard' ? 'active' : ''} onClick={() => go('dashboard')}><LayoutDashboard size={20} /><span>{t('Home')}</span></button>
        <button className={active === 'lots' ? 'active' : ''} onClick={() => go('lots')}><Wheat size={20} /><span>{t('My Crops')}</span></button>
        <button className="assistant-nav" onClick={() => go('assistant')}><Bot size={22} /><span>{t('assistant')}</span></button>
        <button className={active === 'mandi' ? 'active' : ''} onClick={() => go('mandi')}><ShoppingBasket size={20} /><span>{t('Market')}</span></button>
        <button className={active === 'profile' ? 'active' : ''} onClick={() => go('profile')}><User size={20} /><span>{t('profile')}</span></button>
      </nav>
    </main>
  </div>
}

function Dashboard({ onNavigate, user }: { onNavigate: (k: string) => void; user: CurrentUser }) {
  const { t } = useTranslation()
  const features = [
    { key: 'mandi', label: t('Mandi Prices'), icon: ShoppingBasket, tone: 'mandi' },
    { key: 'buyers', label: t('Find Buyers'), icon: Users, tone: 'buyers' },
    { key: 'lots', label: t('My Crop Lots'), icon: Wheat, tone: 'lots' },
    { key: 'calculator', label: t('Net Profit Calculator'), icon: Calculator, tone: 'calculator' },
    { key: 'forecast', label: t('AI Price Forecast'), icon: TrendingUp, tone: 'forecast' },
    { key: 'advisor', label: t('Smart Selling Advisor'), icon: BadgeIndianRupee, tone: 'advisor' },
    { key: 'products', label: t('Smart Product Advisor'), icon: ShoppingBag, tone: 'products' },
    { key: 'assistant', label: t('AI Farmer Assistant'), icon: Bot, tone: 'assistant' },
    { key: 'decisions', label: t('My Decisions'), icon: History, tone: 'decisions' },
    { key: 'diary', label: t('Farming Diary'), icon: BookOpen, tone: 'diary' },
    { key: 'notifications', label: t('Notifications'), icon: Bell, tone: 'notifications' },
    { key: 'profile', label: t('Profile & Settings'), icon: Settings, tone: 'profile' },
    { key: 'journey', label: t('Start Farming Journey'), icon: Sprout, tone: 'journey' },
    { key: 'progress', label: t('My Farming Progress'), icon: ClipboardCheck, tone: 'progress' },
    { key: 'scan', label: t('Scan My Crop'), icon: Camera, tone: 'scan' },
  ] as const
  const crops = [
    { name: t('Tomato'), price: 2200, image: 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=500&q=80' },
    { name: t('Onion'), price: 2100, image: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=500&q=80' },
    { name: t('Maize'), price: 1900, image: 'https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=500&q=80' },
  ]
  const journeys = [
    { title: t('Farming Guide'), subtitle: t('Plan each growing stage'), key: 'journey', image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80' },
    { title: t('My Progress'), subtitle: t('Track your field activities'), key: 'progress', image: 'https://images.unsplash.com/photo-1499529112087-3cb3b73cec95?auto=format&fit=crop&w=700&q=80' },
    { title: t('Scan Crop'), subtitle: t('Check visible crop symptoms'), key: 'scan', image: 'https://images.unsplash.com/photo-1523348837708-15d4a09cfac2?auto=format&fit=crop&w=700&q=80' },
  ]
  return <div className="home-page">
    <section className="home-welcome">
      <div><span>{t('Good morning')}, {user.name}!</span><h1>{t('Grow with confidence.')}</h1><p><MapPin size={14} /> {user.district || user.village || t('Location not set')}{user.state ? `, ${user.state}` : ''}</p></div>
      <button type="button" className="welcome-cta" onClick={() => onNavigate('journey')}>{t('Start your farming journey')} <ArrowRight size={16} /></button>
    </section>

    <section className="home-section journey-section">
      <SectionHeading eyebrow={t('Your season, step by step')} title={t('Farming Journey')} />
      <div className="journey-carousel">{journeys.map(item => <button key={item.key} className="journey-photo-card" style={{ backgroundImage: `linear-gradient(180deg,rgba(8,28,21,.02),rgba(8,28,21,.78)),url("${item.image}")` }} onClick={() => onNavigate(item.key)}>
        <span className="journey-photo-icon">{item.key === 'journey' ? <Sprout size={18} /> : item.key === 'progress' ? <ClipboardCheck size={18} /> : <Camera size={18} />}</span>
        <strong>{item.title}</strong><small>{item.subtitle}</small>
      </button>)}</div>
    </section>

    <section className="home-section">
      <SectionHeading eyebrow={t('Everything for your farm')} title={t('More Services')} />
      <div className="home-feature-grid">{features.map(({ key, label, icon: Icon, tone }) => <button key={key} className={`home-feature-card feature-${tone}`} onClick={() => onNavigate(key)}>
        <span className={`home-feature-icon ${tone}`}><Icon size={22} strokeWidth={1.9} /></span><span>{label}</span>
      </button>)}</div>
    </section>

    <section className="home-section">
      <SectionHeading eyebrow={t('Market snapshot · demo data')} title={t("Today's Mandi Prices")} action={t('View markets')} onAction={() => onNavigate('mandi')} />
      <div className="crop-price-row">{crops.map(item => <button key={item.name} className="crop-price-card" onClick={() => onNavigate('mandi')}>
        <img src={item.image} alt={item.name} loading="lazy" /><strong>{item.name}</strong><span>₹{item.price.toLocaleString('en-IN')}/{t('quintal')}</span>
      </button>)}</div>
    </section>

    <section className="home-section district-section">
      <SectionHeading eyebrow={t('Maharashtra · sample figures')} title={t('District-wise market prices')} action={t('Compare')} onAction={() => onNavigate('mandi')} />
      <div className="district-price-list">{mandiData.map((market, index) => <button key={market.name} onClick={() => onNavigate('mandi')}>
        <span className="district-rank">{index + 1}</span><span className="district-market"><strong>{t(market.name)}</strong><small>{market.distance} · {market.arrivals} {t('quintal')} {t('arrivals').toLocaleLowerCase()}</small></span><strong className="district-price">₹{market.modal.toLocaleString('en-IN')}<small>{market.trend}</small></strong><ArrowRight size={15} />
      </button>)}</div>
    </section>

    <section className="home-section recommendation-section">
      <SectionHeading eyebrow={t('Decision support · demo estimate')} title={t('Smart Selling Recommendations')} action={t('Open advisor')} onAction={() => onNavigate('advisor')} />
      <button className="recommendation-card" onClick={() => onNavigate('advisor')}>
        <span className="recommendation-mark"><BadgeIndianRupee size={22} /></span><span className="recommendation-copy"><small>{t('FOR TOMATO · 10 QUINTAL')}</small><strong>{t('Compare net return, not just the headline price')}</strong><span>{t('Direct buyer estimate: ₹20,000 net · Review payment and pickup terms')}</span></span><ArrowRight size={17} />
      </button>
    </section>

    <section className="home-section">
      <SectionHeading eyebrow={t('Marketplace · sample offers')} title={t('Available Buyer Offers')} action={t('Find buyers')} onAction={() => onNavigate('buyers')} />
      <div className="home-offers">{[
        ['V', 'Vaishnavi Fresh Foods', t('Tomato') + ' · 5 ' + t('quintal'), `₹2,100/${t('quintal')}`],
        ['G', 'GreenLeaf Traders', t('Onion') + ' · 8 ' + t('quintal'), `₹2,450/${t('quintal')}`],
      ].map(([initial, name, detail, price]) => <article className="home-offer-card" key={name}>
        <span className="home-offer-avatar">{initial}</span><span className="home-offer-info"><strong>{name}<CheckCircle2 size={13} /></strong><small>{detail}</small></span><span className="home-offer-price">{price}<button type="button" onClick={() => onNavigate('buyers')}>{t('View offer')}</button></span>
      </article>)}</div>
    </section>

    <section className="home-section assistant-home-section">
      <SectionHeading eyebrow={t('Here to help')} title={t('AI Farmer Assistant')} />
      <div className="assistant-home-card"><div className="assistant-home-top"><span className="assistant-home-icon"><Bot size={23} /></span><span><strong>{t('Ask KrishiSetu')}</strong><small>{t('Get help with markets, crops and decisions')}</small></span><span className="assistant-online" /></div>
        <div className="assistant-prompts"><button onClick={() => onNavigate('assistant')}>{t('Best mandi for my crop?')}</button><button onClick={() => onNavigate('assistant')}>{t('Review a buyer offer')}</button></div>
        <button className="assistant-open" onClick={() => onNavigate('assistant')}>{t('Open AI Assistant')} <ArrowRight size={15} /></button>
      </div>
    </section>

    <section className="home-section knowledge-section">
      <SectionHeading eyebrow={t('Learn a little every day')} title={t('Farming Knowledge')} action={t('Explore guide')} onAction={() => onNavigate('journey')} />
      <div className="knowledge-carousel">
        <button onClick={() => onNavigate('journey')} style={{ backgroundImage: 'linear-gradient(180deg,transparent,rgba(8,28,21,.8)),url("https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=700&q=80")' }}><span>{t('FIELD BASICS')}</span><strong>{t('Prepare your soil for the season')}</strong></button>
        <button onClick={() => onNavigate('progress')} style={{ backgroundImage: 'linear-gradient(180deg,transparent,rgba(8,28,21,.8)),url("https://images.unsplash.com/photo-1499529112087-3cb3b73cec95?auto=format&fit=crop&w=700&q=80")' }}><span>{t('CROP CARE')}</span><strong>{t('Build a simple crop monitoring habit')}</strong></button>
        <button onClick={() => onNavigate('mandi')} style={{ backgroundImage: 'linear-gradient(180deg,transparent,rgba(8,28,21,.8)),url("https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=700&q=80")' }}><span>{t('MARKET SMART')}</span><strong>{t('Compare local prices before selling')}</strong></button>
      </div>
    </section>
  </div>
}

function SectionHeading({ eyebrow, title, action, onAction }: { eyebrow: string; title: string; action?: string; onAction?: () => void }) {
  return <div className="home-section-heading"><div><span>{eyebrow}</span><h2>{title}</h2></div>{action && onAction && <button onClick={onAction}>{action}<ArrowRight size={14} /></button>}</div>
}

type NotificationRecord = { id: string; title: string; message: string; is_read: boolean }

function NotificationsPage({ t }: { t: (key: string) => string }) {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([])
  const [loadingNotifications, setLoadingNotifications] = useState(true)
  useEffect(() => {
    apiRequest<NotificationRecord[]>('/notifications')
      .then(setNotifications)
      .catch(() => setNotifications([]))
      .finally(() => setLoadingNotifications(false))
  }, [])
  return <><div className="page-heading"><div><p className="eyebrow">{t('Updates for your farm')}</p><h1>{t('Notifications')}</h1></div></div>
    <section className="card notification-list">
      {loadingNotifications ? <p>{t('Loading notifications…')}</p> : notifications.length
        ? notifications.map(item => <article key={item.id}><span className={item.is_read ? 'notification-read' : 'notification-unread'}><Bell size={17} /></span><div><h2>{t(item.title)}</h2><p>{t(item.message)}</p></div></article>)
        : <div className="notification-empty"><Bell size={28} /><h2>{t('No notifications yet')}</h2><p>{t('Farm and market updates will appear here.')}</p></div>}
    </section>
  </>
}

type CalcOption = { name: string; price: number; expenses: number; gross: number; net: number }
type CalcProps = { crop: string, setCrop: (v: string) => void, quantity: number, setQuantity: (v: number) => void, sellingPrice: number, setSellingPrice: (v: number) => void, transport: number, setTransport: (v: number) => void, loading: number, setLoading: (v: number) => void, handling: number, setHandling: (v: number) => void, calcOptions: CalcOption[], t: (k: string) => string, formatINR: (n: number) => string }
function CalculatorPage(p: CalcProps) {
  const extra = p.loading + p.handling + p.transport
  const gross = p.quantity * p.sellingPrice
  const net = gross - extra
  return <><div className="page-heading"><div><p className="eyebrow">{p.t('calculator')}</p><h1>{p.t('netTitle')}</h1></div><span className="sample-pill">{p.t('sample')}</span></div><div className="calculator-grid"><section className="card form-card"><h2>{p.t('Market inputs')}</h2><label>{p.t('crop')}<select value={p.crop} onChange={e => p.setCrop(e.target.value)}><option value="Tomato">{p.t('Tomato')}</option><option value="Onion">{p.t('Onion')}</option><option value="Wheat">{p.t('Wheat')}</option></select></label><div className="form-row"><label>{p.t('quantity')}<input type="number" value={p.quantity} onChange={e => p.setQuantity(+e.target.value)} /></label><label>{p.t('unit')}<select><option>{p.t('Quintal')}</option><option>{p.t('kg')}</option></select></label></div><label>{p.t('sellingPrice')}<input type="number" value={p.sellingPrice} onChange={e => p.setSellingPrice(+e.target.value)} /></label><h3>{p.t('Expense assumptions')}</h3><div className="expense-grid"><label>{p.t('transport')}<input type="number" value={p.transport} onChange={e => p.setTransport(+e.target.value)} /></label><label>{p.t('loading')}<input type="number" value={p.loading} onChange={e => p.setLoading(+e.target.value)} /></label><label>{p.t('handling')}<input type="number" value={p.handling} onChange={e => p.setHandling(+e.target.value)} /></label><label>{p.t('commission')}<input type="number" defaultValue="0" /></label><label>{p.t('packaging')}<input type="number" defaultValue="0" /></label><label>{p.t('wastage')} (%)<input type="number" defaultValue="0" /></label></div></section>
    <section className="card result-card"><div className="net-hero"><span>{p.t('net')}</span><strong>{p.formatINR(net)}</strong><small>{p.formatINR(p.quantity ? net / p.quantity : 0)} / {p.t('quintal')}</small></div><div className="result-metrics"><div><span>{p.t('gross')}</span><strong>{p.formatINR(gross)}</strong></div><div><span>{p.t('expenses')}</span><strong>{p.formatINR(extra)}</strong></div></div><div className="bar-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={p.calcOptions}><CartesianGrid stroke="#edf0e9" vertical={false} /><XAxis dataKey="name" axisLine={false} tickLine={false} /><YAxis axisLine={false} tickLine={false} /><Tooltip formatter={(v) => p.formatINR(Number(v))} /><Bar dataKey="net" fill="#4b7f44" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></section></div><section className="card options-card"><div className="card-head"><h2>{p.t('options')}</h2></div>{p.calcOptions.map((o, i) => <div className="option-row" key={o.name}><span className="rank">#{i + 1}</span><div><strong>{o.name}</strong><small>{p.t('price')} ₹{o.price.toLocaleString('en-IN')}/{p.t('quintal')}</small></div><div className="option-values"><span>{p.t('expenses')}: {p.formatINR(o.expenses)}</span><strong>{p.formatINR(o.net)}</strong></div></div>)}</section></>
}

function MandiPage({ t }: { t: (k: string) => string }) {
  const chartData = mandiData.map(market => ({ ...market, name: t(market.name) }))
  return <>
    <div className="page-heading"><div><p className="eyebrow">{t('mandi')}</p><h1>{t('Compare mandi prices')}</h1></div><button className="secondary"><SlidersHorizontal size={17} />{t('filters')}</button></div>
    <div className="filter-row"><div className="top-search"><Search size={17} /><input placeholder={t('search')} /></div><select><option>{t('allMarkets')}</option><option>{t('highest')}</option><option>{t('bestNet')}</option></select><span className="freshness"><CheckCircle2 size={15} />{t('freshness')}</span></div>
    <div className="mandi-layout">
      <section className="card"><table><thead><tr><th>{t('market')}</th><th>{t('Crop')}</th><th>{t('modal')}</th><th>{t('arrivals')}</th><th>{t('distance')}</th></tr></thead><tbody>{mandiData.map(m => <tr key={m.name}><td><strong>{t(m.name)}</strong><small>{t('Maharashtra')}</small></td><td>{t('Tomato')}</td><td className="rupee">₹{m.modal.toLocaleString('en-IN')}</td><td>{m.arrivals} {t('quintal')}</td><td>{m.distance}</td></tr>)}</tbody></table></section>
      <section className="card mandi-chart"><h2>{t('Modal price comparison')}</h2><div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><XAxis dataKey="name" axisLine={false} tickLine={false} /><YAxis axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="modal" fill="#638b58" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
    </div>
  </>
}

function BuyersPage({ t }: { t: (k: string) => string }) {
  const buyers = [
    ['Vaishnavi Fresh Foods', 'Verified', 'Tomato', '5 quintal', '₹2,100/q', 'Nashik', 'Pickup • 2 days', 'Payment: 7 days'],
    ['GreenLeaf Traders', 'DEMO', 'Onion', '8 quintal', '₹2,450/q', 'Pune', 'Delivery available', 'Payment: On pickup'],
    ['Krushi Agro Hub', 'DEMO', 'Tomato', '12 quintal', '₹2,050/q', 'Mumbai', 'Pickup • 3 days', 'Advance 30%']
  ]
  return <><div className="page-heading"><div><p className="eyebrow">{t('buyers')}</p><h1>{t('Buyers matched for you')}</h1></div><span className="match-pill">5 {t('matches')}</span></div>
    <div className="buyer-grid">{buyers.map((b, i) => <article className="card buyer-card" key={b[0]}><div className="buyer-card-head"><div className="buyer-avatar">{b[0][0]}</div><div><h3>{b[0]}</h3><span className="verified">{b[1] === 'Verified' ? <><CheckCircle2 size={13} />{t('verified')}</> : t(b[1])}</span></div><strong>{92 - i * 6}% {t('match')}</strong></div><div className="buyer-details"><div><span>{t('required')}</span><strong>{t(b[2])} • {b[3].replace('quintal', t('quintal'))}</strong></div><div><span>{t('price')}</span><strong>{b[4].replace('/q', `/${t('quintal')}`)}</strong></div><div><span>{t('location')}</span><strong>{t(b[5])}</strong></div><div><span>{t('payment')}</span><strong>{t(b[7])}</strong></div></div><div className="pickup"><Package size={16} />{t(b[6])}</div><button className="primary full" onClick={() => alert(t('offer') + ' — ' + t('DEMO'))}>{t('offer')}<Send size={16} /></button></article>)}</div></>
}

type CropLotRecord = { id: string; crop: string; variety?: string | null; quantity: number; unit: string; quality_grade: string; status: string }

function LotsPage({ t }: { t: (k: string) => string }) {
  const [lots, setLots] = useState<CropLotRecord[]>([])
  const [loadingLots, setLoadingLots] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [cropName, setCropName] = useState('Tomato')
  const [lotQuantity, setLotQuantity] = useState('1')
  const [lotUnit, setLotUnit] = useState('quintal')
  const [error, setError] = useState('')
  useEffect(() => {
    apiRequest<CropLotRecord[]>('/crop-lots')
      .then(setLots)
      .catch(requestError => setError(requestError instanceof Error ? t(requestError.message) : t('Unable to load your crop lots.')))
      .finally(() => setLoadingLots(false))
  }, [t])
  const addLot = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    try {
      const request = { crop: cropName, quantity: Number(lotQuantity), unit: lotUnit, status: 'available' }
      const created = await apiRequest<{ id: string; crop: string; status: string }>('/crop-lots', {
        method: 'POST', body: JSON.stringify(request),
      })
      setLots(rows => [{ ...created, ...request, quality_grade: 'A' }, ...rows])
      setShowForm(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to save your crop lot.'))
    }
  }
  const deleteLot = async (id: string) => {
    setError('')
    try {
      await apiRequest(`/crop-lots/${id}`, { method: 'DELETE' })
      setLots(rows => rows.filter(lot => lot.id !== id))
    } catch (requestError) {
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to save your crop lot.'))
    }
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('lots')}</p><h1>{t('Manage your crop lots')}</h1></div><button className="primary" onClick={() => setShowForm(value => !value)}><Plus size={17} /> {t('addLot')}</button></div>
    {showForm && <form className="card lot-create-form" onSubmit={addLot}><label>{t('Crop name')}<select value={cropName} onChange={event => setCropName(event.target.value)}><option>Tomato</option><option>Onion</option><option>Wheat</option><option>Maize</option></select></label><label>{t('quantity')}<input type="number" min="0.1" step="0.1" value={lotQuantity} onChange={event => setLotQuantity(event.target.value)} required /></label><label>{t('unit')}<select value={lotUnit} onChange={event => setLotUnit(event.target.value)}><option value="quintal">{t('quintal')}</option><option value="kg">{t('kg')}</option></select></label><button className="primary" type="submit">{t('save')}</button></form>}
    {error && <p className="auth-message auth-error" role="alert">{error}</p>}
    {loadingLots ? <section className="card progress-empty">{t('Loading crop lots…')}</section> : lots.length
      ? <div className="lots-grid">{lots.map(lot => <article className="card lot-card" key={lot.id}><div className="lot-image"><Wheat size={38} /></div><div className="lot-content"><div className="lot-head"><h3>{t(lot.crop)}{lot.variety ? ` – ${lot.variety}` : ''}</h3><span className="lot-status">{t(lot.status)}</span></div><p>{lot.quantity} {t(lot.unit)} • {t('Grade')} {lot.quality_grade}</p><div className="lot-actions"><button className="text-danger" onClick={() => void deleteLot(lot.id)}>{t('Delete')}</button></div></div></article>)}</div>
      : <section className="card progress-empty"><Wheat size={28} /><p>{t('No crop lots yet. Add your first lot.')}</p></section>}
  </>
}

function ForecastPage({ t }: { t: (k: string) => string }) {
  const dateLabel = (day: number) => new Intl.DateTimeFormat(getLocale(), { month: 'short', day: 'numeric' }).format(new Date(2026, 11, day))
  const data = [2050, 2080, 2120, 2100, 2160, 2200].map((p, index) => ({ d: dateLabel(index + 1), p }))
  return <><div className="page-heading"><div><p className="eyebrow">{t('forecast')}</p><h1>{t('Tomato')} • {t('Lasalgaon')}</h1></div><select className="period-select"><option>{t('Next 7 days')}</option><option>{t('Next 3 days')}</option><option>{t('Next 15 days')}</option></select></div><section className="card forecast-card"><div className="forecast-summary"><div><span>{t('confidence')}</span><strong>{t('Medium')}</strong></div><div><span>{t('Expected range')}</span><strong>₹2,180–₹2,260 / {t('quintal')}</strong></div><div><span>{t('Last model update')}</span><strong>{formatDate('2026-12-07')}</strong></div></div><div className="chart forecast-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid stroke="#edf0e9" vertical={false} /><XAxis dataKey="d" /><YAxis /><Tooltip /><Line type="monotone" dataKey="p" stroke="#4b7f44" strokeWidth={3} /></LineChart></ResponsiveContainer></div><p className="limitation"><strong>{t('limitation')}:</strong> {t('This is demo trend analysis, not a guarantee.')}</p></section></>
}

function AdvisorPage({ t }: { t: (k: string) => string }) {
  return <><div className="page-heading"><div><p className="eyebrow">{t('advisor')}</p><h1>{t('Smart selling advice')}</h1></div><span className="sample-pill">{t('Decision support only')}</span></div><div className="advisor-list"><article className="card advisor-card"><div className="advisor-icon"><BadgeIndianRupee size={24} /></div><div><h3>{t('Consider Direct Buyer C')}</h3><p>{t('Estimated net:')} <strong>₹20,000</strong>, {t('despite a lower headline price.')}</p><small>{t('Supported by: demo buyer quote and ₹1,000 total expenses')}</small><div className="risk">{t('Review pickup terms and payment timing')}</div></div></article><article className="card advisor-card"><div className="advisor-icon blue"><CloudSun size={24} /></div><div><h3>{t('Monitor prices for 2–3 days')}</h3><p>{t('The 7-day demo trend shows moderate upward movement.')}</p><small>{t('Data freshness: 07 Dec 2026 • Uncertainty: medium')}</small><div className="risk">{t('Prices may move due to arrivals and local demand')}</div></div></article></div></>
}

type ChatMessage = { role: 'user' | 'assistant'; content: string }
type ConversationSummary = { id: string; title: string; updated_at: string }
type SpeechResultLike = ArrayLike<{ transcript: string }> & { isFinal: boolean }
type SpeechEventLike = Event & { results: ArrayLike<SpeechResultLike> }
type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onresult: ((event: SpeechEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike
  webkitSpeechRecognition?: new () => SpeechRecognitionLike
}

function AssistantPage({ t, language }: { t: (k: string) => string; language: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [conversationId, setConversationId] = useState('')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [voiceStatus, setVoiceStatusState] = useState<'idle' | 'listening' | 'processing' | 'speaking'>('idle')
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const voiceStatusRef = useRef(voiceStatus)
  const setVoiceStatus = (status: typeof voiceStatus) => {
    voiceStatusRef.current = status
    setVoiceStatusState(status)
  }
  useEffect(() => {
    apiRequest<ConversationSummary[]>('/assistant/conversations')
      .then(setConversations)
      .catch(requestError => setError(requestError instanceof Error ? t(requestError.message) : t('Unable to load conversations.')))
  }, [t])
  useEffect(() => () => {
    recognitionRef.current?.stop()
    window.speechSynthesis?.cancel()
  }, [])
  const loadConversation = async (id: string) => {
    setError('')
    setConversationId(id)
    if (!id) {
      setMessages([])
      return
    }
    try {
      const conversation = await apiRequest<{ id: string; messages: ChatMessage[] }>(`/assistant/conversations/${id}`)
      setMessages(conversation.messages)
    } catch (requestError) {
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to load conversations.'))
    }
  }
  const speakAnswer = (text: string) => {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      setVoiceError(t('Speech synthesis is not available in this browser.'))
      setVoiceStatus('idle')
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN'
    utterance.onend = () => setVoiceStatus('idle')
    utterance.onerror = () => {
      setVoiceError(t('Speech synthesis is not available in this browser.'))
      setVoiceStatus('idle')
    }
    setVoiceStatus('speaking')
    window.speechSynthesis.speak(utterance)
  }
  const send = async (rawMessage = input, readAloud = false) => {
    const message = rawMessage.trim()
    if (!message || busy) return
    setInput('')
    setError('')
    setVoiceError('')
    setMessages(rows => [...rows, { role: 'user', content: message }])
    setBusy(true)
    if (readAloud) setVoiceStatus('processing')
    try {
      const response = await apiRequest<{ conversation_id: string; answer: string }>('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message, conversation_id: conversationId || null, language }),
      })
      setConversationId(response.conversation_id)
      setMessages(rows => [...rows, { role: 'assistant', content: response.answer }])
      setConversations(rows => {
        const existing = rows.find(item => item.id === response.conversation_id)
        const updated = {
          id: response.conversation_id,
          title: existing?.title || message.slice(0, 160),
          updated_at: new Date().toISOString(),
        }
        return [updated, ...rows.filter(item => item.id !== updated.id)]
      })
      if (readAloud) speakAnswer(response.answer)
    } catch (requestError) {
      setError(requestError instanceof Error ? t(requestError.message) : t('The AI service could not complete the request.'))
      if (readAloud) setVoiceStatus('idle')
    } finally {
      setBusy(false)
    }
  }
  const startVoice = async () => {
    setVoiceError('')
    const speechWindow = window as SpeechWindow
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceError(t('Your browser does not support speech recognition.'))
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceError(t('Microphone permission was denied. Allow microphone access and try again.'))
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach(track => track.stop())
      const recognition = new Recognition()
      recognitionRef.current = recognition
      recognition.lang = language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-IN'
      recognition.interimResults = true
      recognition.maxAlternatives = 1
      recognition.onstart = () => setVoiceStatus('listening')
      recognition.onresult = event => {
        let transcript = ''
        for (let index = 0; index < event.results.length; index += 1) {
          const result = event.results[index]
          if (result.isFinal) transcript += result[0]?.transcript || ''
        }
        if (transcript.trim()) {
          setInput(transcript.trim())
          setVoiceStatus('processing')
          recognition.stop()
          void send(transcript, true)
        }
      }
      recognition.onerror = event => {
        const message = event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? t('Microphone permission was denied. Allow microphone access and try again.')
          : event.error === 'no-speech'
            ? t('No speech was detected. Try again.')
            : event.error === 'network'
              ? t('Speech recognition could not connect. Check your connection.')
              : t('Speech recognition failed. Please try again.')
        setVoiceError(message)
        setVoiceStatus('idle')
      }
      recognition.onend = () => {
        if (voiceStatusRef.current === 'listening') setVoiceStatus('idle')
      }
      recognition.start()
    } catch (requestError) {
      setVoiceError(requestError instanceof DOMException && requestError.name === 'NotAllowedError'
        ? t('Microphone permission was denied. Allow microphone access and try again.')
        : t('Speech recognition failed. Please try again.'))
      setVoiceStatus('idle')
    }
  }
  const toggleVoice = () => {
    if (voiceStatus === 'listening') {
      recognitionRef.current?.stop()
      setVoiceStatus('idle')
    } else if (voiceStatus === 'speaking') {
      window.speechSynthesis?.cancel()
      setVoiceStatus('idle')
    } else if (voiceStatus === 'idle' && !busy) {
      void startVoice()
    }
  }
  const voiceLabel = voiceStatus === 'listening'
    ? t('Stop listening')
    : voiceStatus === 'speaking' ? t('Stop speaking') : t('Start voice input')
  const voiceStatusText = voiceStatus === 'listening'
    ? t('Listening…')
    : voiceStatus === 'processing' ? t('Processing your question…')
      : voiceStatus === 'speaking' ? t('Speaking response…') : ''
  return <><div className="page-heading"><div><p className="eyebrow">{t('assistant')}</p><h1>{t('assistant')}</h1></div>
    <div className="assistant-heading-actions"><label className="conversation-picker"><span>{t('Conversation history')}</span><select value={conversationId} onChange={event => void loadConversation(event.target.value)}><option value="">{t('New conversation')}</option>{conversations.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label></div>
  </div><section className="card chat-card">
    <div className="chat-header"><div className="bot-mark"><Bot size={21} /></div><div><strong>KrishiSetu {t('Assistant')}</strong><span>{t('Uses your farming profile and available market records')}</span></div><button className="secondary new-conversation" onClick={() => void loadConversation('')}><Plus size={15} />{t('New conversation')}</button></div>
    <div className="messages">{messages.length ? messages.map((message, index) => <div key={`${index}-${message.role}`} className={`message ${message.role}`}>{message.content}</div>) : <div className="assistant-empty-state"><Bot size={28} /><p>{t('Ask about crop care, irrigation, mandi prices, expenses or selling decisions.')}</p></div>}</div>
    {error && <p className="assistant-error" role="alert">{error}</p>}
    {voiceError && <p className="assistant-error" role="alert">{voiceError}</p>}
    {voiceStatusText && <p className={`voice-status ${voiceStatus}`} role="status">{voiceStatusText}</p>}
    <div className="quick-questions"><button onClick={() => setInput(t('How do I grow onions?'))}>{t('Onion cultivation')}</button><button onClick={() => setInput(t('Why are tomato leaves turning yellow?'))}>{t('Yellow tomato leaves')}</button></div>
    <div className="chat-input">
      <button className={`mic ${voiceStatus !== 'idle' ? 'voice-active' : ''}`} aria-label={voiceLabel} title={voiceLabel} aria-pressed={voiceStatus === 'listening'} onClick={toggleVoice} disabled={busy && voiceStatus === 'idle'}><Mic size={19} /></button>
      <input value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send() } }} placeholder={t('chatPlaceholder')} />
      <button className="send" aria-label={t('send')} onClick={() => void send()} disabled={busy || !input.trim()}>{busy ? <span className="send-spinner" /> : <Send size={18} />}</button>
    </div>
  </section></>
}

type DecisionRecord = { id: string; crop: string; quantity: number; unit: string; estimated_net: number; actual_net: number | null; selected_option: string; created_at: string }

function DecisionsPage({ t }: { t: (k: string) => string }) {
  const [decisions, setDecisions] = useState<DecisionRecord[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    apiRequest<DecisionRecord[]>('/decisions').then(setDecisions)
      .catch(requestError => setError(requestError instanceof Error ? t(requestError.message) : t('Unable to load selling decisions.')))
  }, [t])
  return <><div className="page-heading"><div><p className="eyebrow">{t('decisions')}</p><h1>{t('history')}</h1></div></div>
    {error && <p className="auth-message auth-error" role="alert">{error}</p>}
    <section className="card">{decisions.length ? <table><thead><tr><th>{t('Crop / lot')}</th><th>{t('Selected option')}</th><th>{t('estimated')}</th><th>{t('actual')}</th><th>{t('Difference')}</th></tr></thead><tbody>{decisions.map(decision => <tr key={decision.id}><td><strong>{t(decision.crop)} • {decision.quantity} {t(decision.unit)}</strong><small>{formatDate(decision.created_at)}</small></td><td>{t(decision.selected_option)}</td><td>{formatINR(decision.estimated_net)}</td><td>{decision.actual_net === null ? '—' : formatINR(decision.actual_net)}</td><td>{decision.actual_net === null ? t('Pending') : formatINR(decision.actual_net - decision.estimated_net)}</td></tr>)}</tbody></table> : !error && <div className="progress-empty"><History size={28} /><p>{t('No selling decisions yet.')}</p></div>}</section>
  </>
}

function ProfilePage({ t, user, language, theme, onLanguageChange, onThemeChange, onProfileUpdated }: {
  t: (k: string) => string
  user: CurrentUser
  language: string
  theme: 'light' | 'dark'
  onLanguageChange: (language: string) => void
  onThemeChange: (theme: 'light' | 'dark') => void
  onProfileUpdated: (profile: CurrentUser) => void
}) {
  const [name, setName] = useState(user.name)
  const [state, setState] = useState(user.state || '')
  const [district, setDistrict] = useState(user.district || '')
  const [village, setVillage] = useState(user.village || '')
  const [farmSize, setFarmSize] = useState(user.farm_size_acres?.toString() || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const profile = await apiRequest<CurrentUser>('/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          state: state.trim() || null,
          district: district.trim() || null,
          village: village.trim() || null,
          farm_size_acres: farmSize ? Number(farmSize) : null,
        }),
      })
      onProfileUpdated(profile)
      setName(profile.name)
    } catch (requestError) {
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to save profile changes.'))
    } finally {
      setSaving(false)
    }
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('profile')}</p><h1>{t('Farmer profile')}</h1></div></div>
    <section className="card profile-card">
      <div className="profile-top"><div className="profile-avatar">{user.name.trim().charAt(0).toLocaleUpperCase()}</div><div><h2>{user.name}</h2><p>{t(user.role === 'buyer' ? 'Buyer' : user.role === 'admin' ? 'Admin' : 'Farmer')} • {user.mobile}</p></div></div>
      <form className="profile-form" onSubmit={save}>
        <label>{t('name')}<input value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={120} /></label>
        <label>{t('Mobile number')}<input value={user.mobile} readOnly /></label>
        <label>{t('District')}<input value={district} onChange={event => setDistrict(event.target.value)} maxLength={80} /></label>
        <label>{t('State')}<input value={state} onChange={event => setState(event.target.value)} maxLength={80} /></label>
        <label>{t('Village')}<input value={village} onChange={event => setVillage(event.target.value)} maxLength={120} /></label>
        <label>{t('Farm size (acre)')}<input type="number" min="0.1" step="0.1" value={farmSize} onChange={event => setFarmSize(event.target.value)} /></label>
        <label>{t('language')}<select value={language} onChange={event => onLanguageChange(event.target.value)}><option value="en">English</option><option value="mr">मराठी</option><option value="hi">हिन्दी</option></select></label>
        <label className="theme-setting">{t('Appearance')}<button type="button" className="theme-toggle" aria-pressed={theme === 'dark'} onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}><span>{theme === 'dark' ? t('Dark mode') : t('Light mode')}</span><span className="theme-switch"><span /></span></button></label>
        {error && <p className="auth-message auth-error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={saving}><CheckCircle2 size={17} /> {saving ? t('Saving…') : t('save')}</button>
      </form>
    </section>
  </>
}


function JourneyPage({ t }: { t: (k: string) => string }) {
  const [crop, setCrop] = useState('Tomato')
  const [district, setDistrict] = useState('Nashik')
  const [area, setArea] = useState('1')
  const [land, setLand] = useState('Clay loam')
  const [irrigation, setIrrigation] = useState('Drip irrigation')
  const [date, setDate] = useState('2026-12-15')
  const [created, setCreated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await apiRequest('/farming/plans', { method: 'POST', body: JSON.stringify({
        crop, district, location: `${district}, Maharashtra`, land_area: Number(area),
        land_type: land, irrigation, sowing_date: date, language: i18n.language
      }) })
      setCreated(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? t(requestError.message) : t('Unable to create the farming plan.'))
    } finally { setBusy(false) }
  }

  const stages = ['Land Preparation','Seed Selection','Sowing & Plantation','Irrigation','Nutrients','Crop Maintenance','Pest & Disease','Flowering & Fruit','Harvesting','Selling & Storage']
  return <><div className="page-heading"><div></div></div>
    <div className="journey-layout">
      <section className="card journey-form-card"><h2>{t('Plan your cultivation')}</h2>
        <form className="profile-form journey-form" onSubmit={submit}>
          <label>{t('Crop')}<select value={crop} onChange={e => setCrop(e.target.value)}><option value="Tomato">{t('Tomato')}</option><option value="Onion">{t('Onion')}</option><option value="Wheat">{t('Wheat')}</option><option value="Chilli">{t('Chilli')}</option><option value="Soybean">{t('Soybean')}</option></select></label>
          <label>{t('District')}<select value={district} onChange={e => setDistrict(e.target.value)}><option value="Nashik">{t('Nashik')}</option><option value="Pune">{t('Pune')}</option><option value="Ahmednagar">{t('Ahmednagar')}</option><option value="Solapur">{t('Solapur')}</option></select></label>
          <label>{t('Land area (acre)')}<input type="number" min="0.1" step="0.1" value={area} onChange={e => setArea(e.target.value)} /></label>
          <label>{t('Land type')}<select value={land} onChange={e => setLand(e.target.value)}><option value="Clay loam">{t('Clay loam')}</option><option value="Black cotton soil">{t('Black cotton soil')}</option><option value="Sandy loam">{t('Sandy loam')}</option><option value="Red soil">{t('Red soil')}</option></select></label>
          <label>{t('Irrigation')}<select value={irrigation} onChange={e => setIrrigation(e.target.value)}><option value="Drip irrigation">{t('Drip irrigation')}</option><option value="Sprinkler">{t('Sprinkler')}</option><option value="Flood irrigation">{t('Flood irrigation')}</option><option value="Rainfed">{t('Rainfed')}</option></select></label>
          <label>{t('Expected sowing date')}<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          {error && <p className="auth-message auth-error">{error}</p>}
          <button className="primary journey-submit" type="submit" disabled={busy}>{busy ? t('Creating plan…') : t('Generate Farming Plan')}<ArrowRight size={16} /></button>
        </form>
      </section>
      <section className="card journey-preview"><div className="journey-preview-head"><Sprout size={28} /><div><span>{t('Personalized guide')}</span><h2>{t(crop)} {t('cultivation')}</h2></div></div>
        {created ? <p className="success-note"><CheckCircle2 size={16} /> {t('Your farming plan is ready.')}</p> : <p className="muted">{t('A crop-, district- and irrigation-specific plan will be prepared.')}</p>}
        <div className="journey-stages">{stages.map((stage, index) => <div key={stage} className={index === 0 ? 'active' : ''}><span>{index + 1}</span><div><strong>{t(stage)}</strong><small>{index === 0 ? t('Start here') : t('Upcoming activity')}</small></div></div>)}</div>
      </section>
    </div></>
}


function ProgressPage({ t }: { t: (k: string) => string }) {
  const [plans, setPlans] = useState<PlanSummary[]>([])
  const [selected, setSelected] = useState('')
  const [stages, setStages] = useState<FarmingStageRecord[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    apiRequest<PlanSummary[]>('/farming/plans').then(rows => { setPlans(rows); if (rows[0]) setSelected(rows[0].id) }).catch(() => setPlans([])).finally(() => setLoading(false))
  }, [])
  useEffect(() => {
    if (!selected) return
    apiRequest<FarmingStageRecord[]>(`/farming/plans/${selected}/stages`).then(setStages).catch(() => setStages([]))
  }, [selected])
  const completed = stages.filter(stage => stage.status === 'completed').length
  const percent = stages.length ? Math.round(completed / stages.length * 100) : 0
  const translateTask = (task: string) => {
    const soilTest = task.match(/^Soil test for (.+) in (.+)$/)
    return soilTest ? `${t('Soil test for')} ${t(soilTest[1])} ${t('in')} ${t(soilTest[2])}` : t(task)
  }
  const updateStage = async (stage: FarmingStageRecord, status: 'pending' | 'in_progress' | 'completed') => {
    await apiRequest(`/farming/stages/${stage.id}`, { method: 'PATCH', body: JSON.stringify({ status, completion_date: status === 'completed' ? new Date().toISOString().slice(0, 10) : null }) })
    setStages(rows => rows.map(row => row.id === stage.id ? { ...row, status } : row))
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('Farming progress')}</p><h1>{t('progress')}</h1></div>{plans.length > 0 && <select className="period-select" value={selected} onChange={e => setSelected(e.target.value)}>{plans.map(plan => <option key={plan.id} value={plan.id}>{t(plan.crop)} • {t(plan.district)}</option>)}</select>}</div>
    {loading ? <section className="card progress-empty">{t('Loading progress…')}</section> : !plans.length ? <section className="card progress-empty"><Sprout size={30} /><h2>{t('No farming plan yet')}</h2><p>{t('Create a plan to start tracking cultivation.')}</p></section> :
    <><section className="card progress-summary"><div><span>{t('Overall progress')}</span><strong>{percent}%</strong></div><div className="progress-track"><span style={{ width: `${percent}%` }} /></div><small>{completed} {t('of')} {stages.length} {t('stages completed')}</small></section>
    <div className="stage-grid">{stages.map((stage, index) => <article className="card stage-card" key={stage.id}><div className={`stage-number ${stage.status}`}><span>{index + 1}</span></div><div className="stage-content"><div className="stage-head"><div><h3>{t(stage.name)}</h3><span className={`stage-status ${stage.status}`}>{t(stage.status.replace('_', ' '))}</span>    </div><select value={stage.status} onChange={e => updateStage(stage, e.target.value as 'pending' | 'in_progress' | 'completed')}><option value="pending">{t('Pending')}</option><option value="in_progress">{t('In progress')}</option><option value="completed">{t('Completed')}</option></select></div><p>{t(stage.description)}</p><ul>{stage.tasks?.slice(0,3).map((task: string) => <li key={task}>{translateTask(task)}</li>)}</ul></div></article>)}</div></>}</>
}


function DiaryPage({ t }: { t: (k: string) => string }) {
  const [entries, setEntries] = useState<DiaryRecord[]>([])
  const [title, setTitle] = useState('')
  const [activity, setActivity] = useState('Irrigation')
  const [notes, setNotes] = useState('')
  useEffect(() => { apiRequest<DiaryRecord[]>('/farming/diary').then(setEntries).catch(() => setEntries([])) }, [])
  const addEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim()) return
    const entry = await apiRequest<DiaryRecord>('/farming/diary', { method: 'POST', body: JSON.stringify({ entry_date: new Date().toISOString().slice(0, 10), activity_type: activity, title: title.trim(), notes, expense: 0 }) })
    setEntries(rows => [{ ...entry, activity_type: activity, notes, expense: 0 }, ...rows]); setTitle(''); setNotes('')
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('Daily farm records')}</p><h1>{t('diary')}</h1></div></div>
    <div className="diary-layout"><section className="card diary-form"><h2>{t('Add diary entry')}</h2><form onSubmit={addEntry}><label>{t('Activity')}<select value={activity} onChange={e => setActivity(e.target.value)}>{['Irrigation','Fertilizer','Crop observation','Pest observation','Expense','Harvest'].map(option => <option value={option} key={option}>{t(option)}</option>)}</select></label><label>{t('Title')}<input value={title} onChange={e => setTitle(e.target.value)} placeholder={t('e.g. Evening irrigation completed')} /></label><label>{t('Notes')}<textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder={t('Record observations and follow-up actions')} /></label><button className="primary" type="submit"><Plus size={16} />{t('Add Entry')}</button></form></section>
    <section className="card diary-timeline"><div className="card-head"><h2>{t('Recent activity')}</h2></div>{entries.length ? entries.map(entry => <article className="diary-entry" key={entry.id}><div className="diary-dot" /><div><span>{formatDate(entry.entry_date)} • {t(entry.activity_type)}</span><h3>{entry.title}</h3>{entry.notes && <p>{entry.notes}</p>}</div></article>) : <div className="progress-empty"><BookOpen size={28} /><p>{t('Your farming timeline will appear here.')}</p></div>}</section></div></>
}


function CropScanPage({ t }: { t: (k: string) => string }) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [result, setResult] = useState<AnalysisRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const choose = (chosen: File | undefined) => {
    if (!chosen) return
    setFile(chosen); setPreview(URL.createObjectURL(chosen)); setResult(null)
  }
  const analyze = async () => {
    if (!file) return
    setBusy(true); setError('')
    const form = new FormData(); form.append('photo', file); form.append('language', i18n.language)
    try { setResult(await apiRequest<AnalysisRecord>('/crop-analysis', { method: 'POST', body: form })) }
    catch (requestError) { setError(requestError instanceof Error ? t(requestError.message) : t('Unable to analyze the photograph.')) }
    finally { setBusy(false) }
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('AI crop health')}</p><h1>{t('scan')}</h1></div><span className="sample-pill">{t('AI image analysis')}</span></div>
    <div className="scan-layout"><section className="card scan-upload"><div className="scan-preview">{preview ? <img src={preview} alt={t('Crop preview')} /> : <><Camera size={38} /><strong>{t('Upload or capture a crop photograph')}</strong><span>{t('Leaf, stem, fruit, soil or whole plant')}</span></>} </div><label className="scan-file"><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={e => choose(e.target.files?.[0])} /><Camera size={17} />{t('Choose photograph')}</label><button className="primary" onClick={analyze} disabled={!file || busy}>{busy ? t('Analyzing…') : t('Analyze Crop')}<ArrowRight size={16} /></button>{error && <p className="auth-message auth-error">{error}</p>}</section>
    {result ? <section className="card analysis-report"><div className="analysis-head"><div className="bot-mark"><Bot size={22} /></div><div><span>{t('AI observation')}</span><h2>{t(result.possible_problem)}</h2></div><span className="confidence">{t(result.confidence_level)}</span></div><div className="analysis-grid"><div><span>{t('Crop identification')}</span><strong>{t(result.crop_identified)}</strong></div><div><span>{t('Observed issue')}</span><strong>{t(result.possible_problem)}</strong></div></div><div className="analysis-section"><h3>{t('Recommended next steps')}</h3><p>{t(result.recommended_actions)}</p></div><div className="analysis-section"><h3>{t('Follow-up monitoring')}</h3><p>{t(result.follow_up)}</p></div><p className="limitation"><strong>{t('Important:')}</strong> {t('This is an AI-assisted observation, not a definitive diagnosis. Verify any treatment with a qualified agricultural expert and approved local product labels.')}</p></section> : <section className="card analysis-empty"><Bot size={32} /><h2>{t('Analysis report will appear here')}</h2><p>{t('Upload a clear photograph for a cautious, uncertainty-aware assessment.')}</p></section>}</div></>
}


function ProductAdvisorPage({ t }: { t: (k: string) => string }) {
  const [products, setProducts] = useState<ProductRecord[]>([])
  const [savedProducts, setSavedProducts] = useState<ProductRecord[]>([])
  const [category, setCategory] = useState('All')
  const [budget, setBudget] = useState('10000')
  const [selected, setSelected] = useState<string[]>([])
  const [savedError, setSavedError] = useState('')
  useEffect(() => {
    Promise.all([
      apiRequest<ProductRecord[]>('/products'),
      apiRequest<ProductRecord[]>('/products/saved'),
    ]).then(([catalogue, saved]) => {
      setProducts(catalogue)
      setSavedProducts(saved)
    }).catch(requestError => setSavedError(requestError instanceof Error ? t(requestError.message) : t('Unable to load saved products.')))
  }, [t])
  const filtered = category === 'All' ? products : products.filter(product => product.category === category)
  const toggle = (id: string) => setSelected(rows => rows.includes(id) ? rows.filter(item => item !== id) : [...rows, id].slice(-3))
  const estimatedTotal = filtered.filter(product => selected.includes(product.id)).reduce((sum, product) => sum + product.estimated_price, 0)
  const toggleSaved = async (product: ProductRecord) => {
    setSavedError('')
    try {
      if (savedProducts.some(saved => saved.id === product.id)) {
        await apiRequest(`/products/${product.id}/save`, { method: 'DELETE' })
        setSavedProducts(rows => rows.filter(saved => saved.id !== product.id))
      } else {
        await apiRequest(`/products/${product.id}/save`, { method: 'POST' })
        setSavedProducts(rows => [product, ...rows])
      }
    } catch (requestError) {
      setSavedError(requestError instanceof Error ? t(requestError.message) : t('Unable to load saved products.'))
    }
  }
  return <><div className="page-heading"><div><p className="eyebrow">{t('Agricultural marketplace')}</p><h1>{t('products')}</h1></div><span className="sample-pill">{t('Demo catalogue · verify prices')}</span></div>
    {savedError && <p className="auth-message auth-error" role="alert">{savedError}</p>}
    <section className="card saved-products"><h2>{t('Saved Products')}</h2>{savedProducts.length ? <div>{savedProducts.map(product => <span key={product.id}>{t(product.name)}</span>)}</div> : <p>{t('No saved products yet.')}</p>}</section>
    <div className="product-tools"><label><span>{t('Category')}</span><select value={category} onChange={e => setCategory(e.target.value)}><option value="All">{t('All')}</option><option value="Agricultural Tools">{t('Agricultural Tools')}</option><option value="Crop Protection">{t('Crop Protection')}</option><option value="Seeds">{t('Seeds')}</option><option value="Irrigation Products">{t('Irrigation Products')}</option><option value="Fertilizers and Nutrients">{t('Fertilizers and Nutrients')}</option></select></label><label><span>{t('Budget (₹)')}</span><input type="number" value={budget} onChange={e => setBudget(e.target.value)} /></label><div className="budget-status"><span>{t('Budget remaining')}</span><strong>₹{Math.max(0, Number(budget) - estimatedTotal).toLocaleString('en-IN')}</strong></div></div>
    <div className="product-grid">{filtered.map(product => <article className="card product-card" key={product.id}><div className="product-visual"><ShoppingBag size={34} /><span>{t(product.category)}</span></div><div className="product-body"><div className="product-brand"><span>{product.brand}</span>{selected.includes(product.id) && <CheckCircle2 size={15} />}</div><h3>{t(product.name)}</h3><p>{t(product.purpose)}</p><div className="product-meta"><span><small>{t('Package')}</small>{t(product.package_size)}</span><span><small>{t('Suitable for')}</small>{t(product.suitable_crops)}</span></div><div className="product-price"><div><span>{t(product.is_estimated ? 'Estimated price' : 'Listed price')}</span><strong>₹{product.estimated_price.toLocaleString('en-IN')}</strong></div><small>{t(product.availability)}</small></div><div className="product-actions"><button className="secondary" onClick={() => toggle(product.id)}>{selected.includes(product.id) ? t('Selected') : t('Compare')}</button><button className="primary" onClick={() => void toggleSaved(product)}>{savedProducts.some(saved => saved.id === product.id) ? t('Remove saved product') : t('Save Product')}</button></div></div></article>)}</div>
    {filtered.length === 0 && <section className="card progress-empty"><ShoppingBag size={30} /><p>{t('No demo products match this filter.')}</p></section>}
  </>
}

export default App
