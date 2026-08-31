import { useState } from 'react'
import { RiCheckLine, RiEyeLine, RiEyeOffLine } from 'react-icons/ri'
import { Input } from './FormField'
import { passwordRuleResults } from '../../lib/passwordPolicy'

export function PasswordField({
  value,
  onChange,
  autoComplete = 'current-password',
  placeholder,
  required,
  autoFocus,
  name,
  id,
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        autoFocus={autoFocus}
        className="pr-10"
      />
      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
      >
        {visible ? <RiEyeOffLine /> : <RiEyeLine />}
      </button>
    </div>
  )
}

export function PasswordChecklist({ password }) {
  const rules = passwordRuleResults(password)

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-1">
      {rules.map((rule) => (
        <li
          key={rule.id}
          className={`flex items-center gap-1.5 text-xs ${
            rule.met ? 'text-emerald-400' : 'text-slate-600'
          }`}
        >
          <RiCheckLine className={rule.met ? 'text-emerald-400' : 'text-slate-700'} />
          {rule.label}
        </li>
      ))}
    </ul>
  )
}
