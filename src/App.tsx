import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import Layout from './components/Layout'
import Auth from './pages/Auth'
import Today from './pages/Today'
import Manage from './pages/Manage'
import Journal from './pages/Journal'
import History from './pages/History'
import Review360 from './pages/Review360'
import Clients from './pages/Clients'
import Philosophy from './pages/Philosophy'
import Financial from './pages/Financial'

function ProtectedLayout() {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user) return <Navigate to="/auth" replace />
  return <Layout />
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/" element={<ProtectedLayout />}>
            <Route index element={<Navigate to="/today" replace />} />
            <Route path="today"   element={<Today />} />
            <Route path="manage"  element={<Manage />} />
            <Route path="journal" element={<Journal />} />
            <Route path="history" element={<History />} />
            <Route path="review"  element={<Review360 />} />
            <Route path="clients"    element={<Clients />}    />
            <Route path="philosophy" element={<Philosophy />} />
            <Route path="financial"  element={<Financial />}  />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
