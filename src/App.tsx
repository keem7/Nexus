import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Bell, CalendarDays, Check, ChevronDown, Clock3, Heart, LayoutDashboard, LogOut, MapPin, Menu, MessageSquare, Search, Settings, Star, Users, BriefcaseBusiness, ShieldCheck, X, Sparkles, Plus, Copy, Trash2 } from 'lucide-react'

const API = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000')

type Business = { id: number; name: string; description: string; location: string; category: string; rating: number; review_count: number; verified: boolean; image: string; services?: Service[] }
type Service = { id: number; name: string; description: string; price: number; duration: number; business?: Business }
type Booking = { id: number; customer_name: string; business_name: string; service_name: string; price: number; scheduled_at: string; status: string }
type UserRole = 'customer' | 'business' | 'admin'
type AuthResult = { access_token: string; user: { id: number; name: string; role: UserRole } }
type UserProfile = { id: number; name: string; email: string; role: UserRole; phone: string | null; active: boolean }

async function api(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem('nexus_token')
  const res = await fetch(`${API}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers } })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: 'Request failed' }))
    throw new Error(body.detail || 'Request failed')
  }
  return res.json()
}

function saveSession(data: AuthResult) {
  localStorage.setItem('nexus_token', data.access_token)
  localStorage.setItem('nexus_role', data.user.role)
  localStorage.setItem('nexus_name', data.user.name)
  localStorage.setItem('nexus_id', String(data.user.id))
}

function clearSession() {
  for (const key of ['nexus_token', 'nexus_role', 'nexus_name', 'nexus_id']) {
    localStorage.removeItem(key)
  }
}

function homeForRole(role: string | null) {
  return role === 'admin' ? '/admin' : role === 'business' ? '/business' : '/account'
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <Link className="brand" to="/"><span className="brand-mark">N</span>{!compact && <span>NEXUS</span>}</Link>
}

function Header() {
  const [open, setOpen] = useState(false)
  const token = localStorage.getItem('nexus_token')
  const navigate = useNavigate()
  const logout = () => {
    clearSession()
    navigate('/login', { replace: true })
  }
  return <header className="topbar">
    <Brand />
    <button className="mobile-menu" aria-label="Open menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    <nav className={open ? 'nav open' : 'nav'}>
      <NavLink to="/explore">Explore</NavLink>
      <NavLink to="/businesses">Businesses</NavLink>
      <NavLink to="/categories">Categories</NavLink>
    </nav>
    <div className="header-actions">
      {token ? <>
        <button className="icon-button" aria-label="Notifications" onClick={() => window.location.href='/notifications'}><Bell size={18} /></button>
        <Link className="avatar" aria-label="Profile and settings" title="Profile and settings" to="/account/settings">{localStorage.getItem('nexus_name')?.[0] || 'N'}</Link>
        <button className="button outline header-logout" aria-label="Log out" onClick={logout}><LogOut size={16} /> Log out</button>
      </> : <>
        <Link className="button ghost" to="/login">Log in</Link>
        <Link className="button primary" to="/register">Get started</Link>
      </>}
    </div>
  </header>
}

function Shell({ children }: { children: React.ReactNode }) {
  return <><Header /><main>{children}</main></>
}

function Home() {
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [categories, setCategories] = useState<{ id: number; name: string; icon: string }[]>([])
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  useEffect(() => {
    Promise.all([api('/api/businesses'), api('/api/categories')]).then(([b, c]) => { setBusinesses(b); setCategories(c) })
  }, [])
  const submit = (e: FormEvent) => { e.preventDefault(); navigate(`/explore?q=${encodeURIComponent(query)}`) }
  return <Shell>
    <section className="hero-section">
      <div className="hero-copy">
        <p className="eyebrow">LOCAL SERVICES, EXPERTLY CONNECTED</p>
        <h1>Find the right help.<br /><span>Right when you need it.</span></h1>
        <p className="hero-lede">Compare trusted local businesses, view clear pricing, and book with confidence.</p>
        <form className="search-bar" onSubmit={submit}>
          <Search size={20} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="What can we help you find?" />
          <button className="button primary" type="submit">Search</button>
        </form>
        <div className="trust-line"><ShieldCheck size={16} /> Verified providers <span /> <Clock3 size={16} /> Instant booking requests</div>
      </div>
      <div className="hero-visual">
        <img src="https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1000&q=85" alt="A welcoming professional workspace" />
        <div className="floating-card">
          <div className="provider-row"><div className="mini-avatar">N</div><div><strong>Northline Wellness</strong><small>Physiotherapy</small></div><span className="verified"><Check size={12} /></span></div>
          <div className="availability"><span>Next available</span><strong>Today, 2:30 PM</strong></div>
        </div>
      </div>
    </section>
    <section className="section category-section">
      <div className="section-heading"><div><p className="eyebrow">BROWSE BY CATEGORY</p><h2>What do you need help with?</h2></div><Link className="text-link" to="/categories">View all <ArrowRight size={16} /></Link></div>
      <div className="category-grid">{categories.map((c, i) => <Link className="category-card" to={`/explore?category=${encodeURIComponent(c.name)}`} key={c.id}><span className={`category-icon tone-${i % 4}`}>{i === 0 ? <BriefcaseBusiness /> : i === 1 ? <Heart /> : i === 2 ? <Users /> : <CalendarDays />}</span><strong>{c.name}</strong><small>{[18, 24, 16, 21, 12][i] || 10} providers</small></Link>)}</div>
    </section>
    <section className="section">
      <div className="section-heading"><div><p className="eyebrow">TOP-RATED NEAR YOU</p><h2>Recommended providers</h2></div><Link className="text-link" to="/businesses">View directory <ArrowRight size={16} /></Link></div>
      <div className="provider-grid">{businesses.map(b => <BusinessCard business={b} key={b.id} />)}</div>
    </section>
  </Shell>
}

function BusinessCard({ business }: { business: Business }) {
  return <Link className="provider-card" to={`/business/${business.id}`}>
    <div className="provider-image"><img src={business.image || 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80'} alt="" /><button className="favorite" type="button" onClick={e => e.preventDefault()}><Heart size={17} /></button></div>
    <div className="provider-body"><div className="provider-meta"><span>{business.category}</span>{business.verified && <span className="verified-label"><Check size={11} /> Verified</span>}</div><h3>{business.name}</h3><p>{business.location}</p><div className="rating"><Star size={15} fill="currentColor" /><strong>{business.rating}</strong><span>({business.review_count} reviews)</span></div></div>
  </Link>
}

function Explore() {
  const params = new URLSearchParams(window.location.search)
  const [businesses, setBusinesses] = useState<Business[]>([])
  const [query, setQuery] = useState(params.get('q') || '')
  const [category, setCategory] = useState(params.get('category') || '')
  useEffect(() => { api(`/api/businesses?q=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}`).then(setBusinesses) }, [query, category])
  return <Shell><section className="page-section"><div className="page-heading"><p className="eyebrow">DISCOVER</p><h1>Explore services</h1></div><div className="filter-bar"><div className="filter-search"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search providers or services" /></div><select value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option><option>Home Services</option><option>Health & Wellness</option><option>Professional</option><option>Beauty</option></select><button className="filter-button"><MapPin size={17} /> Location <ChevronDown size={15} /></button></div><div className="results-label"><strong>{businesses.length} providers</strong><span>Sorted by recommended</span></div><div className="provider-grid">{businesses.map(b => <BusinessCard business={b} key={b.id} />)}</div></section></Shell>
}

function BusinessDirectory() {
  const [businesses, setBusinesses] = useState<Business[]>([])
  useEffect(() => { api('/api/businesses').then(setBusinesses) }, [])
  return <Shell><section className="page-section"><div className="page-heading"><p className="eyebrow">DIRECTORY</p><h1>Trusted local businesses</h1></div><div className="directory-list">{businesses.map(b => <div className="directory-row" key={b.id}><img src={b.image} alt="" /><div><span className="result-category">{b.category}</span><h3>{b.name}</h3><p>{b.description}</p></div><div className="directory-rating"><Star size={16} fill="currentColor" /><strong>{b.rating}</strong><small>{b.review_count} reviews</small></div><Link className="button outline" to={`/business/${b.id}`}>View profile</Link></div>)}</div></section></Shell>
}

function Categories() {
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([])
  useEffect(() => { api('/api/categories').then(setCategories) }, [])
  return <Shell><section className="page-section"><div className="page-heading"><p className="eyebrow">SERVICE CATEGORIES</p><h1>Browse by category</h1></div><div className="category-grid large">{categories.map((c, i) => <Link className="category-card" to={`/explore?category=${encodeURIComponent(c.name)}`} key={c.id}><span className={`category-icon tone-${i % 4}`}><BriefcaseBusiness /></span><strong>{c.name}</strong><small>Explore providers</small></Link>)}</div></section></Shell>
}

function BusinessDetail() {
  const { id } = useParams()
  const [business, setBusiness] = useState<Business | null>(null)
  const navigate = useNavigate()
  useEffect(() => { api(`/api/businesses/${id}`).then(setBusiness) }, [id])
  if (!business) return <Shell><div className="loading">Loading provider...</div></Shell>
  const book = (serviceId: number) => {
    if (!localStorage.getItem('nexus_token')) return navigate('/login')
    navigate(`/book/${id}/${serviceId}`)
  }
  return <Shell><section className="profile-page"><div className="profile-hero"><img src={business.image} alt="" /><div className="profile-overlay"></div><div className="profile-title"><span className="verified-label"><Check size={12} /> Verified provider</span><h1>{business.name}</h1><p><MapPin size={15} /> {business.location} <span>·</span> <Star size={15} fill="currentColor" /> {business.rating} ({business.review_count} reviews)</p></div></div><div className="profile-layout"><div><section className="profile-section"><p className="eyebrow">ABOUT</p><h2>What we do</h2><p className="body-copy">{business.description}</p></section><section className="profile-section"><p className="eyebrow">SERVICES</p><h2>Available services</h2><div className="service-list">{business.services?.map(service => <div className="service-row" key={service.id}><div><h3>{service.name}</h3><p>{service.description}</p><span><Clock3 size={14} /> {service.duration} min</span></div><div className="service-action\"><strong>${service.price}</strong><button className="button outline" onClick={() => book(service.id)}>Book</button></div></div>)}</div></section></div><aside className="booking-aside"><h3>Ready to get started?</h3><p>Choose a service to view availability and submit a request.</p><button className="button primary full" onClick={() => business.services?.[0] && book(business.services[0].id)}>View availability</button></aside></div></section></Shell>
}

function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState(mode === 'login' && import.meta.env.DEV ? 'maya@nexus.test' : '')
  const [password, setPassword] = useState(mode === 'login' && import.meta.env.DEV ? 'demo123' : '')
  const [role, setRole] = useState('customer')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const selectedRole = useRef(role)
  useEffect(() => { selectedRole.current = role }, [role])
  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) return
    const existing = document.querySelector('script[data-nexus-google]')
    const initialize = () => {
      const google = (window as unknown as { google?: { accounts?: { id?: { initialize: (config: object) => void; renderButton: (element: HTMLElement, config: object) => void } } } }).google
      const button = document.getElementById('google-sign-in')
      if (google?.accounts?.id && button) {
        google.accounts.id.initialize({
          client_id: clientId,
          callback: async (response: { credential: string }) => {
            setError('')
            try {
              const requestedRole = mode === 'register' ? selectedRole.current : 'customer'
              const data: AuthResult = await api('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential: response.credential, role: requestedRole }) })
              saveSession(data)
              navigate(homeForRole(data.user.role))
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Google sign-in failed')
            }
          },
        })
        google.accounts.id.renderButton(button, { theme: 'outline', size: 'large', shape: 'rectangular', width: 420, text: mode === 'login' ? 'signin_with' : 'signup_with' })
      }
    }
    if (existing) initialize()
    else {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.dataset.nexusGoogle = 'true'
      script.onload = initialize
      document.head.appendChild(script)
    }
  }, [mode, navigate])
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('')
    try {
      const data: AuthResult = await api(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify({ name, email, password, role }) })
      saveSession(data)
      navigate(homeForRole(data.user.role))
    } catch (err) { setError(err instanceof Error ? err.message : 'Authentication failed') }
  }
  return <div className="auth-page">
    <div className="auth-art">
      <Brand />
      <div><p className="eyebrow">WELCOME TO NEXUS</p><h1>Great service starts with the right connection.</h1></div>
      <small>Local expertise, thoughtfully organized.</small>
    </div>
    <div className="auth-panel">
      <div className="auth-box">
        <Brand />
        <p className="eyebrow">{mode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT'}</p>
        <h1>{mode === 'login' ? 'Welcome back' : 'Get started with NEXUS'}</h1>
        {error && <div className="form-error">{error}</div>}
        {mode === 'register' && <label>I am joining as
          <select value={role} onChange={e => setRole(e.target.value)}>
            <option value="customer">A customer</option>
            <option value="business">A service provider</option>
          </select>
        </label>}
        <div id="google-sign-in" className="google-sign-in"></div>
        {import.meta.env.VITE_GOOGLE_CLIENT_ID ? <div className="auth-divider"><span>or continue with email</span></div> : null}
        <form onSubmit={submit}>
          {mode === 'register' && <label>Full name<input value={name} onChange={e => setName(e.target.value)} required /></label>}
          <label>{mode === 'login' ? 'Email or username' : 'Email address'}
            <input type={mode === 'login' ? 'text' : 'email'} autoComplete={mode === 'login' ? 'username' : 'email'} value={email} onChange={e => setEmail(e.target.value)} required />
          </label>
          <label>Password<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={mode === 'register' ? 12 : 1} /></label>
          <button className="button primary full" type="submit">{mode === 'login' ? 'Log in' : 'Create account'}</button>
        </form>
        <p className="auth-switch">{mode === 'login' ? 'New to NEXUS?' : 'Already have an account?'} <Link to={mode === 'login' ? '/register' : '/login'}>{mode === 'login' ? 'Create account' : 'Log in'}</Link></p>
      </div>
    </div>
  </div>
}

function Protected({ role, children }: { role?: string; children: React.ReactNode }) {
  const token = localStorage.getItem('nexus_token')
  const actual = localStorage.getItem('nexus_role')
  if (!token || !['customer', 'business', 'admin'].includes(actual || '')) return <Navigate to="/login" replace />
  if (role && actual !== role) return <Navigate to={homeForRole(actual)} replace />
  return <>{children}</>
}

function DashboardLayout({ title, role, children }: { title: string; role: 'customer' | 'business' | 'admin'; children: React.ReactNode }) {
  const navigate = useNavigate()
  const items = role === 'admin'
    ? [{ label: 'Overview', icon: LayoutDashboard, to: '/admin' }, { label: 'Users', icon: Users, to: '/admin/users' }, { label: 'Businesses', icon: BriefcaseBusiness, to: '/admin/businesses' }, { label: 'Bookings', icon: CalendarDays, to: '/admin/bookings' }, { label: 'Intelligence', icon: Sparkles, to: '/intelligence' }, { label: 'Settings', icon: Settings, to: '/account/settings' }]
    : role === 'business'
    ? [{ label: 'Overview', icon: LayoutDashboard, to: '/business' }, { label: 'Bookings', icon: CalendarDays, to: '/business/bookings' }, { label: 'Messages', icon: MessageSquare, to: '/messages' }, { label: 'Intelligence', icon: Sparkles, to: '/intelligence' }, { label: 'Settings', icon: Settings, to: '/account/settings' }]
    : [{ label: 'Overview', icon: LayoutDashboard, to: '/account' }, { label: 'My bookings', icon: CalendarDays, to: '/account/bookings' }, { label: 'Favorites', icon: Heart, to: '/favorites' }, { label: 'Messages', icon: MessageSquare, to: '/messages' }, { label: 'Intelligence', icon: Sparkles, to: '/intelligence' }, { label: 'Settings', icon: Settings, to: '/account/settings' }]
  const logout = () => {
    clearSession()
    navigate('/login', { replace: true })
  }
  return <div className="dashboard-shell"><aside className="sidebar"><Brand /><nav>{items.map(item => <NavLink key={item.label} to={item.to} end={item.to === '/admin' || item.to === '/business' || item.to === '/account'}><item.icon size={18} /> {item.label}</NavLink>)}</nav><button className="logout" onClick={logout}><LogOut size={18} /> Log out</button></aside><main className="dashboard-main"><header className="dashboard-header"><div><p className="eyebrow">{role === 'admin' ? 'ADMINISTRATION' : role === 'business' ? 'BUSINESS WORKSPACE' : 'CUSTOMER ACCOUNT'}</p><h1>{title}</h1></div><div className="dashboard-actions"><button className="icon-button" aria-label="Notifications"><Bell size={18} /></button><Link className="avatar" aria-label="Profile and settings" title="Profile and settings" to="/account/settings">{localStorage.getItem('nexus_name')?.[0] || 'N'}</Link><button className="button outline header-logout" aria-label="Log out" onClick={logout}><LogOut size={16} /> Log out</button></div></header>{children}</main></div>
}

function Account() {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [notifications, setNotifications] = useState<{ id: number; title: string; body: string }[]>([])
  useEffect(() => { Promise.all([api('/api/bookings'), api('/api/notifications')]).then(([b, n]) => { setBookings(b); setNotifications(n) }) }, [])
  const firstName = localStorage.getItem('nexus_name')?.trim().split(/\s+/)[0] || 'there'
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return <DashboardLayout title={`${greeting}, ${firstName}`} role="customer"><div className="dashboard-grid"><section className="panel upcoming"><div className="panel-heading"><h2>Upcoming bookings</h2><Link to="/account/bookings">View all</Link></div>{bookings.length ? bookings.map(b => <div className="booking-row" key={b.id}><div className="date-tile"><strong>{new Date(b.scheduled_at).getDate()}</strong><span>{new Date(b.scheduled_at).toLocaleString('en', { month: 'short' })}</span></div><div><strong>{b.service_name}</strong><p>{b.business_name}</p></div><span className={`status ${b.status.toLowerCase().replace(' ', '-')}`}>{b.status}</span></div>) : <div className="empty-state"><CalendarDays /><h3>No bookings yet</h3><p>When you book a service, it will appear here.</p><Link className="button primary" to="/explore">Explore services</Link></div>}</section><section className="panel activity"><div className="panel-heading"><h2>Recent activity</h2></div>{notifications.slice(0, 4).map(n => <div className="activity-row" key={n.id}><span className="activity-dot"></span><div><strong>{n.title}</strong><p>{n.body}</p></div></div>)}{notifications.length === 0 && <p className="muted">No recent updates</p>}</section></div></DashboardLayout>
}

function BookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([])
  useEffect(() => { api('/api/bookings').then(setBookings) }, [])
  const cancel = async (id: number) => { await api(`/api/bookings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'Cancelled' }) }); setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'Cancelled' } : b)) }
  return <DashboardLayout title="My bookings" role="customer"><div className="table-panel"><table><thead><tr><th>Service</th><th>Provider</th><th>Date & time</th><th>Status</th><th></th></tr></thead><tbody>{bookings.map(b => <tr key={b.id}><td><strong>{b.service_name}</strong><small>${b.price}</small></td><td>{b.business_name}</td><td>{new Date(b.scheduled_at).toLocaleString()}</td><td><span className={`status ${b.status.toLowerCase()}`}>{b.status}</span></td><td>{b.status !== 'Cancelled' && b.status !== 'Completed' && <button className="text-danger" onClick={() => cancel(b.id)}>Cancel</button>}</td></tr>)}</tbody></table>{bookings.length === 0 && <div className="empty-state compact"><p>No bookings found.</p></div>}</div></DashboardLayout>
}

