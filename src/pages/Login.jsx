
import { useEffect, useState } from 'react'
import {
  Library,
  Zap,
  House,
  Wallet,
  TrendingUp,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowLeft,
  LoaderCircle
} from 'lucide-react'

import {
  loginAccount,
  logoutAccount,
  registerAccount,
  registerAdministratorAccount,
  resetAccountPassword,
  refreshAccountVerification,
  resendVerificationEmail
} from '../services/auth'

import {
  verifyUserSession,
  registerFirebaseAccount,
  checkRegistrationEmail,
  setupFirstAdministrator,
  checkAdministratorExists
} from '../services/api'

const EMPTY_PROFILE = {
  fullName: '',
  email: '',
  address: '',
  contactNumber: '',
  department: '',
  position: ''
}

const MEMBER_NAVY = '#1b2a3a'
const OFFICER_RED = '#a52a2a'

const SECTIONS = [
  {
    name: 'Regular',
    Icon: Library,
    color: '#2f6fd0',
    tint: '#eef4fd',
    ring: 'rgba(47, 111, 208, 0.18)',
    description: 'Handles Regular loans and member accounts.'
  },
  {
    name: 'Short Term',
    Icon: Zap,
    color: '#f5a623',
    tint: '#fff6e7',
    ring: 'rgba(245, 166, 35, 0.22)',
    description: 'Handles Short Term and Commodity for Job Orders.'
  },
  {
    name: 'Commodity',
    Icon: House,
    color: '#2e9e6b',
    tint: '#eaf7f0',
    ring: 'rgba(46, 158, 107, 0.18)',
    description: 'Handles Commodity loans and item requests.'
  },
  {
    name: 'Treasurer',
    Icon: Wallet,
    color: '#b8860b',
    tint: '#fbf5e5',
    ring: 'rgba(184, 134, 11, 0.20)',
    description: 'Manages payments, collections and funds.'
  },
  {
    name: 'Chairperson',
    Icon: TrendingUp,
    color: '#a52a2a',
    tint: '#fbeeee',
    ring: 'rgba(165, 42, 42, 0.18)',
    description: 'Oversees approvals and cooperative reports.'
  }
]

