import { useState } from 'react'
import { Link } from 'react-router-dom'
import { loginUser, registerUser } from '../lib/api'

export default function AuthScreen({ mode, onSuccess }) {
  const isRegister = mode === 'register'
  const [values, setValues] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = isRegister
        ? await registerUser(values)
        : await loginUser({ email: values.email, password: values.password })
      onSuccess(user)
    } catch (requestError) {
      setError(requestError.message || 'Unable to authenticate.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-column" aria-labelledby="auth-heading">
        <span className="eyebrow">{isRegister ? 'Create account' : 'Engineer sign in'}</span>
        <h1 className="page-title" id="auth-heading">
          {isRegister ? 'Begin estimating' : 'Welcome back'}
        </h1>
        <p className="muted-copy">
          {isRegister
            ? 'Upload floor plans, confirm room dimensions, and export structured INR bills of quantities.'
            : 'Sign in to open your saved building plans and cost schedules.'}
        </p>

        <form className="stack-form" onSubmit={handleSubmit}>
          {isRegister && (
            <label className="field">
              <span>Full name</span>
              <input
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                value={values.name}
                onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
              />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={values.email}
              onChange={(event) => setValues((current) => ({ ...current, email: event.target.value }))}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              required
              minLength={8}
              maxLength={128}
              value={values.password}
              onChange={(event) => setValues((current) => ({ ...current, password: event.target.value }))}
            />
            {isRegister && <small className="field-hint">Use at least 8 characters.</small>}
          </label>

          {error && <p className="error-line" role="alert">{error}</p>}

          <button className="primary-button full-width" type="submit" disabled={submitting}>
            {submitting ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? 'Already have an account?' : 'Need an account?'}{' '}
          <Link to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Sign in' : 'Create one'}
          </Link>
        </p>
      </section>
    </main>
  )
}