function BusinessDashboard() {
  const [bookings, setBookings] = useState<Booking[]>([])
  useEffect(() => { api('/api/bookings').then(setBookings) }, [])
  const update = async (id: number, status: string) => { await api(`/api/bookings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); setBookings(prev => prev.map(b => b.id === id ? { ...b, status } : b)) }
  return <Protected role="business"><DashboardLayout title="Operations overview" role="business"><div className="metric-row"><div><span>Today's bookings</span><strong>{bookings.filter(b => new Date(b.scheduled_at).toDateString() === new Date().toDateString()).length}</strong></div><div><span>Upcoming</span><strong>{bookings.filter(b => b.status !== 'Cancelled' && b.status !== 'Completed').length}</strong></div><div><span>Completed</span><strong>{bookings.filter(b => b.status === 'Completed').length}</strong></div></div><div className="table-panel"><div className="panel-heading"><h2>Incoming bookings</h2></div><table><thead><tr><th>Customer</th><th>Service</th><th>Scheduled</th><th>Status</th><th>Actions</th></tr></thead><tbody>{bookings.map(b => <tr key={b.id}><td><strong>{b.customer_name}</strong></td><td>{b.service_name}</td><td>{new Date(b.scheduled_at).toLocaleString()}</td><td><span className={`status ${b.status.toLowerCase()}`}>{b.status}</span></td><td><div className="row-actions">{b.status === 'Pending' && <><button className="small-button" onClick={() => update(b.id, 'Accepted')}>Accept</button><button className="small-button muted-button" onClick={() => update(b.id, 'Rejected')}>Decline</button></>}{b.status === 'Accepted' && <button className="small-button" onClick={() => update(b.id, 'In Progress')}>Start</button>}{b.status === 'In Progress' && <button className="small-button" onClick={() => update(b.id, 'Completed')}>Complete</button>}</div></td></tr>)}</tbody></table>{!bookings.length && <div className="empty-state compact"><p>No incoming requests.</p></div>}</div></DashboardLayout></Protected>
}

function AdminDashboard() {
  const [stats, setStats] = useState<Record<string, number>>({})
  useEffect(() => { api('/api/admin/stats').then(setStats) }, [])
  return <Protected role="admin"><DashboardLayout title="Platform overview" role="admin"><div className="metric-row"><div><span>Total customers</span><strong>{stats.customers || 0}</strong></div><div><span>Businesses</span><strong>{stats.businesses || 0}</strong></div><div><span>Verified</span><strong>{stats.verified || 0}</strong></div><div><span>Active bookings</span><strong>{stats.active_bookings || 0}</strong></div></div><div className="dashboard-grid"><section className="panel"><div className="panel-heading"><h2>Verification queue</h2><span className="count-badge">{stats.pending_verifications || 0}</span></div><div className="verification-row"><div className="provider-mark">H</div><div><strong>Harbor Dental Studio</strong><p>Submitted 18 minutes ago</p></div><div className="row-actions"><button className="small-button">Approve</button><button className="small-button muted-button">Review</button></div></div></section><section className="panel"><div className="panel-heading"><h2>Platform health</h2></div><div className="health-row"><span><i className="health-good"></i> API</span><strong>Operational</strong></div><div className="health-row"><span><i className="health-good"></i> Database</span><strong>Operational</strong></div></section></div></DashboardLayout></Protected>
}

function BookingPage() {
  const { businessId, serviceId } = useParams()
  const [business, setBusiness] = useState<Business | null>(null)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('10:00')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  useEffect(() => { api(`/api/businesses/${businessId}`).then(setBusiness) }, [businessId])
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('')
    try { await api('/api/bookings', { method: 'POST', body: JSON.stringify({ business_id: Number(businessId), service_id: Number(serviceId), scheduled_at: new Date(`${date}T${time}:00`).toISOString(), notes }) }); navigate('/account/bookings') } catch (err) { setError(err instanceof Error ? err.message : 'Could not create booking') }
  }
  const service = business?.services?.find(s => s.id === Number(serviceId))
  return <Shell><section className="booking-page"><div className="booking-form"><Link className="back-link" to={`/business/${businessId}`}>← Back to provider</Link><p className="eyebrow">REQUEST A BOOKING</p><h1>Choose a time</h1>{error && <div className="form-error">{error}</div>}<form onSubmit={submit}><label>Select date<input type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={e => setDate(e.target.value)} required /></label><fieldset><legend>Available times</legend><div className="time-grid">{['09:00','10:30','12:00','14:30','16:00','17:30'].map(t => <button type="button" className={time === t ? 'selected' : ''} onClick={() => setTime(t)} key={t}>{new Date(`2026-01-01T${t}`).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}</button>)}</div></fieldset><label>Anything the provider should know?<textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Share relevant details or preferences..." /></label><button className="button primary full" type="submit">Submit booking request</button></form></div><aside className="booking-summary"><p className="eyebrow">YOUR BOOKING</p><h2>{business?.name}</h2><div className="summary-row"><span>{service?.name}</span><strong>${service?.price}</strong></div><div className="summary-row"><span>Duration</span><strong>{service?.duration} min</strong></div><div className="summary-total"><span>Estimated total</span><strong>${service?.price}</strong></div></aside></section></Shell>
}

function Messages() {
  const [messages, setMessages] = useState<{ id: number; sender_id: number; recipient_id: number; body: string }[]>([])
  const [body, setBody] = useState('')
  useEffect(() => { api('/api/messages').then(setMessages) }, [])
  const send = async (e: FormEvent) => { e.preventDefault(); if (!body.trim()) return; const recipientId = messages.find(m => m.sender_id !== Number(localStorage.getItem('nexus_id')))?.sender_id || 2; const sent = await api('/api/messages', { method: 'POST', body: JSON.stringify({ recipient_id: recipientId, body }) }); setMessages(prev => [sent, ...prev]); setBody('') }
  return <DashboardLayout title="Messages" role={(localStorage.getItem('nexus_role') as UserRole) || 'customer'}><div className="messages-layout"><aside className="conversation-list"><h2>Conversations</h2><button className="conversation active"><div className="provider-mark">N</div><div><strong>Northline Wellness</strong><p>Thanks, we'll see you then.</p></div><small>10:42</small></button></aside><section className="chat-panel"><header><div className="provider-mark">N</div><div><strong>Northline Wellness</strong><p>Usually replies within 1 hour</p></div></header><div className="chat-messages">{messages.map(m => <div key={m.id} className={m.sender_id === 2 ? 'bubble sent' : 'bubble'}>{m.body}</div>)}</div><form className="chat-input" onSubmit={send}><input value={body} onChange={e => setBody(e.target.value)} placeholder="Write a message..." /><button className="button primary" type="submit">Send</button></form></section></div></DashboardLayout>
}

type AIConversation = { id: number; title: string; updated_at: string }
type AIMessage = { id?: number; role: 'user' | 'assistant'; content: string }

function Intelligence() {
  const [conversations, setConversations] = useState<AIConversation[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [messages, setMessages] = useState<AIMessage[]>([])
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const role = localStorage.getItem('nexus_role') || 'customer'

  useEffect(() => {
    api('/api/ai/conversations').then(async (rows: AIConversation[]) => {
      setConversations(rows)
      if (rows[0]) {
        setActiveId(rows[0].id)
        setMessages(await api(`/api/ai/conversations/${rows[0].id}/messages`))
      }
    }).catch(err => setError(err instanceof Error ? err.message : 'Unable to load conversations'))
  }, [])

  const openConversation = async (id: number) => {
    setActiveId(id)
    setError('')
    try { setMessages(await api(`/api/ai/conversations/${id}/messages`)) } catch (err) { setError(err instanceof Error ? err.message : 'Unable to load conversation') }
  }

  const newConversation = () => { setActiveId(null); setMessages([]); setError(''); setBody('') }

  const deleteConversation = async (id: number) => {
    try {
      await api(`/api/ai/conversations/${id}`, { method: 'DELETE' })
      const remaining = conversations.filter(c => c.id !== id)
      setConversations(remaining)
      if (activeId === id) { setActiveId(null); setMessages([]) }
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to delete conversation') }
  }

  const send = async (text: string) => {
    const message = text.trim()
    if (!message || loading) return
    setLoading(true); setError('')
    setMessages(prev => [...prev, { role: 'user', content: message }])
    setBody('')
    try {
      const response = await api('/api/ai/chat', { method: 'POST', body: JSON.stringify({ conversation_id: activeId, message }) })
      setActiveId(response.conversation_id)
      setMessages(prev => [...prev, response.message])
      const rows = await api('/api/ai/conversations')
      setConversations(rows)
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to complete the request') } finally { setLoading(false) }
  }

  const suggestions = role === 'business'
    ? ['Summarize my latest booking performance', 'Which of my services are most popular?', 'Help me draft a response to a customer']
    : role === 'admin'
    ? ['Summarize current platform activity', 'How is customer growth progressing?', 'Which verification requests need attention?']
    : ['Find a service for a busy week', 'What can I book for back pain?', 'Explain my upcoming bookings']

  return <DashboardLayout title="Nexus Intelligence" role={role as 'customer' | 'business' | 'admin'}>
    <div className="intelligence-layout">
      <aside className="ai-sidebar">
        <button className="button primary full" onClick={newConversation}><Plus size={16} /> New conversation</button>
        <div className="ai-conversation-list">
          <span className="ai-list-label">RECENT</span>
          {conversations.map(conversation => <div className={activeId === conversation.id ? 'ai-conversation active' : 'ai-conversation'} key={conversation.id}>
            <button className="ai-conversation-open" onClick={() => openConversation(conversation.id)}>{conversation.title}</button>
            <button className="ai-delete" aria-label="Delete conversation" onClick={() => deleteConversation(conversation.id)}><Trash2 size={14} /></button>
          </div>)}
          {conversations.length === 0 && <p className="ai-empty">No saved conversations</p>}
        </div>
      </aside>
      <section className="ai-chat">
        {error && <div className="ai-error">{error}</div>}
        {messages.length === 0 ? <div className="ai-welcome">
          <div className="ai-mark"><Sparkles size={22} /></div>
          <p className="eyebrow">NEXUS INTELLIGENCE</p>
          <h2>{role === 'business' ? 'How can I help run your business?' : role === 'admin' ? 'What would you like to understand?' : 'How can I help you today?'}</h2>
          <div className="suggestions">{suggestions.map(suggestion => <button key={suggestion} onClick={() => send(suggestion)}><span>{suggestion}</span><ArrowRight size={15} /></button>)}</div>
        </div> : <div className="ai-messages">{messages.map((message, index) => <div className={`ai-message ${message.role}`} key={index}>
          {message.role === 'assistant' && <div className="ai-message-mark"><Sparkles size={14} /></div>}
          <div className="ai-message-content"><p>{message.content}</p>{message.role === 'assistant' && <button className="copy-response" onClick={() => navigator.clipboard.writeText(message.content)}><Copy size={14} /> Copy</button>}</div>
        </div>)}
        {loading && <div className="ai-message assistant"><div className="ai-message-mark"><Sparkles size={14} /></div><div className="typing"><i /><i /><i /></div></div>}
        </div>}
        <form className="ai-input" onSubmit={e => { e.preventDefault(); send(body) }}>
          <input value={body} onChange={e => setBody(e.target.value)} placeholder="Ask Nexus Intelligence..." disabled={loading} />
          <button className="ai-send" type="submit" disabled={loading || !body.trim()}><ArrowRight size={18} /></button>
        </form>
      </section>
    </div>
  </DashboardLayout>
}

function Placeholder({ title }: { title: string }) {
  return <DashboardLayout title={title} role={(localStorage.getItem('nexus_role') as UserRole) || 'customer'}><div className="table-panel"><div className="empty-state"><h3>{title}</h3><p>This workspace is connected to the NEXUS account API.</p></div></div></DashboardLayout>
}

function AccountSettings() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const role = (localStorage.getItem('nexus_role') as UserRole) || 'customer'

  useEffect(() => {
    api('/api/me').then((user: UserProfile) => {
      setProfile(user)
      setName(user.name)
      setPhone(user.phone || '')
    }).catch(err => setError(err instanceof Error ? err.message : 'Unable to load your profile')).finally(() => setLoading(false))
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setSaved(false)
    try {
      const updated: UserProfile = await api('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ name, phone }),
      })
      setProfile(updated)
      setName(updated.name)
      setPhone(updated.phone || '')
      localStorage.setItem('nexus_name', updated.name)
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your profile')
    }
  }

  return <DashboardLayout title="Profile & settings" role={role}>
    <section className="profile-settings panel">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h2>Personal information</h2>
      {loading && <p className="muted" role="status">Loading your profile...</p>}
      {error && <div className="form-error">{error}</div>}
      {saved && <p className="save-confirmation" role="status">Your profile was saved.</p>}
      <form onSubmit={submit}>
        <label>Full name
          <input value={name} onChange={e => setName(e.target.value)} maxLength={100} required />
        </label>
        <label>Email address
          <input value={profile?.email || ''} readOnly aria-describedby="email-help" />
        </label>
        <small id="email-help" className="muted">Contact support if you need to change your email address.</small>
        <label>Phone number
          <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={40} autoComplete="tel" />
        </label>
        <button className="button primary" type="submit" disabled={!profile || loading}>Save changes</button>
      </form>
    </section>
  </DashboardLayout>
}

function Favorites() {
  const [favorites, setFavorites] = useState<Business[]>([])
  useEffect(() => { api('/api/favorites').then(setFavorites) }, [])
  return <DashboardLayout title="Favorites" role="customer"><div className="provider-grid">{favorites.map(b => <BusinessCard business={b} key={b.id} />)}{favorites.length === 0 && <div className="table-panel"><div className="empty-state"><Heart /><h3>No favorites yet</h3><p>Save providers to find them quickly.</p></div></div>}</div></DashboardLayout>
}

function App() {
  return <BrowserRouter><Routes>
    <Route path="/" element={<Home />} />
    <Route path="/explore" element={<Explore />} />
    <Route path="/businesses" element={<BusinessDirectory />} />
    <Route path="/categories" element={<Categories />} />
    <Route path="/business/:id" element={<BusinessDetail />} />
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/register" element={<AuthPage mode="register" />} />
    <Route path="/book/:businessId/:serviceId" element={<Protected><BookingPage /></Protected>} />
    <Route path="/account" element={<Protected role="customer"><Account /></Protected>} />
    <Route path="/account/bookings" element={<Protected role="customer"><BookingsPage /></Protected>} />
    <Route path="/account/settings" element={<Protected><AccountSettings /></Protected>} />
    <Route path="/favorites" element={<Protected role="customer"><Favorites /></Protected>} />
    <Route path="/messages" element={<Protected><Messages /></Protected>} />
    <Route path="/intelligence" element={<Protected><Intelligence /></Protected>} />
    <Route path="/notifications" element={<Protected><Placeholder title="Notifications" /></Protected>} />
    <Route path="/business" element={<BusinessDashboard />} />
    <Route path="/business/bookings" element={<BusinessDashboard />} />
    <Route path="/admin" element={<AdminDashboard />} />
    <Route path="/admin/users" element={<Protected role="admin"><DashboardLayout title="Users" role="admin"><div className="table-panel"><div className="empty-state"><Users /><h3>User management</h3><p>Connected to role-based API permissions.</p></div></div></DashboardLayout></Protected>} />
    <Route path="/admin/businesses" element={<Protected role="admin"><DashboardLayout title="Businesses" role="admin"><div className="table-panel"><div className="empty-state"><BriefcaseBusiness /><h3>Business management</h3><p>Review and verify providers in this workspace.</p></div></div></DashboardLayout></Protected>} />
    <Route path="/admin/bookings" element={<Protected role="admin"><DashboardLayout title="Bookings" role="admin"><div className="table-panel"><div className="empty-state"><CalendarDays /><h3>Booking oversight</h3><p>Monitor platform booking activity.</p></div></div></DashboardLayout></Protected>} />
  </Routes></BrowserRouter>
}

export default App
