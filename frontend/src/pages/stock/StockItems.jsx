import { useState, useEffect, useCallback } from 'react';
import { Package, Plus, Edit2, Trash2, X, Search, Printer } from 'lucide-react';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import PaginationBar from '../../components/PaginationBar';
import toast from 'react-hot-toast';
import { showApiError } from '../../utils/apiError';
import { useAuth } from '../../context/AuthContext';
import { useDataCache } from '../../context/DataCacheContext';
import { printHtmlDocument } from '../../utils/printHtml';
import { formatQty } from '../../constants/voucherBill';

const ORANGE = '#f7941d';
const PAGE_SIZE = 20;

function buildPrintHtml(items, now, isAdmin, mode = 'sales') {
  const isPurchaseMode = mode === 'purchase';
  const isSalesMode = mode === 'sales';
  const isAllMode = mode === 'all';

  const title = isPurchaseMode
    ? 'Stock Inventory — Purchase & Cost Valuation Report'
    : isSalesMode
    ? 'Stock Inventory — Sales & Retail Price Catalog'
    : 'Stock Inventory — Master Inventory Report';

  const lowStock = items.filter(i => i.minQuantity > 0 && i.quantity <= i.minQuantity);

  let totalCostValuation = 0;
  let totalSalesValuation = 0;

  const rows = items.map((item, i) => {
    const isLow = item.minQuantity > 0 && item.quantity <= item.minQuantity;
    const qty = Number(item.quantity) || 0;
    const pPrice = Number(item.purchasePrice) || 0;
    const sPrice = Number(item.sellPrice) || 0;
    const costVal = qty * pPrice;
    const salesVal = qty * sPrice;

    totalCostValuation += costVal;
    totalSalesValuation += salesVal;

    if (isPurchaseMode) {
      return `
        <tr>
          <td>${i + 1}</td>
          <td><strong>${item.name}</strong>${item.description ? `<br /><span style="font-size: 10px; color: #888">${item.description}</span>` : ''}</td>
          <td><span class="cat">${item.category}</span></td>
          <td>${item.unit}</td>
          <td class="${isLow ? 'low' : 'ok'}">${formatQty(item.quantity)}</td>
          <td>₹${pPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
          <td style="font-weight: 700; color: #047857;">₹${costVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
          <td>${formatQty(item.minQuantity)}</td>
          <td class="${isLow ? 'low' : 'ok'}">${isLow ? '⚠ Low Stock' : '✓ OK'}</td>
        </tr>`;
    }

    if (isSalesMode) {
      return `
        <tr>
          <td>${i + 1}</td>
          <td><strong>${item.name}</strong>${item.description ? `<br /><span style="font-size: 10px; color: #888">${item.description}</span>` : ''}</td>
          <td><span class="cat">${item.category}</span></td>
          <td>${item.unit}</td>
          <td class="${isLow ? 'low' : 'ok'}">${formatQty(item.quantity)}</td>
          <td>₹${sPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
          <td style="font-weight: 700; color: #ea580c;">₹${salesVal.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
          <td class="${isLow ? 'low' : 'ok'}">${isLow ? '⚠ Low Stock' : '✓ In Stock'}</td>
        </tr>`;
    }

    return `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${item.name}</strong>${item.description ? `<br /><span style="font-size: 10px; color: #888">${item.description}</span>` : ''}</td>
        <td><span class="cat">${item.category}</span></td>
        <td>${item.unit}</td>
        ${isAdmin ? `<td>₹${pPrice.toLocaleString('en-IN')}</td>` : ''}
        <td>₹${sPrice.toLocaleString('en-IN')}</td>
        <td class="${isLow ? 'low' : 'ok'}">${formatQty(item.quantity)}</td>
        <td>${formatQty(item.minQuantity)}</td>
        <td class="${isLow ? 'low' : 'ok'}">${isLow ? '⚠ Low Stock' : '✓ OK'}</td>
      </tr>`;
  }).join('');

  return `
    <div class="header">
      <div>
        <div class="brand">Solar<span>Ji</span></div>
        <div style="font-size: 11px; color: #666; margin-top: 2px">${title}</div>
      </div>
      <div style="text-align: right">
        <div style="font-size: 11px; color: #666">Generated: ${now}</div>
        <div style="font-size: 11px; color: #666">Total Items: ${items.length}</div>
      </div>
    </div>

    <div style="display: flex; gap: 15px; margin-bottom: 14px; background: #f9fafb; padding: 10px 14px; border-radius: 6px; border: 1px solid #e5e7eb; font-size: 11.5px;">
      <div><strong>Total Items:</strong> ${items.length}</div>
      ${isPurchaseMode ? `<div><strong>Total Inventory Valuation at Cost:</strong> <span style="font-weight: 800; color: #047857;">₹${totalCostValuation.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span></div>` : ''}
      ${isSalesMode ? `<div><strong>Total Stock Retail Valuation:</strong> <span style="font-weight: 800; color: #ea580c;">₹${totalSalesValuation.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span></div>` : ''}
      <div><strong>Low Stock Items:</strong> ${lowStock.length}</div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th><th>Item Name</th><th>Category</th><th>Unit</th>
          ${isPurchaseMode ? '<th>Qty In Stock</th><th>Purchase Price</th><th>Total Cost Value</th><th>Min Qty</th><th>Status</th>' : ''}
          ${isSalesMode ? '<th>Qty Available</th><th>Sell Price</th><th>Total Retail Value</th><th>Status</th>' : ''}
          ${isAllMode ? `${isAdmin ? '<th>Purchase Price</th>' : ''}<th>Sell Price</th><th>Qty In Stock</th><th>Min Qty</th><th>Status</th>` : ''}
        </tr>
      </thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr>
          <td colspan="4" style="text-align: right">TOTAL:</td>
          ${isPurchaseMode ? `
            <td></td><td></td>
            <td style="font-weight: 900; color: #047857;">₹${totalCostValuation.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
            <td colspan="2"></td>
          ` : ''}
          ${isSalesMode ? `
            <td></td><td></td>
            <td style="font-weight: 900; color: #ea580c;">₹${totalSalesValuation.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
            <td></td>
          ` : ''}
          ${isAllMode ? `<td colspan="${isAdmin ? 5 : 4}">${items.length} items &nbsp;|&nbsp; ${lowStock.length} low stock</td>` : ''}
        </tr>
      </tfoot>
    </table>`;
}

export default function StockItems() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [lowStock, setLowStock] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const { canManageStockItems } = useAuth();
  const { fetchDashboardStock, invalidateDashboardStock } = useDataCache();

  const emptyForm = { name: '', description: '', category: 'Solar Panel', unit: 'piece', purchasePrice: '', sellPrice: '', quantity: '', minQuantity: 0, imageUrl: '' };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const refreshLowStock = useCallback(async () => {
    const data = await fetchDashboardStock({ force: true });
    if (data?.lowStock) setLowStock(data.lowStock);
  }, [fetchDashboardStock]);

  useEffect(() => {
    refreshLowStock();
  }, [refreshLowStock]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/stock/items', {
        params: { page, limit: PAGE_SIZE, search: debouncedSearch || undefined },
      });
      setItems(res.data.items);
      setPagination(res.data.pagination);
    } catch (err) {
      showApiError(err, 'Could not load stock items.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setShowModal(true); };
  const openEdit = (item) => {
    setEditing(item);
    setForm({ name: item.name, description: item.description || '', category: item.category, unit: item.unit, purchasePrice: item.purchasePrice, sellPrice: item.sellPrice, quantity: item.quantity, minQuantity: item.minQuantity, imageUrl: item.imageUrl || '' });
    setShowModal(true);
  };

  const afterMutation = () => {
    invalidateDashboardStock();
    loadItems();
    refreshLowStock();
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name) return toast.error('Item name required');
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/stock/items/${editing._id}`, form);
        toast.success('Item updated');
      } else {
        const res = await api.post('/stock/items', form);
        toast.success(res.status === 201 ? 'Item added' : 'Item reactivated');
      }
      setShowModal(false);
      afterMutation();
    } catch (err) { showApiError(err, 'Could not save stock item.'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Deactivate "${name}"?`)) return;
    try {
      await api.delete(`/stock/items/${id}`);
      toast.success('Item deactivated');
      afterMutation();
    } catch (err) { showApiError(err, 'Could not deactivate stock item.'); }
  };

  const handlePrint = async (mode = 'sales') => {
    setPrinting(mode);
    try {
      const res = await api.get('/stock/items', {
        params: { page: 1, limit: 10000, search: debouncedSearch || undefined },
      });
      const printItems = res.data.items || [];
      const now = new Date().toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' });
      const printContent = buildPrintHtml(printItems, now, canManageStockItems, mode);
      const html = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8" />
            <title>${mode === 'purchase' ? 'Purchase Stock Report' : 'Sales Stock Report'} — SolarJi</title>
            <style>
              * { margin: 0; padding: 0; box-sizing: border-box; }
              body { font-family: Arial, sans-serif; font-size: 12px; color: #111; padding: 24px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; border-bottom: 2px solid ${ORANGE}; padding-bottom: 12px; }
              .brand { font-size: 22px; font-weight: 900; color: #111; }
              .brand span { color: ${ORANGE}; }
              table { width: 100%; border-collapse: collapse; }
              thead tr { background: #111; color: #fff; }
              th { padding: 8px 10px; text-align: left; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; }
              td { padding: 7px 10px; border-bottom: 1px solid #eee; font-size: 11.5px; }
              tr:nth-child(even) td { background: #fafafa; }
              .low { color: #d97706; font-weight: 700; }
              .ok { color: #059669; font-weight: 700; }
              .cat { background: #f3f4f6; padding: 2px 7px; border-radius: 10px; font-size: 10px; }
              tfoot td { font-weight: 700; border-top: 2px solid #111; padding-top: 10px; font-size: 12px; }
              @page { margin: 15mm; }
            </style>
          </head>
          <body>${printContent}</body>
        </html>
      `;
      printHtmlDocument(html);
    } catch (err) {
      showApiError(err, 'Could not open print report.');
    } finally {
      setPrinting(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('image', file);

    setUploadingImage(true);
    try {
      const res = await api.post('/stock/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      f('imageUrl', res.data.imageUrl);
      toast.success('Image uploaded successfully');
    } catch (err) {
      showApiError(err, 'Failed to upload image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const f = (field, val) => setForm(p => ({ ...p, [field]: val }));

  return (
    <Layout module="stock">
      <div className="p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Stock Items</h1>
          <div className="flex flex-wrap items-center gap-2">
            {canManageStockItems && (
              <button
                type="button"
                onClick={() => handlePrint('purchase')}
                disabled={Boolean(printing)}
                style={{ display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:10, border:'1.5px solid #bbf7d0', background:'#f0fdf4', color:'#166534', fontWeight:700, fontSize:13, cursor:'pointer' }}
                title="Print Stock with Purchase Prices and Inventory Cost Valuation"
              >
                <Printer size={15} className="text-green-600" /> {printing === 'purchase' ? 'Preparing…' : 'Print Purchases'}
              </button>
            )}
            <button
              type="button"
              onClick={() => handlePrint('sales')}
              disabled={Boolean(printing)}
              style={{ display:'flex', alignItems:'center', gap:6, padding:'8px 13px', borderRadius:10, border:'1.5px solid #fed7aa', background:'#fff7ed', color:'#9a3412', fontWeight:700, fontSize:13, cursor:'pointer' }}
              title="Print Stock with Selling Rates and Retail Valuation"
            >
              <Printer size={15} className="text-orange-500" /> {printing === 'sales' ? 'Preparing…' : 'Print Sales'}
            </button>
            {canManageStockItems && (
              <button onClick={openCreate} className="btn-primary">
                <Plus className="w-4 h-4" /> Add Item
              </button>
            )}
          </div>
        </div>

        {lowStock.length > 0 && (
          <div style={{ background:'#fff7ed', border:'1.5px solid #fed7aa', borderRadius:12, padding:'10px 14px', marginBottom:16, display:'flex', alignItems:'center', gap:8, fontSize:13 }}>
            <span style={{ fontSize:16 }}>⚠️</span>
            <span style={{ color:'#92400e', fontWeight:600 }}>
              {lowStock.length} item{lowStock.length > 1 ? 's' : ''} below minimum stock:&nbsp;
              {lowStock.map(i => i.name).join(', ')}
            </span>
          </div>
        )}

        <div className="card mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input className="input pl-9" placeholder="Search items..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>

        <div className="card">
          {loading ? <div className="text-center py-12 text-gray-400">Loading...</div> : (
            <>
              {/* Mobile Card List */}
              <div className="md:hidden space-y-3">
                {items.length === 0 ? (
                  <div className="text-center py-10 text-gray-400 text-sm">No items found</div>
                ) : items.map((item) => {
                  const isLow = item.minQuantity > 0 && item.quantity <= item.minQuantity;
                  return (
                    <div key={item._id} className="rounded-xl border border-gray-200 p-3.5 bg-white space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <Package className="w-4 h-4 text-solar-400 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 text-sm leading-snug">{item.name}</p>
                            {item.description && <p className="text-xs text-gray-400 truncate">{item.description}</p>}
                          </div>
                        </div>
                        <span className="badge bg-gray-100 text-gray-600 shrink-0">{item.category}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100 text-xs">
                        <div>
                          <span className="text-gray-400 block">Stock Qty</span>
                          <span className={`font-bold ${isLow ? 'text-orange-600' : 'text-gray-800'}`}>
                            {formatQty(item.quantity)} {item.unit} {isLow ? '⚠ Low' : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block">Sell Price</span>
                          <span className="font-bold text-gray-800">₹{item.sellPrice?.toLocaleString('en-IN')}</span>
                        </div>
                        {canManageStockItems && (
                          <div>
                            <span className="text-gray-400 block">Purchase Price</span>
                            <span className="font-semibold text-gray-700">₹{item.purchasePrice?.toLocaleString('en-IN')}</span>
                          </div>
                        )}
                        <div>
                          <span className="text-gray-400 block">Min Qty</span>
                          <span className="text-gray-700">{formatQty(item.minQuantity)}</span>
                        </div>
                      </div>

                      {canManageStockItems && (
                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                          <button onClick={() => openEdit(item)} className="btn-secondary py-1.5 px-2.5 text-xs gap-1">
                            <Edit2 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button onClick={() => handleDelete(item._id, item.name)} className="btn-danger py-1.5 px-2.5 text-xs gap-1">
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b-2 border-gray-100">
                      {['Item Name', 'Category', ...(canManageStockItems ? ['Purchase Price'] : []), 'Sell Price', 'Quantity', 'Min Qty', ...(canManageStockItems ? ['Actions'] : [])].map(h => (
                        <th key={h} className="text-left py-3 px-3 font-semibold text-gray-600">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => {
                      const isLow = item.minQuantity > 0 && item.quantity <= item.minQuantity;
                      return (
                        <tr key={item._id} className="border-b border-gray-50 hover:bg-gray-50">
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <Package className="w-4 h-4 text-solar-400" />
                              <div>
                                <p className="font-medium text-gray-800">{item.name}</p>
                                {item.description && <p className="text-xs text-gray-400">{item.description}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3"><span className="badge bg-gray-100 text-gray-600">{item.category}</span></td>
                          {canManageStockItems && (
                            <td className="py-3 px-3 text-gray-700">₹{item.purchasePrice?.toLocaleString('en-IN')}</td>
                          )}
                          <td className="py-3 px-3 text-gray-700 font-medium">₹{item.sellPrice?.toLocaleString('en-IN')}</td>
                          <td className="py-3 px-3">
                            <span className={`font-semibold ${isLow ? 'text-orange-600' : 'text-gray-700'}`}>
                              {formatQty(item.quantity)} {item.unit}
                              {isLow && <span className="ml-1 text-xs">⚠</span>}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-gray-500">{formatQty(item.minQuantity)}</td>
                          {canManageStockItems && (
                            <td className="py-3 px-3">
                              <div className="flex gap-2">
                                <button onClick={() => openEdit(item)} className="btn-secondary p-1.5"><Edit2 className="w-3.5 h-3.5" /></button>
                                <button onClick={() => handleDelete(item._id, item.name)} className="btn-danger p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    {items.length === 0 && (
                      <tr><td colSpan={7} className="text-center py-12 text-gray-400">No items found</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                pagination={pagination}
                page={page}
                onPageChange={setPage}
                loading={loading}
                label="items"
              />
            </>
          )}
        </div>

        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-bold text-gray-900 text-lg">{editing ? 'Edit Item' : 'Add Stock Item'}</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-gray-400" /></button>
              </div>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="label">Item Name *</label>
                    <input className="input" required value={form.name} onChange={e => f('name', e.target.value)} placeholder="e.g. Solar Panel 400W" />
                  </div>
                  <div>
                    <label className="label">Category</label>
                    <select className="input" value={form.category} onChange={e => f('category', e.target.value)}>
                      {['Solar Panel', 'Inverter', 'Battery', 'Wire', 'Structure', 'ACDB/DCDB', 'Accessories', 'General'].map(c =>
                        <option key={c} value={c}>{c}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="label">Unit</label>
                    <select className="input" value={form.unit} onChange={e => f('unit', e.target.value)}>
                      {['piece', 'meter', 'kg', 'set', 'pair', 'roll', 'box', 'packet'].map(u =>
                        <option key={u} value={u}>{u}</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="label">Purchase Price (₹)</label>
                    <input className="input" type="number" step="any" min="0" value={form.purchasePrice} onChange={e => f('purchasePrice', e.target.value)} placeholder="0" />
                  </div>
                  <div>
                    <label className="label">Sell Price (₹)</label>
                    <input className="input" type="number" step="any" min="0" value={form.sellPrice} onChange={e => f('sellPrice', e.target.value)} placeholder="0" />
                  </div>
                  <div>
                    <label className="label">Opening Quantity</label>
                    <input className="input" type="number" step="any" min="0" value={form.quantity} onChange={e => f('quantity', e.target.value)} placeholder="0" />
                  </div>
                  <div>
                    <label className="label">Min Quantity Alert</label>
                    <input className="input" type="number" step="any" min="0" value={form.minQuantity} onChange={e => f('minQuantity', e.target.value)} placeholder="0" />
                  </div>
                  <div className="col-span-2">
                    <label className="label">Description</label>
                    <input className="input" value={form.description} onChange={e => f('description', e.target.value)} placeholder="Optional description" />
                  </div>
                  <div className="col-span-2">
                    <label className="label">Item Image</label>
                    <div className="flex gap-2">
                      <input 
                        className="input flex-1" 
                        value={form.imageUrl} 
                        onChange={e => f('imageUrl', e.target.value)} 
                        placeholder="e.g. https://example.com/item.jpg" 
                      />
                      <label className="btn-secondary px-4 flex items-center justify-center shrink-0 cursor-pointer text-xs font-semibold relative" style={{ height: 38 }}>
                        <span>Upload File</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          onChange={handleFileChange} 
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" 
                        />
                      </label>
                    </div>
                    {uploadingImage && <p className="text-xs text-orange-600 mt-1">Uploading image... Please wait.</p>}
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="btn-secondary flex-1 justify-center">Cancel</button>
                  <button type="submit" className="btn-primary flex-1 justify-center" disabled={saving}>{saving ? 'Saving...' : editing ? 'Update' : 'Add Item'}</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
