import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, Target, Trash2, Printer, Calendar, X } from 'lucide-react';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import PaginationBar from '../../components/PaginationBar';
import CustomerReceiptModal from '../../components/CustomerReceiptModal';
import { printAllLeadsReport } from '../../utils/printReceipt';
import toast from 'react-hot-toast';
import { showApiError } from '../../utils/apiError';
import { useAuth } from '../../context/AuthContext';
import { useDataCache } from '../../context/DataCacheContext';

const STAGES = ['Lead', 'Calling', 'Visit', 'Filing', 'Loan Filing', 'Loan Process', 'Loan Release', 'Installation', 'Kesco Filing', 'Kesco Process', 'Meter Install', 'Subsidy Apply', 'Subsidy Release', 'Commission'];
const PAGE_SIZE = 20;

const stageColors = {
  'Lead': 'bg-gray-100 text-gray-700',
  'Calling': 'bg-blue-100 text-blue-700',
  'Visit': 'bg-purple-100 text-purple-700',
  'Filing': 'bg-yellow-100 text-yellow-700',
  'Loan Filing': 'bg-orange-100 text-orange-700',
  'Loan Process': 'bg-orange-200 text-orange-800',
  'Loan Release': 'bg-green-100 text-green-700',
  'Installation': 'bg-green-200 text-green-800',
  'Kesco Filing': 'bg-teal-100 text-teal-700',
  'Kesco Process': 'bg-cyan-100 text-cyan-700',
  'Meter Install': 'bg-indigo-100 text-indigo-700',
  'Subsidy Apply': 'bg-teal-200 text-teal-800',
  'Subsidy Release': 'bg-cyan-200 text-cyan-800',
  'Commission': 'bg-emerald-100 text-emerald-800',
};