function Login() {
  const [mode, setMode] = useState(
    sessionStorage.getItem('adminSetupMode') === 'true'
      ? 'adminVerify'
      : 'login'
  )

  const [activeTab, setActiveTab] = useState('member')
  const [selectedSectionName, setSelectedSectionName] = useState('Short Term')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [setupSecret, setSetupSecret] = useState('')
  const [profile, setProfile] = useState(EMPTY_PROFILE)

  const [showMemberPassword, setShowMemberPassword] = useState(false)
  const [showOfficerPassword, setShowOfficerPassword] = useState(false)
  const [showOtherPassword, setShowOtherPassword] = useState(false)

  const [fieldErrors, setFieldErrors] = useState({})

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [administratorExists, setAdministratorExists] = useState(null)

  const selectedSection =
    SECTIONS.find(item => item.name === selectedSectionName) || SECTIONS[1]

  // Login notices disappear after five seconds.
  useEffect(() => {
    if (!error && !success) return

    const timer = setTimeout(() => {
      setError('')
      setSuccess('')
    }, 5000)

    return () => clearTimeout(timer)
  }, [error, success])

  useEffect(() => {
    let active = true

    async function checkSetupStatus() {
      try {
        const exists = await checkAdministratorExists()
        if (active) setAdministratorExists(exists)
      } catch (err) {
        console.error('Administrator status check failed:', err)
        if (active) setAdministratorExists(true)
      }
    }

    checkSetupStatus()

    return () => {
      active = false
    }
  }, [])

  function changeMode(newMode) {
    setMode(newMode)
    setError('')
    setSuccess('')
    setFieldErrors({})
    setPassword('')
    setConfirmPassword('')
    setProfile(EMPTY_PROFILE)
    setEmail('')
    setShowOtherPassword(false)
  }

  function switchTab(tab) {
    if (tab === activeTab) return

    setActiveTab(tab)
    setError('')
    setSuccess('')
    setFieldErrors({})
    setEmail('')
    setPassword('')
    setShowMemberPassword(false)
    setShowOfficerPassword(false)
  }

  function selectSection(name) {
    if (name === selectedSectionName) return

    setSelectedSectionName(name)
    setError('')
    setSuccess('')
    setFieldErrors({})
  }

  function clearFieldError(key) {
    setFieldErrors(previous => {
      if (!previous[key]) return previous

      const next = { ...previous }
      delete next[key]
      return next
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      const cleanEmail = (
        mode === 'register' ? profile.email : email
      ).trim().toLowerCase()

      if (mode === 'login') {
        const nextErrors = {}

        if (!email.trim()) {
          nextErrors.identifier =
            activeTab === 'member'
              ? 'Username is required.'
              : 'Email or username is required.'
        }

        if (!password) {
          nextErrors.password = 'Password is required.'
        }

        if (Object.keys(nextErrors).length) {
          setFieldErrors(nextErrors)
          return
        }

        setFieldErrors({})
        sessionStorage.removeItem('adminSetupMode')

        if (activeTab === 'officer') {
          // Keep the chosen section available to the current officer auth flow.
          sessionStorage.setItem('officerSection', selectedSectionName)
        } else {
          sessionStorage.removeItem('officerSection')
        }

        await loginAccount(
          cleanEmail,
          password,
          activeTab === 'officer' ? selectedSectionName : undefined
        )
        await verifyUserSession()
      }

      if (mode === 'register') {
        const cleanProfile = {
          fullName: profile.fullName.trim(),
          email: cleanEmail,
          address: profile.address.trim(),
          contactNumber: profile.contactNumber.trim(),
          department: profile.department.trim(),
          position: profile.position.trim(),
          employeeType: 'Regular Teacher'
        }

        const missing = [
          ['fullName', 'Full Name'],
          ['email', 'Email'],
          ['address', 'Address'],
          ['contactNumber', 'Contact Number'],
          ['department', 'Department'],
          ['position', 'Position']
        ].filter(([key]) => !cleanProfile[key])

        if (missing.length) {
          throw new Error(
            `Please complete: ${missing.map(item => item[1]).join(', ')}.`
          )
        }

        if (password.length < 6) {
          throw new Error('Password must contain at least 6 characters.')
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.')
        }

        // IMPORTANT: Check Google Sheets before creating Firebase account.
        const availability = await checkRegistrationEmail(cleanEmail)

        if (!availability.available) {
          throw new Error(
            availability.message || 'This email is already registered.'
          )
        }

        // Create Firebase account only after the backend approves the email.
        await registerAccount(cleanEmail, password)

        try {
          await registerFirebaseAccount(cleanProfile)
          await logoutAccount()

          setPassword('')
          setConfirmPassword('')
          setProfile(EMPTY_PROFILE)
          setMode('login')

          setSuccess(
            availability.walkIn
              ? 'Account created and linked to your walk-in registration. You can now sign in if your registration has been approved.'
              : 'Registration submitted successfully. Your account is waiting for administrator approval.'
          )
        } catch (registrationError) {
          await logoutAccount().catch(() => {})
          throw new Error(
            `${registrationError.message} Your Firebase account may have been created, but the employee record was not saved. Contact the administrator before trying again.`,
            { cause: registrationError }
          )
        }
      }

      if (mode === 'forgot') {
        if (!cleanEmail) {
          setFieldErrors({ identifier: 'Email is required.' })
          return
        }

        setFieldErrors({})
        await resetAccountPassword(cleanEmail)
        setMode('login')
        setSuccess('Password reset instructions have been sent to your email.')
      }

      if (mode === 'adminSetup') {
        const exists = await checkAdministratorExists()

        if (exists) {
          setAdministratorExists(true)
          setMode('login')
          throw new Error(
            'An Administrator account already exists. First-time setup is no longer available.'
          )
        }

        if (password.length < 6) {
          throw new Error('Password must contain at least 6 characters.')
        }

        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.')
        }

        if (!setupSecret.trim()) {
          throw new Error('Enter the one-time setup password.')
        }

        sessionStorage.setItem('adminSetupMode', 'true')

        try {
          await registerAdministratorAccount(cleanEmail, password)

          setMode('adminVerify')
          setPassword('')
          setConfirmPassword('')
          setSuccess(
            'Administrator account created in Firebase. Check your email and verify your email address before continuing.'
          )
        } catch (registrationError) {
          sessionStorage.removeItem('adminSetupMode')
          await logoutAccount().catch(() => {})
          throw new Error(registrationError.message, { cause: registrationError })
        }
      }
    } catch (err) {
      const messages = {
        'auth/invalid-credential': 'Incorrect email or password.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/too-many-requests': 'Too many attempts. Try again later.',
        'auth/network-request-failed': 'Network connection failed.',
        'auth/email-already-in-use': 'This email already has an account.',
        'auth/weak-password': 'Password must contain at least 6 characters.'
      }

      setError(messages[err.code] || err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCompleteAdminSetup() {
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      if (!setupSecret.trim()) {
        throw new Error('Enter the one-time setup password.')
      }

      const verified = await refreshAccountVerification()

      if (!verified) {
        throw new Error(
          'Your email is not verified yet. Open the verification email first.'
        )
      }

      await setupFirstAdministrator(setupSecret.trim())

      sessionStorage.removeItem('adminSetupMode')
      await logoutAccount()

      setAdministratorExists(true)
      setMode('login')
      setPassword('')
      setConfirmPassword('')
      setSetupSecret('')
      setFieldErrors({})

      setSuccess(
        'First Administrator successfully created. You can now sign in using your Administrator email and password.'
      )
    } catch (err) {
      setError(err.message || 'Administrator setup failed.')
    } finally {
      setLoading(false)
    }
  }

  async function handleResendVerification() {
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      await resendVerificationEmail()
      setSuccess('A new verification email has been sent.')
    } catch (err) {
      setError(err.message || 'Unable to send verification email.')
    } finally {
      setLoading(false)
    }
  }

  const activeAccentStyle =
    activeTab === 'officer'
      ? {
          '--accent': selectedSection.color,
          '--accent-ring': selectedSection.ring,
          '--accent-tint': selectedSection.tint
        }
      : {
          '--accent': MEMBER_NAVY,
          '--accent-ring': 'rgba(27, 42, 58, 0.16)',
          '--accent-tint': '#eef1f5'
        }

  const SectionIcon = selectedSection.Icon

  return (
    <div className="login-page">
      <div className="login-card">
        {mode === 'adminVerify' ? (
          <div className="login-stack">
            <div className="login-card-heading">
              <div
                className="login-heading-icon"
                style={{ background: '#fbeeee', color: OFFICER_RED }}
              >
                <ShieldCheck size={26} />
              </div>
              <h1>Verify Administrator Email</h1>
            </div>

            <div className="login-notice info">
              Open the verification email sent to your Administrator email
              address. After verifying it, return here and enter your one-time
              setup password.
            </div>

            <LoginField
              label="One-time Setup Password"
              type="password"
              value={setupSecret}
              onChange={setSetupSecret}
              placeholder="Enter setup password"
              showToggle
              visible={showOtherPassword}
              onToggle={() => setShowOtherPassword(value => !value)}
            />

            <Notices error={error} success={success} />

            <button
              type="button"
              onClick={handleCompleteAdminSetup}
              disabled={loading}
              className="login-primary"
              style={{ '--accent': OFFICER_RED }}
            >
              {loading && <LoaderCircle className="login-spin" size={16} />}
              {loading ? 'Checking...' : 'Complete Administrator Setup'}
            </button>

            <button
              type="button"
              onClick={handleResendVerification}
              disabled={loading}
              className="login-text-button"
              style={{ color: OFFICER_RED }}
            >
              Resend Verification Email
            </button>

            <button
              type="button"
              onClick={async () => {
                sessionStorage.removeItem('adminSetupMode')
                await logoutAccount()
                changeMode('login')
              }}
              className="login-back"
            >
              <ArrowLeft size={15} /> Cancel Setup
            </button>
          </div>
        ) : mode === 'login' ? (
          <>
            <div className="login-tabs" role="tablist" aria-label="Login type">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'member'}
                className={`login-tab member${activeTab === 'member' ? ' active' : ''}`}
                onClick={() => switchTab('member')}
              >
                Member Login
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'officer'}
                className={`login-tab officer${activeTab === 'officer' ? ' active' : ''}`}
                onClick={() => switchTab('officer')}
              >
                Officer Login
              </button>
            </div>

            {activeTab === 'member' ? (
              <form onSubmit={handleSubmit} className="login-form" style={activeAccentStyle}>
                <LoginField
                  label="Username"
                  value={email}
                  onChange={value => {
                    setEmail(value)
                    clearFieldError('identifier')
                  }}
                  placeholder="e.g. sksu@1234"
                  autoComplete="username"
                  error={fieldErrors.identifier}
                />

                <div>
                  <LoginField
                    label="Password"
                    type="password"
                    value={password}
                    onChange={value => {
                      setPassword(value)
                      clearFieldError('password')
                    }}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    showToggle
                    visible={showMemberPassword}
                    onToggle={() => setShowMemberPassword(value => !value)}
                    error={fieldErrors.password}
                  />

                  <button
                    type="button"
                    onClick={() => changeMode('forgot')}
                    className="login-forgot"
                  >
                    Forgot Password?
                  </button>
                </div>

                <Notices error={error} success={success} />

                <button type="submit" disabled={loading} className="login-primary">
                  {loading && <LoaderCircle className="login-spin" size={16} />}
                  {loading ? 'Signing in...' : 'Sign in as Member'}
                </button>

                <p className="login-helper">
                  Use your cooperative username to log in.
                </p>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="login-form" style={activeAccentStyle}>
                <div>
                  <p className="login-section-label">Select your section</p>

                  <div className="section-grid" role="group" aria-label="Officer section">
                    {SECTIONS.map(section => {
                      const TileIcon = section.Icon
                      const isSelected = section.name === selectedSectionName

                      return (
                        <button
                          key={section.name}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => selectSection(section.name)}
                          className={`section-tile${isSelected ? ' selected' : ''}`}
                          style={{
                            '--tile-accent': section.color,
                            '--tile-tint': section.tint
                          }}
                        >
                          <TileIcon size={18} strokeWidth={1.9} />
                          <span>{section.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="section-profile">
                  <div className="profile-circle">
                    <SectionIcon size={27} strokeWidth={1.9} />
                  </div>
                  <p className="profile-title">{selectedSection.name} Officer</p>
                  <p className="profile-description">
                    {selectedSection.description}
                  </p>
                </div>

                <LoginField
                  label="Email / Username"
                  value={email}
                  onChange={value => {
                    setEmail(value)
                    clearFieldError('identifier')
                  }}
                  placeholder="Enter your email or username"
                  autoComplete="username"
                  error={fieldErrors.identifier}
                />

                <LoginField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={value => {
                    setPassword(value)
                    clearFieldError('password')
                  }}
                  placeholder="Enter officer password"
                  autoComplete="current-password"
                  showToggle
                  visible={showOfficerPassword}
                  onToggle={() => setShowOfficerPassword(value => !value)}
                  error={fieldErrors.password}
                />

                <Notices error={error} success={success} />

                <button type="submit" disabled={loading} className="login-primary">
                  {loading && <LoaderCircle className="login-spin" size={16} />}
                  {loading ? 'Signing in...' : 'Sign in as Officer'}
                </button>

                <p className="login-helper">Officer access only · SKSU-IMC</p>
              </form>
            )}

            <div className="login-footer">
              Contact the admin office to register as a member.
            </div>
          </>
        ) : (
          <div className="login-stack">
            <div className="login-card-heading">
              <div
                className="login-heading-icon"
                style={{ background: '#fbeeee', color: OFFICER_RED }}
              >
                <ShieldCheck size={26} />
              </div>
              <h1>
                {mode === 'forgot'
                  ? 'Reset Password'
                  : 'Initial Administrator Setup'}
              </h1>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
              <LoginField
                label="Email Address"
                type="email"
                value={email}
                onChange={value => {
                  setEmail(value)
                  clearFieldError('identifier')
                }}
                placeholder="Enter your email"
                error={fieldErrors.identifier}
              />

              {mode !== 'forgot' && (
                <LoginField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={value => {
                    setPassword(value)
                    clearFieldError('password')
                  }}
                  placeholder="Enter your password"
                  showToggle
                  visible={showOtherPassword}
                  onToggle={() => setShowOtherPassword(value => !value)}
                  error={fieldErrors.password}
                />
              )}

              {mode === 'adminSetup' && (
                <LoginField
                  label="Confirm Password"
                  type="password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Confirm your password"
                />
              )}

              {mode === 'adminSetup' && (
                <>
                  <LoginField
                    label="One-time Setup Password"
                    type="password"
                    value={setupSecret}
                    onChange={setSetupSecret}
                    placeholder="Enter setup password"
                  />

                  <p className="login-notice warning">
                    This process is only for the first Administrator. Your email
                    must be verified before setup can be completed.
                  </p>
                </>
              )}

              <Notices error={error} success={success} />

              <button
                type="submit"
                disabled={loading || (mode === 'adminSetup' && administratorExists !== false)}
                className="login-primary"
                style={{
                  '--accent': mode === 'adminSetup' ? OFFICER_RED : MEMBER_NAVY
                }}
              >
                {loading && <LoaderCircle className="login-spin" size={16} />}
                {loading
                  ? 'Please wait...'
                  : mode === 'adminSetup'
                    ? 'Create First Administrator'
                    : 'Send Reset Instructions'}
              </button>

              <button
                type="button"
                onClick={() => changeMode('login')}
                className="login-back"
              >
                <ArrowLeft size={15} /> Back to Sign In
              </button>
            </form>
          </div>
        )}
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');

        .login-page,
        .login-page button,
        .login-page input {
          font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        }

        .login-page {
          min-height: 100vh;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px 16px;
          background: #f2f0ec;
        }

        .login-card {
          width: 100%;
          max-width: 520px;
          box-sizing: border-box;
          padding: 28px;
          border: 1px solid #e6e4df;
          border-radius: 16px;
          background: #ffffff;
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.07);
        }

        .login-tabs {
          display: grid;
          grid-template-columns: 1fr 1fr;
          border-bottom: 1px solid #e6e4df;
          margin-bottom: 22px;
        }

        .login-tab {
          appearance: none;
          margin-bottom: -1px;
          border: 0;
          border-bottom: 2px solid transparent;
          background: transparent;
          padding: 12px 4px;
          color: #8a8f98;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: color 0.15s ease, border-color 0.15s ease;
        }

        .login-tab.member.active {
          color: #1b2a3a;
          border-bottom-color: #1b2a3a;
        }

        .login-tab.officer.active {
          color: #a52a2a;
          border-bottom-color: #a52a2a;
        }

        .login-form,
        .login-stack {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .login-field {
          width: 100%;
        }

        .login-label,
        .login-section-label {
          display: block;
          margin: 0 0 6px;
          color: #3c424c;
          font-size: 13px;
          font-weight: 500;
        }

        .login-input-wrap {
          box-sizing: border-box;
          display: flex;
          align-items: center;
          width: 100%;
          height: 38px;
          border: 1px solid #c9ccd1;
          border-radius: 8px;
          background: #ffffff;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }

        .login-input-wrap:focus-within {
          border-color: var(--accent, #1b2a3a);
          box-shadow: 0 0 0 3px var(--accent-ring, rgba(27, 42, 58, 0.16));
        }

        .login-input-wrap.has-error {
          border-color: #d14343;
        }

        .login-input {
          flex: 1;
          min-width: 0;
          height: 100%;
          box-sizing: border-box;
          border: 0;
          outline: 0;
          padding: 0 12px;
          background: transparent;
          color: #202633;
          font-size: 13px;
          font-weight: 400;
        }

        .login-input::placeholder {
          color: #9aa0a9;
          font-weight: 400;
        }

        .password-toggle {
          flex: 0 0 auto;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 38px;
          height: 36px;
          border: 0;
          background: transparent;
          color: #8a8f98;
          cursor: pointer;
        }

        .password-toggle:hover {
          color: #4b5563;
        }

        .field-error {
          margin: 6px 0 0;
          color: #b42318;
          font-size: 11px;
          line-height: 1.3;
        }

        .login-forgot {
          display: block;
          margin: 8px 0 0 auto;
          padding: 0;
          border: 0;
          background: transparent;
          color: #6aaef5;
          font-size: 12px;
          cursor: pointer;
        }

        .login-forgot:hover {
          text-decoration: underline;
        }

        .login-primary {
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          height: 40px;
          border: 0;
          border-radius: 8px;
          background: var(--accent, #1b2a3a);
          color: #ffffff;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          transition: opacity 0.15s ease, transform 0.05s ease;
        }

        .login-primary:active:not(:disabled) {
          transform: translateY(1px);
        }

        .login-primary:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .login-spin {
          animation: login-spin 0.8s linear infinite;
        }

        @keyframes login-spin {
          to { transform: rotate(360deg); }
        }

        .login-helper {
          margin: 0;
          text-align: center;
          color: #8a8f98;
          font-size: 11px;
          line-height: 1.4;
        }

        .login-footer {
          margin-top: 22px;
          padding-top: 14px;
          border-top: 1px solid #e6e4df;
          text-align: center;
          color: #8a8f98;
          font-size: 12px;
          line-height: 1.4;
        }

        .section-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 8px;
        }

        .section-tile {
          min-width: 0;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 9px 2px 7px;
          border: 1px solid #e6e4df;
          border-radius: 10px;
          background: #ffffff;
          color: #8a8f98;
          cursor: pointer;
          transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
        }

        .section-tile span {
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 11px;
          line-height: 1.2;
        }

        .section-tile.selected {
          border-color: var(--tile-accent);
          background: var(--tile-tint);
          color: var(--tile-accent);
        }

        .section-profile {
          text-align: center;
        }

        .profile-circle {
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 64px;
          height: 64px;
          margin: 0 auto 10px;
          border-radius: 50%;
          background: var(--accent-tint, #eef1f5);
          color: var(--accent, #1b2a3a);
        }

        .profile-title {
          margin: 0;
          color: #202633;
          font-size: 15px;
          font-weight: 600;
        }

        .profile-description {
          margin: 4px 0 0;
          color: #8a8f98;
          font-size: 12px;
          line-height: 1.4;
        }

        .login-card-heading {
          text-align: center;
        }

        .login-heading-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 52px;
          height: 52px;
          margin: 0 auto 12px;
          border-radius: 14px;
        }

        .login-card-heading h1 {
          margin: 0;
          color: #202633;
          font-size: 20px;
          font-weight: 700;
        }

        .login-notice {
          box-sizing: border-box;
          border-radius: 8px;
          padding: 10px 12px;
          font-size: 12px;
          line-height: 1.5;
        }

        .login-notice.error,
        .login-notice.success,
        .login-notice.info,
        .login-notice.warning {
          margin: 0;
        }

        .login-notice.error {
          background: #fff1f1;
          color: #b42318;
        }

        .login-notice.success {
          background: #effaf3;
          color: #1b7a45;
        }

        .login-notice.info {
          background: #eef4fd;
          color: #2f6fd0;
        }

        .login-notice.warning {
          background: #fff7e8;
          color: #8a5a00;
        }

        .login-text-button {
          display: block;
          width: 100%;
          padding: 0;
          border: 0;
          background: transparent;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
        }

        .login-text-button:hover {
          text-decoration: underline;
        }

        .login-back {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          width: 100%;
          padding: 4px;
          border: 0;
          background: transparent;
          color: #8a8f98;
          font-size: 12px;
          cursor: pointer;
        }

        .login-back:hover {
          color: #4b5563;
        }

        @media (max-width: 420px) {
          .login-card {
            padding: 18px;
          }

          .section-tile span {
            font-size: 10px;
          }
        }
      `}</style>
    </div>
  )
}

function LoginField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  autoComplete,
  showToggle = false,
  visible = false,
  onToggle,
  error
}) {
  const inputType = showToggle ? (visible ? 'text' : 'password') : type

  return (
    <div className="login-field">
      <label className="login-label">{label}</label>

      <div className={`login-input-wrap${error ? ' has-error' : ''}`}>
        <input
          className="login-input"
          type={inputType}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
        />

        {showToggle && (
          <button
            type="button"
            className="password-toggle"
            onClick={onToggle}
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>

      {error && <p className="field-error">{error}</p>}
    </div>
  )
}

function Notices({ error, success }) {
  return (
    <>
      {error && <p className="login-notice error">{error}</p>}
      {success && <p className="login-notice success">{success}</p>}
    </>
  )
}

export default Login
