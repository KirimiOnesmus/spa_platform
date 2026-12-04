import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { RiArrowLeftLine } from 'react-icons/ri'
import Button from '../../components/ui/Button'
import PageHeader from '../../components/ui/PageHeader'
import { FormField, Input, Textarea } from '../../components/ui/FormField'
import { ErrorState } from '../../components/ui/States'
import { ApiError, inventoryApi } from '../../lib/api'
import { notifyError } from '../../lib/toast'

export default function ProductCategoryFormPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const returnTo = location.state?.returnTo || '/app/products'
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const result = await inventoryApi.createCategory({ name: name.trim(), description: description.trim() || undefined })
      navigate(returnTo, { replace: true, state: { categoryId: result.categoryId } })
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not save category'
      setError(message); notifyError(message)
    } finally { setBusy(false) }
  }

  return <div className="mx-auto max-w-3xl space-y-4">
    <Button variant="ghost" icon={RiArrowLeftLine} onClick={() => navigate(-1)}>Back</Button>
    <PageHeader title="Add product category" lede="Create a category to organize and filter products." />
    {error && <ErrorState message={error} />}
    <form className="dashboard-card space-y-4 p-5" onSubmit={save}>
      <FormField label="Category name" required><Input autoFocus value={name} onChange={(event) => setName(event.target.value)} required maxLength={150} /></FormField>
      <FormField label="Description"><Textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} /></FormField>
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => navigate(-1)}>Cancel</Button><Button type="submit" loading={busy}>Save category</Button></div>
    </form>
  </div>
}
