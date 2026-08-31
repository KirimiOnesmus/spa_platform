export const PASSWORD_MIN_LENGTH = 12

export const PASSWORD_RULES = [
  {
    id: 'length',
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    test: (password) => password.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: 'lower',
    label: 'A lowercase letter',
    test: (password) => /[a-z]/.test(password),
  },
  {
    id: 'upper',
    label: 'An uppercase letter',
    test: (password) => /[A-Z]/.test(password),
  },
  {
    id: 'number',
    label: 'A number',
    test: (password) => /\d/.test(password),
  },
  {
    id: 'special',
    label: 'A special character',
    test: (password) => /[^A-Za-z0-9]/.test(password),
  },
]

export function passwordRuleResults(password = '') {
  return PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    met: rule.test(password),
  }))
}

export function describePasswordProblem(password = '') {
  const failed = passwordRuleResults(password).find((rule) => !rule.met)
  if (!failed) return null
  if (failed.id === 'length') return failed.label
  return `Include ${failed.label.charAt(0).toLowerCase()}${failed.label.slice(1)}.`
}