export default function Leads() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [stageFilter, setStageFilter] = useState(() => searchParams.get('stage') || '');
  const [startDate, setStartDate] = useState(() => searchParams.get('startDate') || '');
  const [endDate, setEndDate] = useState(() => searchParams.get('endDate') || '');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [printingAll, setPrintingAll] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [receiptLead, setReceiptLead] = useState(null);
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { fetchLeadsPage, removeLead, removeLeads } = useDataCache();
  const fetchId = useRef(0);

  useEffect(() => {
    setStageFilter(searchParams.get('stage') || '');
    setStartDate(searchParams.get('startDate') || '');
    setEndDate(searchParams.get('endDate') || '');
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [stageFilter, debouncedSearch, startDate, endDate]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [page, stageFilter, debouncedSearch, startDate, endDate]);

  const pageLeadIds = useMemo(() => leads.map((l) => l._id), [leads]);
  const allPageSelected = pageLeadIds.length > 0 && pageLeadIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageLeadIds.some((id) => selectedIds.has(id));
  const selectedCount = selectedIds.size;

  const reloadPage = useCallback(async (force = true) => {
    const data = await fetchLeadsPage({
      page,
      limit: PAGE_SIZE,
      stage: stageFilter,
      search: debouncedSearch,
      startDate,
      endDate,
      force,
    });
    setLeads(data.leads);
    setPagination(data.pagination);
    setSelectedIds(new Set());
    if (data.leads.length === 0 && data.pagination.hasPrev) {
      setPage((p) => p - 1);
    }
    return data;
  }, [page, stageFilter, debouncedSearch, startDate, endDate, fetchLeadsPage]);

  const loadPage = useCallback(async () => {
    const id = ++fetchId.current;
    setLoading(true);
    try {
      const data = await fetchLeadsPage({
        page,
        limit: PAGE_SIZE,
        stage: stageFilter,
        search: debouncedSearch,
        startDate,
        endDate,
      });
      if (id !== fetchId.current) return;
      setLeads(data.leads);
      setPagination(data.pagination);
    } catch (err) {
      showApiError(err, 'Could not load leads.');
    } finally {
      if (id === fetchId.current) setLoading(false);
    }
  }, [page, stageFilter, debouncedSearch, startDate, endDate, fetchLeadsPage]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const updateUrlParams = useCallback((updates) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(updates).forEach(([key, value]) => {
        if (value) {
          next.set(key, value);
        } else {
          next.delete(key);
        }
      });
      return next;
    });
  }, [setSearchParams]);

  const handleStageChange = (stage) => {
    setStageFilter(stage);
    updateUrlParams({ stage });
  };

  const handleStartDateChange = (val) => {
    setStartDate(val);
    updateUrlParams({ startDate: val });
  };

  const handleEndDateChange = (val) => {
    setEndDate(val);
    updateUrlParams({ endDate: val });
  };

  const handleQuickPreset = (preset) => {
    const today = new Date();
    const formatYMD = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    let start = '';
    let end = '';

    if (preset === 'today') {
      start = formatYMD(today);
      end = formatYMD(today);
    } else if (preset === 'yesterday') {
      const yest = new Date(today);
      yest.setDate(yest.getDate() - 1);
      start = formatYMD(yest);
      end = formatYMD(yest);
    } else if (preset === 'thisWeek') {
      const d = new Date(today);
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(today.setDate(diff));
      start = formatYMD(monday);
      end = formatYMD(new Date());
    } else if (preset === 'thisMonth') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      start = formatYMD(firstDay);
      end = formatYMD(today);
    }

    setStartDate(start);
    setEndDate(end);
    updateUrlParams({ startDate: start, endDate: end });
  };

  const clearDates = () => {
    setStartDate('');
    setEndDate('');
    updateUrlParams({ startDate: '', endDate: '' });
  };

  const toggleSelectAll = () => {
    if (allPageSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(pageLeadIds));
    }
  };

  const toggleSelectOne = (e, id) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDelete = async (e, lead) => {
    e.stopPropagation();
    if (!window.confirm(`Delete lead "${lead.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/leads/${lead._id}`);
      removeLead(lead._id);
      toast.success('Lead deleted');
      await reloadPage();
    } catch (err) {
      showApiError(err, 'Could not delete lead.');
    }
  };

  const handleBulkDelete = async () => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    const label = allPageSelected && ids.length === pageLeadIds.length
      ? `all ${ids.length} lead(s) on this page`
      : `${ids.length} selected lead(s)`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;

    setBulkDeleting(true);
    try {
      const res = await api.post('/leads/bulk-delete', { ids });
      removeLeads(ids);
      toast.success(res.data.message || `${ids.length} lead(s) deleted`);
      await reloadPage();
    } catch (err) {
      showApiError(err, 'Could not delete selected leads.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handlePrintAllLeads = async () => {
    setPrintingAll(true);
    try {
      let allLeads = leads;
      if (pagination && pagination.total > leads.length) {
        const res = await api.get('/leads', {
          params: {
            page: 1,
            limit: 10000,
            stage: stageFilter || undefined,
            search: debouncedSearch || undefined,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
          },
        });
        allLeads = res.data.leads || [];
      }
      if (!allLeads.length) {
        toast.error('No leads available to print.');
        return;
      }
      printAllLeadsReport(allLeads, {
        stage: stageFilter,
        search: debouncedSearch,
        startDate,
        endDate,
      });
    } catch (err) {
      showApiError(err, 'Could not load all leads for printing.');
    } finally {
      setPrintingAll(false);
    }
  };

  return (
    <Layout module="crm">
      <div className="p-4 sm:p-6">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <h1 className="text-2xl font-bold text-gray-900">
            {stageFilter ? `${stageFilter} Leads` : 'All Leads'}
          </h1>
          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && selectedCount > 0 && (
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={bulkDeleting || loading}
                className="btn-danger gap-2"
              >
                <Trash2 className="w-4 h-4" />
                {bulkDeleting
                  ? 'Deleting…'
                  : allPageSelected && selectedCount === pageLeadIds.length
                    ? `Delete all on page (${selectedCount})`
                    : `Delete selected (${selectedCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={handlePrintAllLeads}
              disabled={loading || printingAll || leads.length === 0}
              className="btn-secondary gap-2"
              title="Print all available leads formatted as individual statements"
            >
              <Printer className="w-4 h-4 text-solar-600" />
              <span>{printingAll ? 'Preparing…' : 'Print All Leads'}</span>
            </button>
            <button onClick={() => navigate('/crm/leads/new')} className="btn-primary">
              <Plus className="w-4 h-4" /> New Lead
            </button>
          </div>
        </div>

        <div className="card mb-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                className="input pl-9"
                placeholder="Search by name, phone, city, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="input md:w-52"
              value={stageFilter}
              onChange={(e) => handleStageChange(e.target.value)}
            >
              <option value="">All Stages</option>
              {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-gray-600 flex items-center gap-1.5 mr-1">
                <Calendar className="w-3.5 h-3.5 text-solar-500" /> Date:
              </span>
              <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                <span className="text-gray-400">From</span>
                <input
                  type="date"
                  className="input py-1.5 px-2.5 text-xs w-full sm:w-36"
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
                <span className="text-gray-400">To</span>
                <input
                  type="date"
                  className="input py-1.5 px-2.5 text-xs w-full sm:w-36"
                  value={endDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickPreset('today')}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset('yesterday')}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                Yesterday
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset('thisWeek')}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() => handleQuickPreset('thisMonth')}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                This Month
              </button>
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={clearDates}
                  className="btn-secondary py-1 px-2.5 text-xs text-red-600 hover:bg-red-50 hover:border-red-200"
                  title="Clear date filter"
                >
                  <X className="w-3.5 h-3.5 inline mr-1" /> Clear
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-sm text-gray-500">
                {pagination
                  ? `${pagination.total} lead${pagination.total !== 1 ? 's' : ''} found`
                  : 'Loading…'}
              </p>
              {(startDate || endDate) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-solar-50 text-solar-700 border border-solar-200">
                  <Calendar className="w-3 h-3 text-solar-500" />
                  {startDate || '…'} to {endDate || 'Now'}
                </span>
              )}
              {isAdmin && selectedCount > 0 && (
                <span className="text-sm font-semibold text-solar-600">
                  {selectedCount} selected
                </span>
              )}
            </div>
            {pagination && pagination.totalPages > 1 && (
              <p className="text-sm text-gray-400">Page {page} of {pagination.totalPages}</p>
            )}
          </div>
          {loading && leads.length === 0 ? (
            <div className="text-center py-12 text-gray-400">Loading leads...</div>
          ) : leads.length === 0 ? (
            <div className="text-center py-12">
              <Target className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">No leads found</p>
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className={`md:hidden space-y-3 transition-opacity ${loading ? 'opacity-50' : ''}`}>
                {isAdmin && leads.length > 0 && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 pb-2 border-b border-gray-100">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded border-gray-300 text-solar-500 focus:ring-solar-400"
                    />
                    Select all on this page
                  </label>
                )}
                {leads.map((lead) => {
                  const isSelected = selectedIds.has(lead._id);
                  const specs = [lead.systemSize, lead.panel, lead.inverter, lead.structure, lead.otherMaterials].filter(Boolean).join(' · ');
                  return (
                    <div
                      key={lead._id}
                      onClick={() => navigate(`/crm/leads/${lead._id}`)}
                      className={`rounded-xl border p-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-solar-50/80 border-solar-300' : 'bg-white border-gray-200 hover:border-solar-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {isAdmin && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => toggleSelectOne(e, lead._id)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Select ${lead.name}`}
                              className="w-4 h-4 mt-1 rounded border-gray-300 text-solar-500 focus:ring-solar-400 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 truncate">{lead.name}</p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {lead.phone}{lead.city ? ` · ${lead.city}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className={`badge shrink-0 ${stageColors[lead.stage] || 'bg-gray-100 text-gray-600'}`}>
                          {lead.stage}
                        </span>
                      </div>

                      {specs && (
                        <p className="text-[11px] text-gray-500 mt-2 truncate">{specs}</p>
                      )}

                      <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-gray-100 text-xs">
                        <div className="min-w-0">
                          {lead.plantCost > 0 ? (
                            <span className="font-bold text-gray-800">
                              ₹{Number(lead.plantCost).toLocaleString('en-IN')}
                              {lead.totalPaid > 0 && (
                                <span className="text-emerald-600 font-semibold ml-1.5">
                                  (₹{Number(lead.totalPaid).toLocaleString('en-IN')} paid)
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-gray-400">
                              {lead.assignedTo?.name ? `Assigned: ${lead.assignedTo.name}` : new Date(lead.createdAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setReceiptLead(lead)}
                            className="btn-secondary p-1.5 hover:text-orange-600 hover:bg-orange-50"
                            title="Print / Download receipt & statement"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => handleDelete(e, lead)}
                              className="btn-danger p-1.5"
                              title="Delete lead"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className={`hidden md:block overflow-x-auto transition-opacity ${loading ? 'opacity-50' : ''}`}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-gray-100">
                      {isAdmin && (
                        <th className="py-3 px-3 w-10">
                          <input
                            type="checkbox"
                            checked={allPageSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = somePageSelected && !allPageSelected;
                            }}
                            onChange={toggleSelectAll}
                            onClick={(e) => e.stopPropagation()}
                            aria-label="Select all leads on this page"
                            className="w-4 h-4 rounded border-gray-300 text-solar-500 focus:ring-solar-400 cursor-pointer"
                          />
                        </th>
                      )}
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Customer</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Phone</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">City</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Plant Cost</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Stage</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Assigned To</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Created By</th>
                      <th className="text-left py-3 px-3 font-semibold text-gray-600">Date</th>
                      <th className="text-right py-3 px-3 font-semibold text-gray-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((lead) => {
                      const isSelected = selectedIds.has(lead._id);
                      return (
                        <tr
                          key={lead._id}
                          onClick={() => navigate(`/crm/leads/${lead._id}`)}
                          className={`border-b border-gray-50 hover:bg-solar-50 cursor-pointer transition-colors ${
                            isSelected ? 'bg-solar-50/80' : ''
                          }`}
                        >
                          {isAdmin && (
                            <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => toggleSelectOne(e, lead._id)}
                                aria-label={`Select ${lead.name}`}
                                className="w-4 h-4 rounded border-gray-300 text-solar-500 focus:ring-solar-400 cursor-pointer"
                              />
                            </td>
                          )}
                          <td className="py-3 px-3">
                            <span className="font-medium text-gray-800 block">{lead.name}</span>
                            {(lead.systemSize || lead.panel || lead.inverter || lead.structure || lead.otherMaterials) && (
                              <span className="text-[10.5px] text-gray-500 block truncate max-w-[200px]" title={[lead.systemSize, lead.panel, lead.inverter, lead.structure, lead.otherMaterials].filter(Boolean).join(' · ')}>
                                {[lead.systemSize, lead.panel, lead.inverter, lead.structure, lead.otherMaterials].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-gray-600">{lead.phone}</td>
                          <td className="py-3 px-3 text-gray-500">{lead.city || '—'}</td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {lead.plantCost > 0 ? (
                              <div>
                                <span className="font-semibold text-gray-800">₹{Number(lead.plantCost).toLocaleString('en-IN')}</span>
                                {lead.totalPaid > 0 && (
                                  <p className="text-[10px] text-emerald-600 font-bold">₹{Number(lead.totalPaid).toLocaleString('en-IN')} paid</p>
                                )}
                              </div>
                            ) : (
                              <span className="text-gray-400 text-xs">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <span className={`badge ${stageColors[lead.stage] || 'bg-gray-100 text-gray-600'}`}>{lead.stage}</span>
                          </td>
                          <td className="py-3 px-3 text-gray-600">{lead.assignedTo?.name || '—'}</td>
                          <td className="py-3 px-3 text-gray-500">{lead.createdBy?.name || '—'}</td>
                          <td className="py-3 px-3 text-gray-400">{new Date(lead.createdAt).toLocaleDateString()}</td>
                          <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                type="button"
                                onClick={() => setReceiptLead(lead)}
                                className="btn-secondary p-1.5 hover:text-orange-600 hover:bg-orange-50"
                                title="Print / Download receipt & statement"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {isAdmin && (
                                <button
                                  onClick={(e) => handleDelete(e, lead)}
                                  className="btn-danger p-1.5"
                                  title="Delete lead"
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
              <PaginationBar
                pagination={pagination}
                page={page}
                onPageChange={setPage}
                loading={loading}
                label="leads"
              />
            </>
          )}
        </div>

        {/* Receipt Modal */}
        {receiptLead && (
          <CustomerReceiptModal
            lead={receiptLead}
            onClose={() => setReceiptLead(null)}
          />
        )}
      </div>
    </Layout>
  );
}
