import { Navigate, useParams } from 'react-router-dom'

export default function StaffCoveragePage() {
  const { userId } = useParams()
  return <Navigate to={`/app/staff/${userId}`} replace />
}
