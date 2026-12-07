import { Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import ProtectedRoute from './components/ProtectedRoute'
import PwaInstallPrompt from './components/PwaInstallPrompt'

import Home from './pages/website/Home'
import QuotationGenerator from './pages/website/QuotationGenerator'
import RegisterComplaint from './pages/website/RegisterComplaint'
import Login from './pages/auth/Login'
import Shop from './pages/website/Shop'

import CRMDashboard from './pages/crm/CRMDashboard'
import Leads from './pages/crm/Leads'
import NewLead from './pages/crm/NewLead'
import LeadDetail from './pages/crm/LeadDetail'
import Users from './pages/crm/Users'
import Team from './pages/crm/Team'
import Complaints from './pages/crm/Complaints'
import Orders from './pages/crm/Orders'
import Attendance from './pages/crm/Attendance'
import FirstPaid from './pages/crm/FirstPaid'
import PendingBalance from './pages/crm/PendingBalance'

import StockDashboard from './pages/stock/StockDashboard'
import StockItems from './pages/stock/StockItems'
import LoadGroups from './pages/stock/LoadGroups'
import VoucherForm from './pages/stock/VoucherForm'
import VoucherList from './pages/stock/VoucherList'
import VoucherPreview from './pages/stock/VoucherPreview'

import AdminDashboard from './pages/admin/AdminDashboard'
import AdminQuotations from './pages/admin/AdminQuotations'

function GuardedPage({ children, ...routeProps }) {
  return (
    <ProtectedRoute {...routeProps}>
      {children}
    </ProtectedRoute>
  )
}

export default function App() {
  return (
    <>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#ffffff',
            color: '#111111',
            borderRadius: '14px',
            fontSize: '13.5px',
            fontWeight: '600',
            border: '1.5px solid #f0f0f0',
            boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            padding: '12px 16px',
            maxWidth: '340px',
          },
          success: { iconTheme: { primary: '#10b981', secondary: '#ffffff' } },
          error:   { iconTheme: { primary: '#f43f5e', secondary: '#ffffff' } },
        }}
      />
      <PwaInstallPrompt />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/quotation" element={<QuotationGenerator />} />
        <Route path="/complaint" element={<RegisterComplaint />} />
        <Route path="/login" element={<Login />} />
        <Route path="/crm" element={<GuardedPage><CRMDashboard /></GuardedPage>} />
        <Route path="/crm/leads" element={<GuardedPage><Leads /></GuardedPage>} />
        <Route path="/crm/first-paid" element={<GuardedPage><FirstPaid /></GuardedPage>} />
        <Route path="/crm/pending-balance" element={<GuardedPage><PendingBalance /></GuardedPage>} />
        <Route path="/crm/leads/new" element={<GuardedPage><NewLead /></GuardedPage>} />
        <Route path="/crm/leads/:id" element={<GuardedPage><LeadDetail /></GuardedPage>} />
        <Route path="/crm/users" element={<GuardedPage adminOnly><Users /></GuardedPage>} />
        <Route path="/crm/team" element={<GuardedPage teamView><Team /></GuardedPage>} />
        <Route path="/crm/complaints" element={<GuardedPage complaintsOnly><Complaints /></GuardedPage>} />
        <Route path="/crm/orders" element={<GuardedPage><Orders /></GuardedPage>} />
        <Route path="/crm/attendance" element={<GuardedPage><Attendance /></GuardedPage>} />
        <Route path="/stock" element={<GuardedPage stockOnly><StockDashboard /></GuardedPage>} />
        <Route path="/stock/items" element={<GuardedPage stockOnly><StockItems /></GuardedPage>} />
        <Route path="/stock/groups" element={<GuardedPage stockOnly><LoadGroups /></GuardedPage>} />
        <Route path="/stock/voucher/add" element={<GuardedPage stockOnly><VoucherForm type="ADD" /></GuardedPage>} />
        <Route path="/stock/voucher/sell" element={<GuardedPage stockOnly><VoucherForm type="SELL" /></GuardedPage>} />
        <Route path="/stock/voucher/expense" element={<GuardedPage stockOnly><VoucherForm type="EXPENSE" /></GuardedPage>} />
        <Route path="/stock/vouchers" element={<GuardedPage stockOnly><VoucherList /></GuardedPage>} />
        <Route path="/stock/vouchers/:id/preview" element={<GuardedPage stockOnly><VoucherPreview /></GuardedPage>} />
        <Route path="/admin" element={<GuardedPage adminOnly><AdminDashboard /></GuardedPage>} />
        <Route path="/admin/quotations" element={<GuardedPage adminOnly><AdminQuotations /></GuardedPage>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
