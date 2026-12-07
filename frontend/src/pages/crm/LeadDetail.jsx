import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Edit2, MessageSquare, GitBranch, User, Phone, Mail, MapPin,
  RefreshCw, Star, Clock, Calendar, ImagePlus, X, Trash2,
  FileText, CreditCard, Building, Receipt, Camera, Upload, ExternalLink, Eye,
  IndianRupee, Plus, CheckCircle2, Wallet, Banknote, AlertCircle, Printer,
  Sun, Zap, Layers, Package
} from 'lucide-react';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import CustomerReceiptModal from '../../components/CustomerReceiptModal';
import { printCustomerReceipt } from '../../utils/printReceipt';
import toast from 'react-hot-toast';
import { showApiError } from '../../utils/apiError';
import { useAuth } from '../../context/AuthContext';
import { useDataCache } from '../../context/DataCacheContext';

const MAX_NOTE_IMAGES = 6;
const MAX_NOTE_IMAGE_MB = 10;

const DOCUMENT_SLOTS = [
  { id: 'aadhaar', label: 'Aadhaar Card', icon: CreditCard },
  { id: 'pan', label: 'PAN Card', icon: CreditCard },
  { id: 'passbook', label: 'Bank Passbook', icon: Building },
  { id: 'houseTax', label: 'House Tax / Property Paper', icon: FileText },
  { id: 'electricityBill', label: 'Electricity Bill', icon: Receipt },
  { id: 'rooftopPhoto', label: 'Rooftop Photo', icon: Camera },
];

const STAGES = [
  'Lead', 'Calling', 'Visit', 'Filing', 'Loan Filing', 'Loan Process',
  'Loan Release', 'Installation', 'Kesco Filing', 'Kesco Process',
  'Meter Install', 'Subsidy Apply', 'Subsidy Release', 'Commission'
];

const stageColors = {
  'Lead': 'bg-gray-100 text-gray-700 border-gray-300',
  'Calling': 'bg-blue-100 text-blue-700 border-blue-300',
  'Visit': 'bg-purple-100 text-purple-700 border-purple-300',
  'Filing': 'bg-yellow-100 text-yellow-700 border-yellow-300',
  'Loan Filing': 'bg-orange-100 text-orange-700 border-orange-300',
  'Loan Process': 'bg-orange-200 text-orange-800 border-orange-400',
  'Loan Release': 'bg-green-100 text-green-700 border-green-300',
  'Installation': 'bg-green-200 text-green-800 border-green-400',
  'Kesco Filing': 'bg-teal-100 text-teal-700 border-teal-300',
  'Kesco Process': 'bg-cyan-100 text-cyan-700 border-cyan-300',
  'Meter Install': 'bg-indigo-100 text-indigo-700 border-indigo-300',
  'Subsidy Apply': 'bg-teal-200 text-teal-800 border-teal-400',
  'Subsidy Release': 'bg-cyan-200 text-cyan-800 border-cyan-400',
  'Commission': 'bg-emerald-100 text-emerald-800 border-emerald-300',
};

const ORANGE = '#f7941d';

function daysSince(dateStr) {
  if (!dateStr) return 0;
  return Math.floor((Date.now() - new Date(dateStr)) / 86400000);
}

function stageDuration(history, idx) {
  const entry = history[idx];
  const next  = history[idx + 1];
  const start = new Date(entry.date);
  const end   = next ? new Date(next.date) : new Date();
  const days  = Math.floor((end - start) / 86400000);
  return days;
}

function pointsColor(p) {
  if (p >= 4)  return '#10b981';
  if (p >= 2)  return ORANGE;
  if (p >= 0)  return '#f59e0b';
  return '#f43f5e';
}

