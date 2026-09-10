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
  ...inputProps
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="relative">
      <Input
        {...inputProps}
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        autoFocus={autoFocus}
        className="pr-12"
      />
      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        onClick={() => setVisible((current) => !current)}
        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-500 hover:text-slate-300"
      >
        {visible ? <RiEyeOffLine aria-hidden="true" /> : <RiEyeLine aria-hidden="true" />}
      </button>
    </div>
  )
}

export function PasswordChecklist({ password }) {
  const rules = passwordRuleResults(password)

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
      {rules.map((rule) => (
        <li
          key={rule.id}
          className={`flex items-center gap-1.5 text-sm ${
            rule.met ? 'text-emerald-400' : 'text-slate-600'
          }`}
        >
          <RiCheckLine className={rule.met ? 'text-emerald-400' : 'text-slate-700'} aria-hidden="true" />
          {rule.label}
        </li>
      ))}
    </ul>
  )
}