export default function LeadDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, user } = useAuth();
  const {
    upsertLead, removeLead, ensureLeadDetail, fetchAssignees, refreshLeadDetail,
    leadDetails, assignees, isLoading,
  } = useDataCache();
  const lead = leadDetails[id];
  const detailLoading = isLoading(`leadDetail:${id}`);

  // Note state
  const [note, setNote] = useState('');
  const [noteImages, setNoteImages] = useState([]); // [{ file, previewUrl }]
  const [addingNote, setAddingNote] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const fileInputRef = useRef(null);

  // Move stage modal
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [moveStage, setMoveStage] = useState('');
  const [moveUser, setMoveUser] = useState('');
  const [moveNote, setMoveNote] = useState('');
  const [moving, setMoving] = useState(false);

  // Document upload state
  const [uploadingDoc, setUploadingDoc] = useState(null);

  // Financial & Payment States (accessible to Admin & Employees)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash'); // 'cash' | 'account'
  const [payDate, setPayDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [payNote, setPayNote] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const [showCostModal, setShowCostModal] = useState(false);
  const [editCost, setEditCost] = useState('');
  const [updatingCost, setUpdatingCost] = useState(false);
  const [deletingPaymentId, setDeletingPaymentId] = useState(null);

  // Receipt Modal State
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptModalPayment, setReceiptModalPayment] = useState(null);

  const handleUploadDoc = async (docId, file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      return toast.error('File size cannot exceed 10MB');
    }
    setUploadingDoc(docId);
    try {
      const formData = new FormData();
      formData.append(docId, file);
      await api.put(`/leads/${id}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshLeadDetail(id);
      toast.success('Document uploaded successfully!');
    } catch (err) {
      showApiError(err, 'Could not upload document.');
    } finally {
      setUploadingDoc(null);
    }
  };

  useEffect(() => {
    return () => {
      noteImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [noteImages]);

  // Edit Customer Details Modal State
  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    name: '',
    phone: '',
    email: '',
    panNumber: '',
    aadhaarNumber: '',
    city: '',
    address: '',
    systemSize: '',
    panel: '',
    inverter: '',
    structure: '',
    otherMaterials: '',
    referralName: '',
    requirements: '',
    loadGroup: '',
    loadGroupName: '',
  });
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [stockItems, setStockItems] = useState([]);
  const [loadGroups, setLoadGroups] = useState([]);
  const [customerLoadMode, setCustomerLoadMode] = useState('group');

  useEffect(() => {
    ensureLeadDetail(id);
    fetchAssignees();
    api.get('/stock/public/items')
      .then(res => setStockItems(res.data.items || []))
      .catch(err => console.error('Could not fetch stock items:', err));
    api.get('/stock/public/groups')
      .then(res => setLoadGroups(res.data.groups || []))
      .catch(err => console.error('Could not fetch load groups:', err));
  }, [id, ensureLeadDetail, fetchAssignees]);

  const applyLoadGroupToCustomer = (group) => {
    if (!group) return;
    const panels = (group.items || []).filter(i => i.category === 'Solar Panel');
    const inverters = (group.items || []).filter(i => i.category === 'Inverter');
    const structures = (group.items || []).filter(i => i.category === 'Structure');
    const others = (group.items || []).filter(i => !['Solar Panel', 'Inverter', 'Structure'].includes(i.category));

    const panelStr = panels.map(p => `${p.quantity}x ${p.itemName}`).join(', ');
    const inverterStr = inverters.map(inv => `${inv.quantity}x ${inv.itemName}`).join(', ');
    const structureStr = structures.map(s => `${s.quantity} ${s.unit || 'set'} ${s.itemName}`).join(', ');
    const othersStr = others.map(o => `${o.quantity} ${o.unit || ''} ${o.itemName}`).join(', ');

    setCustomerForm(prev => ({
      ...prev,
      loadGroup: group._id,
      loadGroupName: `${group.load} - ${group.name}`,
      systemSize: group.load || prev.systemSize,
      panel: panelStr || prev.panel,
      inverter: inverterStr || prev.inverter,
      structure: structureStr || prev.structure,
      otherMaterials: othersStr || prev.otherMaterials,
    }));

    toast.success(`Applied ${group.load} decided component grouping!`);
  };

  const appendMaterialToCustomer = (mat) => {
    setCustomerForm(prev => {
      const existing = (prev.otherMaterials || '').trim();
      if (!existing) return { ...prev, otherMaterials: mat };
      if (existing.toLowerCase().includes(mat.toLowerCase())) {
        toast('Already added in materials', { icon: 'ℹ️' });
        return prev;
      }
      return { ...prev, otherMaterials: `${existing}, ${mat}` };
    });
    toast.success(`Appended "${mat}"!`);
  };

  useEffect(() => {
    if (lead) {
      setMoveStage(lead.stage || '');
      setMoveUser(lead.assignedTo?._id || '');
      setEditCost(lead.plantCost || '');
    }
  }, [lead]);

  const handleOpenEditCustomer = () => {
    if (!lead) return;
    setCustomerForm({
      name: lead.name || '',
      phone: lead.phone || '',
      email: lead.email || '',
      panNumber: lead.panNumber || '',
      aadhaarNumber: lead.aadhaarNumber || '',
      city: lead.city || '',
      address: lead.address || '',
      systemSize: lead.systemSize || '',
      panel: lead.panel || '',
      inverter: lead.inverter || '',
      structure: lead.structure || '',
      otherMaterials: lead.otherMaterials || '',
      referralName: lead.referralName || '',
      requirements: lead.requirements || '',
      loadGroup: lead.loadGroup?._id || lead.loadGroup || '',
      loadGroupName: lead.loadGroupName || lead.loadGroup?.name || '',
    });
    setCustomerLoadMode(lead.loadGroup || lead.loadGroupName ? 'group' : 'manual');
    setShowEditCustomerModal(true);
  };

  const handleSaveCustomerDetails = async (e) => {
    e.preventDefault();
    if (!customerForm.name.trim() || !customerForm.phone.trim()) {
      return toast.error('Name and Phone are required');
    }
    setSavingCustomer(true);
    try {
      const payload = {
        ...customerForm,
        loadGroup: customerForm.loadGroup ? customerForm.loadGroup : null,
      };
      const res = await api.put(`/leads/${id}`, payload);
      upsertLead(res.data);
      await refreshLeadDetail(id);
      setShowEditCustomerModal(false);
      toast.success('Customer & System details updated successfully!');
    } catch (err) {
      showApiError(err, 'Could not update customer details.');
    } finally {
      setSavingCustomer(false);
    }
  };

  // Payment handlers
  const handleAddPayment = async (e) => {
    e.preventDefault();
    const num = Number(payAmount);
    if (!num || num <= 0) return toast.error('Please enter a valid payment amount');
    setSubmittingPayment(true);
    try {
      const res = await api.post(`/leads/${id}/payments`, {
        amount: num,
        method: payMethod,
        date: payDate || new Date().toISOString(),
        note: payNote,
      });
      upsertLead(res.data);
      setShowPaymentModal(false);
      setPayAmount('');
      setPayNote('');
      setPayMethod('cash');
      toast.success(`Payment of ₹${num.toLocaleString('en-IN')} (${payMethod === 'account' ? 'Bank Account' : 'Cash'}) recorded!`);
    } catch (err) {
      showApiError(err, 'Could not record payment.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleDeletePayment = async (paymentId) => {
    if (!paymentId) return;
    if (!window.confirm('Delete this payment record? This action cannot be undone.')) return;
    setDeletingPaymentId(paymentId);
    try {
      const res = await api.delete(`/leads/${id}/payments/${paymentId}`);
      upsertLead(res.data);
      toast.success('Payment record deleted');
    } catch (err) {
      showApiError(err, 'Could not delete payment record.');
    } finally {
      setDeletingPaymentId(null);
    }
  };

  const handleUpdatePlantCost = async (e) => {
    e.preventDefault();
    setUpdatingCost(true);
    try {
      const res = await api.put(`/leads/${id}/plant-cost`, {
        plantCost: Math.max(0, Number(editCost) || 0),
      });
      upsertLead(res.data);
      setShowCostModal(false);
      toast.success('Plant cost updated successfully');
    } catch (err) {
      showApiError(err, 'Could not update plant cost.');
    } finally {
      setUpdatingCost(false);
    }
  };

  const handleAddNote = async () => {
    const text = note.trim();
    if (!text && noteImages.length === 0) return;
    setAddingNote(true);
    try {
      const formData = new FormData();
      formData.append('text', text);
      noteImages.forEach((img) => formData.append('images', img.file));

      await api.post(`/leads/${id}/notes`, formData);
      await refreshLeadDetail(id);
      setNote('');
      noteImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      setNoteImages([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast.success('Note added');
    } catch (err) {
      showApiError(err, 'Could not add note.');
    } finally {
      setAddingNote(false);
    }
  };

  const handleSelectFiles = (e) => {
    const incoming = Array.from(e.target.files || []);
    if (!incoming.length) return;

    const remainingSlots = MAX_NOTE_IMAGES - noteImages.length;
    if (incoming.length > remainingSlots) {
      toast.error(`You can attach up to ${MAX_NOTE_IMAGES} images per note`);
    }

    const accepted = [];
    for (const file of incoming.slice(0, remainingSlots)) {
      if (!file.type.startsWith('image/')) {
        toast.error(`Skipped ${file.name}: not an image`);
        continue;
      }
      if (file.size > MAX_NOTE_IMAGE_MB * 1024 * 1024) {
        toast.error(`${file.name} is larger than ${MAX_NOTE_IMAGE_MB}MB`);
        continue;
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    setNoteImages((prev) => [...prev, ...accepted]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeNoteImage = (index) => {
    setNoteImages((prev) => {
      const next = [...prev];
      const [removed] = next.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return next;
    });
  };

  const handleDeleteNote = async (noteId) => {
    if (!noteId) return;
    if (!window.confirm('Delete this note? This cannot be undone.')) return;
    try {
      await api.delete(`/leads/${id}/notes/${noteId}`);
      await refreshLeadDetail(id);
      toast.success('Note deleted');
    } catch (err) {
      showApiError(err, 'Could not delete note.');
    }
  };

  const canDeleteNote = (n) => {
    if (!n) return false;
    if (isAdmin) return true;
    const authorId = n.addedBy?._id || n.addedBy;
    return authorId && user?._id && String(authorId) === String(user._id);
  };

  const handleDeleteLead = async () => {
    if (!window.confirm(`Delete lead "${lead?.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/leads/${id}`);
      removeLead(id);
      toast.success('Lead deleted');
      navigate('/crm/leads');
    } catch (err) {
      showApiError(err, 'Could not delete lead.');
    }
  };

  const handleMove = async () => {
    if (!moveStage) return;
    setMoving(true);
    try {
      const res = await api.put(`/leads/${id}/stage`, { stage: moveStage, assignedTo: moveUser || undefined, note: moveNote });
      upsertLead(res.data);
      setShowMoveModal(false);
      setMoveNote('');
      toast.success(`Lead moved to ${moveStage}`);
    } catch (err) {
      showApiError(err, 'Could not move lead to the selected stage.');
    } finally {
      setMoving(false);
    }
  };

  if (detailLoading && !lead) return (
    <Layout module="crm">
      <div className="flex items-center justify-center h-64 text-gray-400">Loading customer details...</div>
    </Layout>
  );

  if (!lead) return (
    <Layout module="crm">
      <div className="p-4 sm:p-6 text-center text-gray-500">Customer not found</div>
    </Layout>
  );

  // Financial calculations
  const plantCost = Number(lead.plantCost) || 0;
  const payments = lead.payments || [];
  const totalPaid = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const remainingBalance = Math.max(0, plantCost - totalPaid);
  const sortedPayments = [...payments].sort((a, b) => new Date(a.date) - new Date(b.date));
  const firstPayment = sortedPayments[0] || null;
  const firstPaymentAmount = firstPayment ? (Number(firstPayment.amount) || 0) : 0;
  const percentPaid = plantCost > 0 ? Math.min(100, Math.round((totalPaid / plantCost) * 100)) : (totalPaid > 0 ? 100 : 0);

  return (
    <Layout module="crm">
      <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/crm/leads')} className="btn-secondary p-2">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-gray-900">{lead.name}</h1>
              <p className="text-gray-500 text-sm">{lead.phone}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`badge border ${stageColors[lead.stage] || 'bg-gray-100'} px-3 py-1.5 text-sm`}>
              {lead.stage}
            </span>
            {(() => {
              const last = lead.stageHistory?.[lead.stageHistory.length - 1];
              const days = daysSince(last?.date || lead.createdAt);
              const pts  = 5 - days;
              return (
                <span style={{ display:'flex', alignItems:'center', gap:4, padding:'4px 10px', borderRadius:99, background: pts >= 0 ? 'rgba(16,185,129,.1)' : 'rgba(244,63,94,.1)', border:`1px solid ${pts>=0?'rgba(16,185,129,.3)':'rgba(244,63,94,.3)'}`, fontSize:'.78rem', fontWeight:700, color: pointsColor(pts) }}>
                  <Clock size={11}/> {days}d in stage · {pts >= 0 ? `+${pts}` : pts} pts if moved now
                </span>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                setReceiptModalPayment(null);
                setShowReceiptModal(true);
              }}
              className="btn-secondary gap-2"
              title="Print or Save Payment Statement as PDF"
            >
              <Printer className="w-4 h-4" /> Print Statement
            </button>
            <button onClick={() => setShowMoveModal(true)} className="btn-primary gap-2">
              <RefreshCw className="w-4 h-4" /> Move Stage
            </button>
            {isAdmin && (
              <button onClick={handleDeleteLead} className="btn-danger gap-2">
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-5 min-w-0">
            {/* Plant Financials & Payments Tracking Card */}
            <div className="card border-orange-100 shadow-sm">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-orange-100 text-orange-600">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 text-base">Plant Cost & Payment Tracking</h3>
                    <p className="text-xs text-gray-500">Record payments (Cash / Bank Account) & manage plant value</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptModalPayment(null);
                      setShowReceiptModal(true);
                    }}
                    className="btn-secondary py-1.5 px-3 text-xs flex items-center gap-1.5 hover:border-orange-300"
                    title="Print full statement / receipt"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditCost(plantCost || '');
                      setShowCostModal(true);
                    }}
                    className="btn-secondary py-1.5 px-3 text-xs flex items-center gap-1.5 hover:border-orange-300"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>{plantCost > 0 ? 'Edit Cost' : 'Set Plant Cost'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayAmount('');
                      setPayNote('');
                      setPayMethod('cash');
                      setPayDate(new Date().toISOString().split('T')[0]);
                      setShowPaymentModal(true);
                    }}
                    className="btn-primary py-1.5 px-3 text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Record Payment</span>
                  </button>
                </div>
              </div>

              {/* 4 Financial Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                {/* Plant Cost */}
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 min-w-0">
                  <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider truncate">Total Plant Cost</p>
                  <p className="text-base sm:text-lg font-black text-gray-900 mt-1 truncate">₹{plantCost.toLocaleString('en-IN')}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5 truncate">{lead.systemSize || 'Standard'}</p>
                </div>

                {/* Total Paid */}
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 min-w-0">
                  <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider truncate">Total Paid</p>
                  <p className="text-base sm:text-lg font-black text-emerald-800 mt-1 truncate">₹{totalPaid.toLocaleString('en-IN')}</p>
                  <p className="text-[11px] text-emerald-600 font-semibold mt-0.5 truncate">{percentPaid}% completed</p>
                </div>

                {/* First Payment */}
                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 min-w-0">
                  <p className="text-[11px] font-bold text-blue-700 uppercase tracking-wider truncate">First Payment</p>
                  <p className="text-base sm:text-lg font-black text-blue-900 mt-1 truncate">
                    {firstPayment ? `₹${firstPaymentAmount.toLocaleString('en-IN')}` : '—'}
                  </p>
                  <p className="text-[11px] text-blue-600 mt-0.5 truncate">
                    {firstPayment ? `${firstPayment.method.toUpperCase()} · ${new Date(firstPayment.date).toLocaleDateString('en-IN', { day:'2-digit', month:'short' })}` : 'Not paid yet'}
                  </p>
                </div>

                {/* Remaining Balance */}
                <div className={`p-3 rounded-xl border min-w-0 ${remainingBalance === 0 && plantCost > 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50/60 border-amber-200'}`}>
                  <p className={`text-[11px] font-bold uppercase tracking-wider truncate ${remainingBalance === 0 && plantCost > 0 ? 'text-emerald-700' : 'text-amber-800'}`}>
                    Balance Left
                  </p>
                  <p className={`text-base sm:text-lg font-black mt-1 truncate ${remainingBalance === 0 && plantCost > 0 ? 'text-emerald-800' : 'text-amber-900'}`}>
                    ₹{remainingBalance.toLocaleString('en-IN')}
                  </p>
                  <span className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full mt-0.5 ${remainingBalance === 0 && plantCost > 0 ? 'bg-emerald-200 text-emerald-900' : 'bg-amber-200 text-amber-900'}`}>
                    {remainingBalance === 0 && plantCost > 0 ? 'FULLY PAID' : 'PENDING'}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              {plantCost > 0 && (
                <div className="mb-5 bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 rounded-full ${remainingBalance === 0 ? 'bg-emerald-500' : 'bg-gradient-to-r from-orange-500 to-emerald-500'}`}
                    style={{ width: `${percentPaid}%` }}
                  />
                </div>
              )}

              {/* Payment History List / Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5 text-solar-500" />
                    Payment History ({payments.length})
                  </h4>
                  {payments.length > 0 && (
                    <span className="text-[11px] text-gray-500 font-medium">
                      {payments.length} installment{payments.length > 1 ? 's' : ''} recorded
                    </span>
                  )}
                </div>

                {payments.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                    <Banknote className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-gray-600">No payment records found</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Click "Record Payment" to record cash or bank account transactions</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50/80 text-gray-500 border-b border-gray-200">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">#</th>
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Amount</th>
                          <th className="py-2.5 px-3 font-semibold">Method</th>
                          <th className="py-2.5 px-3 font-semibold">Note / Remarks</th>
                          <th className="py-2.5 px-3 font-semibold">Recorded By</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {sortedPayments.map((p, idx) => {
                          const isFirst = idx === 0;
                          return (
                            <tr key={p._id || idx} className="hover:bg-gray-50/60 transition-colors">
                              <td className="py-2.5 px-3 text-gray-400 font-mono">
                                {idx + 1}
                                {isFirst && (
                                  <span className="ml-1.5 inline-block text-[9px] font-black bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                                    1ST
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-gray-800 whitespace-nowrap">
                                {new Date(p.date).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-gray-900 whitespace-nowrap">
                                ₹{Number(p.amount).toLocaleString('en-IN')}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                  p.method === 'account'
                                    ? 'bg-blue-100 text-blue-700 border border-blue-200'
                                    : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                                }`}>
                                  {p.method === 'account' ? 'Bank Account' : 'Cash'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-gray-600 max-w-[200px] truncate">
                                {p.note || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-gray-500 whitespace-nowrap">
                                {p.recordedBy?.name || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5 justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReceiptModalPayment(p);
                                      setShowReceiptModal(true);
                                    }}
                                    className="p-1 rounded text-gray-400 hover:text-orange-600 hover:bg-orange-50 transition-colors"
                                    title="Print receipt for this installment"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                  {(isAdmin || (p.recordedBy?._id || p.recordedBy) === user?._id) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePayment(p._id)}
                                      disabled={deletingPaymentId === p._id}
                                      className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                      title="Delete payment"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Customer & System Details */}
            <div className="card">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                  <User className="w-4 h-4 text-orange-500" /> Customer & System Details
                </h3>
                <button
                  type="button"
                  onClick={handleOpenEditCustomer}
                  className="btn-secondary py-1.5 px-3 text-xs flex items-center gap-1.5 hover:border-orange-300"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Details</span>
                </button>
              </div>

              {/* Equipment Highlight Box */}
              {(() => {
                const hasEquipment = Boolean(lead.panel || lead.inverter || lead.structure || lead.otherMaterials);
                return (
                  <div className="mb-4 bg-orange-50/60 border border-orange-200/80 rounded-xl p-3.5 min-w-0">
                    <div className="flex items-center justify-between mb-2.5 flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <p className="text-[10px] font-bold text-orange-800 uppercase tracking-wider flex items-center gap-1.5">
                          <Sun className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          <span>Solar System & Equipment Specifications</span>
                        </p>
                        {(lead.loadGroupName || lead.loadGroup?.name) && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 border border-orange-200">
                            ⚡ Kit: {lead.loadGroupName || lead.loadGroup?.name}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleOpenEditCustomer}
                        className="text-[11px] font-semibold text-orange-700 hover:text-orange-900 flex items-center gap-1 underline underline-offset-2 shrink-0"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>{hasEquipment ? 'Edit Materials' : '+ Add Materials Anytime'}</span>
                      </button>
                    </div>

                    {!hasEquipment && (
                      <div className="bg-white/80 border border-orange-200/60 rounded-lg p-3 text-xs text-orange-900 flex flex-wrap items-center justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Package className="w-4 h-4 text-orange-500 flex-shrink-0" />
                          <span>Materials not specified yet. You can add panels, inverters, structures, or BOS equipment anytime.</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenEditCustomer}
                          className="btn-primary py-1 px-2.5 text-xs whitespace-nowrap"
                        >
                          + Add Materials
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                      <div className="bg-white p-2.5 rounded-lg border border-orange-100 shadow-2xs min-w-0">
                        <div className="flex items-center gap-1 text-orange-600 mb-0.5">
                          <Zap className="w-3 h-3 shrink-0" />
                          <span className="text-[10px] font-bold uppercase truncate">Capacity</span>
                        </div>
                        <p className="font-bold text-gray-900 break-words">{lead.systemSize || 'Standard'}</p>
                      </div>

                      <div className="bg-white p-2.5 rounded-lg border border-orange-100 shadow-2xs min-w-0">
                        <div className="flex items-center gap-1 text-orange-600 mb-0.5">
                          <Sun className="w-3 h-3 shrink-0" />
                          <span className="text-[10px] font-bold uppercase truncate">Solar Panel</span>
                        </div>
                        <p className="font-bold text-gray-900 break-words" title={lead.panel || 'Not specified'}>{lead.panel || '—'}</p>
                      </div>

                      <div className="bg-white p-2.5 rounded-lg border border-orange-100 shadow-2xs min-w-0">
                        <div className="flex items-center gap-1 text-orange-600 mb-0.5">
                          <Zap className="w-3 h-3 shrink-0" />
                          <span className="text-[10px] font-bold uppercase truncate">Inverter</span>
                        </div>
                        <p className="font-bold text-gray-900 break-words" title={lead.inverter || 'Not specified'}>{lead.inverter || '—'}</p>
                      </div>

                      <div className="bg-white p-2.5 rounded-lg border border-orange-100 shadow-2xs min-w-0">
                        <div className="flex items-center gap-1 text-orange-600 mb-0.5">
                          <Layers className="w-3 h-3 shrink-0" />
                          <span className="text-[10px] font-bold uppercase truncate">Structure</span>
                        </div>
                        <p className="font-bold text-gray-900 break-words" title={lead.structure || 'Not specified'}>{lead.structure || '—'}</p>
                      </div>
                    </div>

                    {lead.otherMaterials && (
                      <div className="mt-2.5 bg-white p-2.5 rounded-lg border border-orange-100 shadow-2xs text-xs">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <Package className="w-3.5 h-3.5 text-orange-600 flex-shrink-0 mt-0.5" />
                          <div className="min-w-0 break-words">
                            <span className="text-[10px] font-bold uppercase text-orange-700 mr-1.5">Other Materials & BOS:</span>
                            <span className="text-gray-800 font-medium break-words">{lead.otherMaterials}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                {[
                  { icon: User, label: 'Name', value: lead.name },
                  { icon: Phone, label: 'Phone', value: lead.phone },
                  { icon: Mail, label: 'Email', value: lead.email || '—' },
                  { icon: CreditCard, label: 'PAN Card Number', value: lead.panNumber || '—' },
                  { icon: CreditCard, label: 'Aadhaar Number', value: lead.aadhaarNumber || '—' },
                  { icon: MapPin, label: 'City', value: lead.city || '—' },
                  { icon: MapPin, label: 'Address', value: lead.address || '—' },
                  { icon: IndianRupee, label: 'Plant Cost', value: plantCost ? `₹${plantCost.toLocaleString('en-IN')}` : '—' },
                  { icon: User, label: 'Source', value: lead.source || 'Manual' },
                  { icon: User, label: 'Referral Name', value: lead.referralName || '—' },
                  { icon: User, label: 'Created By', value: lead.createdBy?.name || '—' },
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-start gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs text-gray-400">{label}</p>
                      <p className="text-gray-700 font-medium break-words">{value}</p>
                    </div>
                  </div>
                ))}
              </div>
              {lead.requirements && (
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <p className="text-xs text-gray-400 mb-1">Requirements</p>
                  <p className="text-sm text-gray-700">{lead.requirements}</p>
                </div>
              )}
            </div>

            {/* Customer Documents */}
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-700 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-solar-500" /> Customer Documents
                </h3>
                <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2.5 py-1 rounded-full">
                  {Object.keys(lead.documents || {}).filter(k => lead.documents[k]?.url).length} / 6 Uploaded
                </span>
              </div>

              <div className="grid md:grid-cols-2 gap-3 text-sm">
                {DOCUMENT_SLOTS.map((slot) => {
                  const Icon = slot.icon;
                  const doc = lead.documents?.[slot.id];
                  const hasDoc = Boolean(doc && doc.url);
                  const isUploading = uploadingDoc === slot.id;

                  return (
                    <div
                      key={slot.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                        hasDoc ? 'bg-emerald-50/40 border-emerald-200' : 'bg-gray-50/80 border-gray-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`p-2 rounded-lg flex-shrink-0 ${hasDoc ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-500'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-gray-800 truncate">{slot.label}</p>
                          <p className="text-[11px] text-gray-500 truncate">
                            {hasDoc ? (doc.originalName || 'Uploaded Document') : 'Not uploaded'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {hasDoc && (
                          <button
                            type="button"
                            onClick={() => setLightbox(doc.url)}
                            className="btn-secondary py-1 px-2 text-xs flex items-center gap-1"
                            title="View document"
                          >
                            <Eye className="w-3.5 h-3.5 text-gray-600" />
                            <span>View</span>
                          </button>
                        )}

                        <label className="btn-secondary py-1 px-2 text-xs cursor-pointer flex items-center gap-1 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200">
                          <Upload className="w-3.5 h-3.5 text-gray-600" />
                          <span>{isUploading ? 'Uploading...' : hasDoc ? 'Update' : 'Upload'}</span>
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,.pdf"
                            disabled={isUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadDoc(slot.id, file);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <div className="card">
              <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-solar-500" /> Notes ({lead.notes?.length || 0})
              </h3>

              <div className="mb-4">
                <div className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    className="input flex-1 min-w-0"
                    placeholder="Add a note..."
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !addingNote && handleAddNote()}
                  />
                  <button
                    type="button"
                    className="btn-secondary px-3"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={addingNote || noteImages.length >= MAX_NOTE_IMAGES}
                    title={`Attach images (up to ${MAX_NOTE_IMAGES})`}
                  >
                    <ImagePlus className="w-4 h-4" />
                  </button>
                  <button className="btn-primary" onClick={handleAddNote} disabled={addingNote || (!note.trim() && noteImages.length === 0)}>
                    {addingNote ? 'Adding...' : 'Add'}
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleSelectFiles}
                />

                {noteImages.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {noteImages.map((img, i) => (
                      <div key={i} className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
                        <img src={img.previewUrl} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeNoteImage(i)}
                          className="absolute top-0.5 right-0.5 bg-black/60 hover:bg-black/80 text-white rounded-full p-0.5"
                          aria-label="Remove image"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {noteImages.length > 0 && (
                  <p className="text-xs text-gray-400 mt-1">
                    {noteImages.length}/{MAX_NOTE_IMAGES} images attached · they'll be compressed before upload
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {lead.notes?.length === 0 && <p className="text-sm text-gray-400 text-center py-4">No notes yet</p>}
                {[...( lead.notes || [])].reverse().map((n, i) => (
                  <div key={n._id || i} className="bg-gray-50 rounded-lg p-3 group">
                    <div className="flex items-start justify-between gap-2">
                      {n.text ? (
                        <p className="text-sm text-gray-700 whitespace-pre-wrap break-words flex-1">{n.text}</p>
                      ) : (
                        <p className="text-sm text-gray-400 italic flex-1">Image{(n.images?.length || 0) > 1 ? 's' : ''}</p>
                      )}
                      {canDeleteNote(n) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n._id)}
                          className="opacity-0 group-hover:opacity-100 transition text-gray-400 hover:text-red-500 p-1"
                          title="Delete note"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {n.images && n.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {n.images.map((img, j) => (
                          <button
                            key={j}
                            type="button"
                            onClick={() => setLightbox(img.url)}
                            className="block w-24 h-24 rounded-lg overflow-hidden border border-gray-200 bg-white hover:opacity-90"
                          >
                            <img src={img.url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}

                    <p className="text-xs text-gray-400 mt-2">{n.addedBy?.name} · {new Date(n.date).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column - Stage History & Assignee */}
          <div className="space-y-5 min-w-0">
            <div className="card">
              <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-solar-500" /> Stage History
              </h3>
              <div className="space-y-3">
                {(lead.stageHistory || []).map((h, i, arr) => {
                  const dur = stageDuration(arr, i);
                  const isCurrent = i === arr.length - 1;
                  const pts = 5 - dur;
                  return (
                    <div key={i} className="relative pl-4 border-l-2" style={{ borderColor: isCurrent ? ORANGE : '#e5e7eb' }}>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <div className={`badge ${stageColors[h.stage] || 'bg-gray-100 text-gray-600'}`}>{h.stage}</div>
                        {isCurrent && <span style={{ fontSize:'.68rem', fontWeight:700, color:ORANGE, background:'rgba(247,148,29,.1)', padding:'1px 7px', borderRadius:99 }}>CURRENT</span>}
                        {!isCurrent && (
                          <span style={{ fontSize:'.68rem', fontWeight:700, color: pts > 0 ? '#10b981' : pts === 0 ? '#f59e0b' : '#f43f5e', background: pts > 0 ? 'rgba(16,185,129,.08)' : pts === 0 ? 'rgba(245,158,11,.08)' : 'rgba(244,63,94,.08)', padding:'1px 7px', borderRadius:99 }}>
                            {pts > 0 ? `+${pts} pts` : pts === 0 ? '0 pts' : `${pts} pts`} · {dur}d
                          </span>
                        )}
                      </div>
                      {h.assignedTo && <p className="text-xs text-gray-600">→ {h.assignedTo.name}</p>}
                      {h.movedBy?.name && <p className="text-xs text-gray-500">by {h.movedBy.name}</p>}
                      {h.note && <p className="text-xs text-gray-500 italic">"{h.note}"</p>}
                      <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1">
                        <Calendar size={9}/>
                        {new Date(h.date).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
                        {' · '}
                        {new Date(h.date).toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit' })}
                      </p>
                    </div>
                  );
                }).reverse()}
              </div>
            </div>

            <div className="card">
              <h3 className="font-semibold text-gray-700 mb-3">Assigned To</h3>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-solar-100 rounded-full flex items-center justify-center text-solar-700 font-bold">
                  {lead.assignedTo?.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <div>
                  <p className="font-medium text-gray-800">{lead.assignedTo?.name || 'Unassigned'}</p>
                  <p className="text-xs text-gray-400">{lead.assignedTo?.email}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Image lightbox */}
        {lightbox && (
          <div
            className="fixed inset-0 bg-black/85 flex items-center justify-center z-[100] p-4"
            onClick={() => setLightbox(null)}
          >
            <button
              type="button"
              className="absolute top-4 right-4 text-white/80 hover:text-white p-2"
              onClick={() => setLightbox(null)}
              aria-label="Close"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={lightbox}
              alt=""
              className="max-w-full max-h-full rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}

        {/* Record Payment Modal for Admin & Employees */}
        {showPaymentModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                    <Banknote className="w-5 h-5 text-emerald-600" /> Record Payment
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Customer: <span className="font-semibold text-gray-800">{lead.name}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddPayment} className="space-y-4">
                <div>
                  <label className="label">Payment Amount (₹) *</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 font-bold">₹</span>
                    <input
                      className="input pl-8 font-semibold text-base"
                      type="number"
                      min="1"
                      required
                      placeholder="e.g. 50000"
                      value={payAmount}
                      onChange={e => setPayAmount(e.target.value)}
                      autoFocus
                    />
                  </div>
                  {remainingBalance > 0 && (
                    <p className="text-[11px] text-gray-500 mt-1">
                      Current balance pending: <span className="font-bold text-amber-700">₹{remainingBalance.toLocaleString('en-IN')}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="label">Payment Method *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPayMethod('cash')}
                      className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 font-bold text-xs transition-all ${
                        payMethod === 'cash'
                          ? 'bg-emerald-500 text-white border-emerald-600 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <Banknote className="w-4 h-4" />
                      <span>Cash</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayMethod('account')}
                      className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 font-bold text-xs transition-all ${
                        payMethod === 'account'
                          ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Bank Account</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="label">Payment Date</label>
                  <input
                    className="input"
                    type="date"
                    value={payDate}
                    onChange={e => setPayDate(e.target.value)}
                  />
                </div>

                <div>
                  <label className="label">Note / Reference (optional)</label>
                  <input
                    className="input"
                    placeholder="e.g. Advance token, Cheque #123, UPI Txn ID"
                    value={payNote}
                    onChange={e => setPayNote(e.target.value)}
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    className="btn-secondary flex-1 justify-center"
                    onClick={() => setShowPaymentModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary flex-1 justify-center gap-2"
                    disabled={submittingPayment}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submittingPayment ? 'Recording...' : 'Save Payment'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit Plant Cost Modal */}
        {showCostModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-orange-500" /> Set / Update Plant Cost
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCostModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleUpdatePlantCost} className="space-y-4">
                <div>
                  <label className="label">Total Plant Cost (₹) *</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 font-bold">₹</span>
                    <input
                      className="input pl-8 font-semibold text-base"
                      type="number"
                      min="0"
                      required
                      placeholder="e.g. 250000"
                      value={editCost}
                      onChange={e => setEditCost(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    System Size: <span className="font-semibold text-gray-700">{lead.systemSize || 'Not specified'}</span>
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    className="btn-secondary flex-1 justify-center"
                    onClick={() => setShowCostModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary flex-1 justify-center gap-2"
                    disabled={updatingCost}
                  >
                    <span>{updatingCost ? 'Saving...' : 'Save Plant Cost'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Move Stage Modal */}
        {showMoveModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-4 sm:p-6">
              <h3 className="font-bold text-gray-900 text-lg mb-4 flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-solar-500" /> Move Lead Stage
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="label">Select Stage</label>
                  <select className="input" value={moveStage} onChange={e => setMoveStage(e.target.value)}>
                    {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Assign To</label>
                  <select className="input" value={moveUser} onChange={e => setMoveUser(e.target.value)}>
                    <option value="">Keep current ({lead.assignedTo?.name || 'None'})</option>
                    {assignees.map(u => <option key={u._id} value={u._id}>{u.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Note (optional)</label>
                  <input className="input" value={moveNote} onChange={e => setMoveNote(e.target.value)} placeholder="Reason for moving..." />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button className="btn-secondary flex-1 justify-center" onClick={() => setShowMoveModal(false)}>Cancel</button>
                <button className="btn-primary flex-1 justify-center" onClick={handleMove} disabled={moving}>
                  {moving ? 'Moving...' : 'Confirm Move'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Customer & System Details Modal */}
        {showEditCustomerModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 my-auto animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
                <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2">
                  <Edit2 className="w-5 h-5 text-orange-500" /> Edit Customer & System Details
                </h3>
                <button
                  type="button"
                  onClick={() => setShowEditCustomerModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveCustomerDetails} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="label">Customer Name *</label>
                    <input
                      className="input"
                      required
                      value={customerForm.name}
                      onChange={e => setCustomerForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. Ramesh Kumar"
                    />
                  </div>
                  <div>
                    <label className="label">Phone Number *</label>
                    <input
                      className="input"
                      required
                      value={customerForm.phone}
                      onChange={e => setCustomerForm(p => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98765 43210"
                    />
                  </div>
                  <div>
                    <label className="label">Email Address</label>
                    <input
                      className="input"
                      type="email"
                      value={customerForm.email}
                      onChange={e => setCustomerForm(p => ({ ...p, email: e.target.value }))}
                      placeholder="ramesh@example.com"
                    />
                  </div>
                  <div>
                    <label className="label">City</label>
                    <input
                      className="input"
                      value={customerForm.city}
                      onChange={e => setCustomerForm(p => ({ ...p, city: e.target.value }))}
                      placeholder="Kanpur"
                    />
                  </div>
                  <div>
                    <label className="label">PAN Number</label>
                    <input
                      className="input uppercase"
                      value={customerForm.panNumber}
                      onChange={e => setCustomerForm(p => ({ ...p, panNumber: e.target.value.toUpperCase() }))}
                      placeholder="ABCDE1234F"
                      maxLength={10}
                    />
                  </div>
                  <div>
                    <label className="label">Aadhaar Number</label>
                    <input
                      className="input"
                      value={customerForm.aadhaarNumber}
                      onChange={e => setCustomerForm(p => ({ ...p, aadhaarNumber: e.target.value }))}
                      placeholder="1234 5678 9012"
                      maxLength={14}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Full Address</label>
                    <input
                      className="input"
                      value={customerForm.address}
                      onChange={e => setCustomerForm(p => ({ ...p, address: e.target.value }))}
                      placeholder="House No., Street, Landmark"
                    />
                  </div>
                </div>

                {/* Equipment & System Specifications */}
                <div className="bg-orange-50/50 border border-orange-200 rounded-xl p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="font-bold text-xs text-orange-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-orange-600" />
                      <span>Solar System & Load Management</span>
                    </h4>

                    {/* Mode Toggle Buttons */}
                    <div className="inline-flex rounded-lg p-0.5 bg-white border border-orange-200 text-[10.5px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setCustomerLoadMode('group')}
                        className={`px-2.5 py-1 rounded transition-all ${
                          customerLoadMode === 'group'
                            ? 'bg-orange-500 text-white font-bold shadow-2xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        ⚡ Use Load Group
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerLoadMode('manual');
                          setCustomerForm(p => ({ ...p, loadGroup: '', loadGroupName: '' }));
                        }}
                        className={`px-2.5 py-1 rounded transition-all ${
                          customerLoadMode === 'manual'
                            ? 'bg-orange-500 text-white font-bold shadow-2xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        ✍️ Edit Manually
                      </button>
                    </div>
                  </div>

                  {customerLoadMode === 'group' && loadGroups.length > 0 && (
                    <div className="p-2.5 bg-white border border-orange-200/90 rounded-lg space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1">
                          ⚡ Select Load Group (BOM Kit):
                        </span>
                        <span className="text-[10px] text-gray-400">Picks decided standard components</span>
                      </div>
                      <select
                        className="input text-xs bg-white py-1 px-2 font-semibold text-gray-800"
                        value={customerForm.loadGroup || ''}
                        onChange={(e) => {
                          const g = loadGroups.find(lg => lg._id === e.target.value);
                          if (g) applyLoadGroupToCustomer(g);
                        }}
                      >
                        <option value="">-- Choose a Load Group Kit --</option>
                        {loadGroups.map(lg => (
                          <option key={lg._id} value={lg._id}>
                            {lg.load} — {lg.name} ({lg.systemType || 'On-Grid'}) • ₹{(lg.totalEstimatedCost || 0).toLocaleString('en-IN')}
                          </option>
                        ))}
                      </select>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {loadGroups.map(lg => (
                          <button
                            key={lg._id}
                            type="button"
                            onClick={() => applyLoadGroupToCustomer(lg)}
                            className={`text-[10.5px] py-0.5 px-2 font-bold rounded border transition-all ${
                              customerForm.loadGroup === lg._id
                                ? 'bg-orange-500 text-white border-orange-600 shadow-2xs'
                                : 'bg-orange-50/50 text-gray-700 border-orange-200 hover:border-orange-500 hover:bg-orange-100'
                            }`}
                            title={`Apply decided components for ${lg.name}`}
                          >
                            {lg.load} ({lg.name})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="label text-[11px]">System Size / Capacity</label>
                      <input
                        className="input bg-white"
                        value={customerForm.systemSize}
                        onChange={e => setCustomerForm(p => ({ ...p, systemSize: e.target.value }))}
                        placeholder="e.g. 3 kW, 5 kW"
                      />
                    </div>
                    <div>
                      <label className="label text-[11px]">Solar Panel Model</label>
                      <input
                        className="input bg-white"
                        list="modalPanelList"
                        value={customerForm.panel}
                        onChange={e => setCustomerForm(p => ({ ...p, panel: e.target.value }))}
                        placeholder="e.g. Adani 550W Mono PERC"
                      />
                      <datalist id="modalPanelList">
                        {stockItems.filter(i => i.category === 'Solar Panel').map(i => (
                          <option key={i._id} value={i.name} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="label text-[11px]">Inverter Model</label>
                      <input
                        className="input bg-white"
                        list="modalInverterList"
                        value={customerForm.inverter}
                        onChange={e => setCustomerForm(p => ({ ...p, inverter: e.target.value }))}
                        placeholder="e.g. Solis 5kW On-Grid Inverter"
                      />
                      <datalist id="modalInverterList">
                        {stockItems.filter(i => i.category === 'Inverter').map(i => (
                          <option key={i._id} value={i.name} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="label text-[11px]">Mounting Structure Type</label>
                      <input
                        className="input bg-white"
                        list="modalStructureList"
                        value={customerForm.structure}
                        onChange={e => setCustomerForm(p => ({ ...p, structure: e.target.value }))}
                        placeholder="e.g. GI High-Rise Elevated Structure"
                      />
                      <datalist id="modalStructureList">
                        {stockItems.filter(i => i.category === 'Structure').map(i => (
                          <option key={i._id} value={i.name} />
                        ))}
                      </datalist>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="label text-[11px] flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Package className="w-3.5 h-3.5 text-gray-500" />
                          Other Materials & BOS
                        </span>
                        <span className="text-[10px] text-gray-400 font-normal">Optional</span>
                      </label>
                      <input
                        className="input bg-white"
                        value={customerForm.otherMaterials}
                        onChange={e => setCustomerForm(p => ({ ...p, otherMaterials: e.target.value }))}
                        placeholder="e.g. Havells ACDB/DCDB, 4mm DC Cables, Earthing kit, Batteries"
                      />
                      <p className="text-[10px] text-gray-400 mt-1">Cables, distribution boxes, protection devices, earthing, etc. Can be added or edited anytime.</p>
                    </div>
                  </div>

                  {/* Quick BOS material chips */}
                  <div className="pt-1 border-t border-orange-200/60">
                    <span className="text-[10px] font-bold text-orange-900 block mb-1">
                      + Quick Append BOS Materials:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {[
                        'Havells ACDB/DCDB',
                        '4mm DC Solar Wire (50m)',
                        'Chemical Earthing Kit',
                        'Lightning Arrester',
                        'Net Meter',
                        '150Ah Battery',
                      ].map(mat => (
                        <button
                          key={mat}
                          type="button"
                          onClick={() => appendMaterialToCustomer(mat)}
                          className="text-[10px] py-0.5 px-1.5 bg-white text-gray-700 font-semibold rounded border border-orange-200 hover:border-orange-500 hover:bg-orange-50"
                        >
                          + {mat}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="label">Referral Name</label>
                    <input
                      className="input"
                      value={customerForm.referralName}
                      onChange={e => setCustomerForm(p => ({ ...p, referralName: e.target.value }))}
                      placeholder="Referral person / partner name"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Requirements / Notes</label>
                    <textarea
                      className="input"
                      rows={2}
                      value={customerForm.requirements}
                      onChange={e => setCustomerForm(p => ({ ...p, requirements: e.target.value }))}
                      placeholder="Special requirements, rooftop details, etc."
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    className="btn-secondary flex-1 justify-center"
                    onClick={() => setShowEditCustomerModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary flex-1 justify-center gap-2"
                    disabled={savingCustomer}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{savingCustomer ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Customer Receipt & Statement Modal */}
        {showReceiptModal && (
          <CustomerReceiptModal
            lead={lead}
            singlePayment={receiptModalPayment}
            onClose={() => {
              setShowReceiptModal(false);
              setReceiptModalPayment(null);
            }}
          />
        )}
      </div>
    </Layout>
  );
}
