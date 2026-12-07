import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Save, ShoppingCart, Package, Calendar, FileSpreadsheet, Eye } from 'lucide-react';
import api from '../../api/axios';
import Layout from '../../components/Layout';
import VoucherBillSheetModal from '../../components/VoucherBillSheetModal';
import VoucherBillPreviewModal from '../../components/VoucherBillPreviewModal';
import toast from 'react-hot-toast';
import { showApiError } from '../../utils/apiError';
import { useDataCache } from '../../context/DataCacheContext';
import { useAuth } from '../../context/AuthContext';
import { buildDraftVoucher, emptyVoucherRow, formatQty } from '../../constants/voucherBill';
const todayISO = () => new Date().toISOString().split('T')[0];

export default function VoucherForm({ type }) {
  const navigate = useNavigate();
  const { addStockVoucher } = useDataCache();
  const { user, isAdmin } = useAuth();
  const [stockItems, setStockItems] = useState([]);
  const [loadGroups, setLoadGroups] = useState([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [party, setParty] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);
  const [showBillSheet, setShowBillSheet] = useState(false);
  const [showFormPreview, setShowFormPreview] = useState(false);
  const [rows, setRows] = useState(() => [
    type === 'EXPENSE'
      ? { item: undefined, itemName: '', unit: 'job', quantity: 1, price: '', gst: 18, total: 0 }
      : emptyVoucherRow()
  ]);
  const [openDropdownIdx, setOpenDropdownIdx] = useState(null);
  const [itemSearchText, setItemSearchText] = useState('');
  const [dropdownCoords, setDropdownCoords] = useState(null);

  useEffect(() => {
    const handleScrollOrResize = () => {
      setOpenDropdownIdx(null);
      setDropdownCoords(null);
    };
    if (openDropdownIdx !== null) {
      window.addEventListener('scroll', handleScrollOrResize, { passive: true });
      window.addEventListener('resize', handleScrollOrResize);
    }
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [openDropdownIdx]);

  const isSell = type === 'SELL';
  const isExpense = type === 'EXPENSE';
  const title = isExpense ? 'Expense Voucher' : isSell ? 'Sales Voucher' : 'Purchase Voucher';
  const partyLabel = isExpense ? 'Paid To' : isSell ? 'Customer Name' : 'Supplier Name';
  const addressLabel = isExpense ? 'Recipient Address' : isSell ? 'Customer Address' : 'Supplier Address';

  useEffect(() => {
    if (type === 'ADD' && !isAdmin) {
      toast.error('Only admins can record purchases');
      navigate('/stock');
      return;
    }
    if (type === 'EXPENSE' && !isAdmin) {
      toast.error('Only admins can record expenses');
      navigate('/stock');
      return;
    }

    if (type === 'EXPENSE') {
      setStockItems([]);
      setItemsLoading(false);
      return;
    }

    api.get('/stock/items', { params: { picker: 1, limit: 1000 } })
      .then((res) => setStockItems(res.data.items || []))
      .catch((err) => showApiError(err, 'Could not load stock items for voucher.'))
      .finally(() => setItemsLoading(false));

    api.get('/stock/public/groups')
      .then((res) => setLoadGroups(res.data.groups || []))
      .catch(() => {});
  }, [type, isAdmin, navigate]);

  const applyLoadGroupToVoucher = (group) => {
    if (!group || !(group.items || []).length) return;

    const appliedRows = group.items.map((gItem) => {
      const matchedStock = stockItems.find((si) =>
        (gItem.item && String(si._id) === String(gItem.item._id || gItem.item)) ||
        si.name.toLowerCase() === gItem.itemName.toLowerCase()
      );

      const price = isSell
        ? (matchedStock?.sellPrice ?? gItem.price ?? 0)
        : (matchedStock?.purchasePrice ?? gItem.price ?? 0);

      const qty = Number(gItem.quantity) || 1;
      const gst = 18;
      const total = Math.round(qty * price * (1 + gst / 100) * 100) / 100;

      return {
        item: matchedStock?._id || gItem.item?._id || gItem.item || '',
        itemName: matchedStock?.name || gItem.itemName,
        unit: matchedStock?.unit || gItem.unit || 'piece',
        quantity: qty,
        price,
        gst,
        total,
      };
    });

    setRows(appliedRows);
    toast.success(`Loaded ${group.name} (${group.load}) components into voucher!`);
  };

  const handleItemChange = (idx, itemId) => {
    const stockItem = stockItems.find((i) => i._id === itemId);
    const newRows = [...rows];
    newRows[idx] = {
      ...newRows[idx],
      item: itemId,
      itemName: stockItem?.name || '',
      unit: stockItem?.unit || '',
      price: isSell ? (stockItem?.sellPrice ?? '') : (stockItem?.purchasePrice ?? ''),
      gst: newRows[idx].gst || 18,
    };
    const qty = parseFloat(newRows[idx].quantity) || 0;
    const price = parseFloat(newRows[idx].price) || 0;
    const gst = parseFloat(newRows[idx].gst) || 0;
    newRows[idx].total = Math.round(qty * price * (1 + gst / 100) * 100) / 100;
    setRows(newRows);
  };

  const handleRowChange = (idx, field, val) => {
    const newRows = [...rows];
    newRows[idx] = { ...newRows[idx], [field]: val };
    const qty = parseFloat(newRows[idx].quantity) || 0;
    const price = parseFloat(newRows[idx].price) || 0;
    const gst = parseFloat(newRows[idx].gst) || 0;
    newRows[idx].total = Math.round(qty * price * (1 + gst / 100) * 100) / 100;
    setRows(newRows);
  };

  const addRow = () => setRows([
    ...rows,
    type === 'EXPENSE'
      ? { item: undefined, itemName: '', unit: 'job', quantity: 1, price: '', gst: 18, total: 0 }
      : emptyVoucherRow()
  ]);
  const removeRow = (idx) => rows.length > 1 && setRows(rows.filter((_, i) => i !== idx));

  const handleBillSheetApply = ({ rows: appliedRows, party: p, partyAddress: addr }) => {
    setRows(appliedRows);
    if (p != null) setParty(p);
    if (addr != null) setPartyAddress(addr);
  };

  const totalAmount = rows.reduce((s, r) => s + (r.total || 0), 0);

  const formDraft = buildDraftVoucher({
    type,
    party,
    partyAddress,
    note,
    date,
    rows,
    preparedBy: user?.name,
  });

  const saveVoucher = useCallback(async () => {
    const validRows = rows.filter((r) => (isExpense ? r.itemName : r.item) && Number(r.quantity) > 0);
    if (validRows.length === 0) {
      toast.error('Add at least one item');
      return false;
    }
    setSaving(true);
    try {
      const payload = {
        type,
        party,
        partyAddress,
        note,
        date,
        items: validRows.map((r) => ({
          item: r.item,
          itemName: r.itemName,
          unit: r.unit || 'piece',
          quantity: Number(r.quantity),
          price: Number(r.price),
          gst: Number(r.gst || 0),
        })),
      };
      const res = await api.post('/stock/vouchers', payload);
      addStockVoucher(res.data);
      toast.success(`${title} ${res.data.voucherNumber} saved`);
      navigate(`/stock/vouchers/${res.data._id}/preview`);
      return true;
    } catch (err) {
      showApiError(err, 'Could not create voucher.');
      return false;
    } finally {
      setSaving(false);
    }
  }, [rows, type, party, partyAddress, note, date, addStockVoucher, navigate, title, isExpense]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await saveVoucher();
  };

  const handleOpenPreview = () => {
    const validRows = rows.filter((r) => (isExpense ? r.itemName : r.item) && Number(r.quantity) > 0);
    if (validRows.length === 0) return toast.error('Add at least one item before preview');
    setShowFormPreview(true);
  };

  const handlePreviewSave = async () => {
    const ok = await saveVoucher();
    if (ok) setShowFormPreview(false);
  };

  return (
    <Layout module="stock">
      <div className="p-4 sm:p-6 max-w-4xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <button type="button" onClick={() => navigate('/stock')} className="btn-secondary p-2">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            {isSell ? <ShoppingCart className="w-6 h-6 text-red-500" /> : <Package className="w-6 h-6 text-green-600" />}
            <div>
              <h1 className="text-xl font-bold text-gray-900">Create {title}</h1>
              <p className="text-gray-500 text-sm">{isSell ? 'Record a stock sale' : 'Record a stock purchase'}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="card">
            <h3 className="font-semibold text-gray-700 mb-4">{isSell ? 'Customer' : 'Supplier'} Details</h3>
            <div className="grid md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="label">{partyLabel}</label>
                <input
                  className="input"
                  value={party}
                  onChange={(e) => setParty(e.target.value)}
                  placeholder={isSell ? 'Customer name' : 'Supplier / party name'}
                />
              </div>
              <div>
                <label className="label flex items-center gap-1"><Calendar size={11} /> Transaction Date</label>
                <input
                  type="date"
                  className="input"
                  value={date}
                  max={todayISO()}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label">Note / Remarks</label>
                <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note..." />
              </div>
            </div>
            <div>
              <label className="label">{addressLabel}</label>
              <textarea
                className="input min-h-[64px]"
                value={partyAddress}
                onChange={(e) => setPartyAddress(e.target.value)}
                placeholder="Full address..."
                rows={2}
              />
            </div>
          </div>

          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-semibold text-gray-700">Items</h3>
              <div className="flex flex-wrap items-center gap-2">
                {!isExpense && loadGroups.length > 0 && (
                  <select
                    className="input text-xs py-1.5 px-2.5 font-bold text-orange-800 bg-orange-50 border-orange-300"
                    onChange={(e) => {
                      const g = loadGroups.find(lg => lg._id === e.target.value);
                      if (g) applyLoadGroupToVoucher(g);
                      e.target.value = '';
                    }}
                    defaultValue=""
                  >
                    <option value="" disabled>⚡ Fill from Load Group (e.g. 3 kW)...</option>
                    {loadGroups.map(lg => (
                      <option key={lg._id} value={lg._id}>
                        {lg.load} — {lg.name}
                      </option>
                    ))}
                  </select>
                )}
                {!isExpense && (
                  <button
                    type="button"
                    onClick={() => setShowBillSheet(true)}
                    className="btn-secondary text-xs gap-1.5"
                    disabled={itemsLoading}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> Open Bill Sheet
                  </button>
                )}
                <button type="button" onClick={addRow} className="btn-secondary text-xs gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>
            </div>

            {/* Mobile Card Rows */}
            <div className="md:hidden space-y-3">
              {rows.map((row, idx) => (
                <div key={idx} className="rounded-xl border border-gray-200 p-3 bg-gray-50/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-500">Item #{idx + 1}</span>
                    <button type="button" onClick={() => removeRow(idx)} className="text-red-500 hover:text-red-700 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {isExpense ? (
                    <input
                      type="text"
                      className="input w-full text-sm"
                      value={row.itemName || ''}
                      onChange={(e) => handleRowChange(idx, 'itemName', e.target.value)}
                      placeholder="Expense description (e.g. Labor, Rent)"
                      required={idx === 0}
                    />
                  ) : (
                    <select
                      className="input w-full text-sm"
                      value={row.item || ''}
                      onChange={(e) => handleRowChange(idx, 'item', e.target.value)}
                      required={idx === 0}
                    >
                      <option value="">Select item...</option>
                      {stockItems.map((si) => (
                        <option key={si._id} value={si._id}>
                          {si.name} ({formatQty(si.quantity)} {si.unit})
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">Qty</label>
                      <input
                        type="number"
                        step="any"
                        className="input text-right py-1.5 px-2 text-xs"
                        min="0.0001"
                        value={row.quantity}
                        onChange={(e) => handleRowChange(idx, 'quantity', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
                        {isExpense ? 'Amount' : 'Rate (₹)'}
                      </label>
                      <input
                        type="number"
                        step="any"
                        className="input text-right py-1.5 px-2 text-xs"
                        value={row.price}
                        onChange={(e) => handleRowChange(idx, 'price', e.target.value)}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">GST %</label>
                      <select
                        className="input text-right py-1.5 px-2 text-xs font-semibold"
                        value={row.gst ?? 18}
                        onChange={(e) => handleRowChange(idx, 'gst', e.target.value)}
                      >
                        <option value={0}>0%</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                        <option value={28}>28%</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1.5 border-t border-gray-200 text-xs">
                    <span className="text-gray-500">Row Total</span>
                    <span className="font-bold text-gray-900">
                      ₹{(row.total || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-100 font-bold text-sm">
                <span className="text-gray-700">Total Amount</span>
                <span className="text-solar-700 text-base">
                  ₹{totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b-2 border-gray-100">
                    <th className="text-left py-2 px-2 font-semibold text-gray-600 w-8">#</th>
                    <th className="text-left py-2 px-2 font-semibold text-gray-600">Item</th>
                    <th className="text-right py-2 px-2 font-semibold text-gray-600 w-24">Quantity</th>
                    <th className="text-right py-2 px-2 font-semibold text-gray-600 w-32">
                      {isExpense ? 'Amount (₹)' : isSell ? 'Sell Price (₹)' : 'Purchase Price (₹)'}
                    </th>
                    <th className="text-right py-2 px-2 font-semibold text-gray-600 w-24">GST %</th>
                    <th className="text-right py-2 px-2 font-semibold text-gray-600 w-28">Total (₹)</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={idx} className="border-b border-gray-50">
                      <td className="py-2 px-2 text-gray-400">{idx + 1}</td>
                      <td className="py-2 px-2">
                        {isExpense ? (
                          <input
                            type="text"
                            className="input"
                            style={{ minWidth: '220px' }}
                            value={row.itemName || ''}
                            onChange={(e) => handleRowChange(idx, 'itemName', e.target.value)}
                            placeholder="Expense description (e.g. Labor, Rent)"
                            required={idx === 0}
                          />
                        ) : (
                          <div style={{ position: 'relative' }}>
                            <input type="hidden" value={row.item} required={idx === 0} />
                            <button
                              type="button"
                              className="input text-left flex justify-between items-center w-full"
                              style={{ background: '#fff', cursor: 'pointer', minWidth: '220px' }}
                              onClick={(e) => {
                                if (openDropdownIdx === idx) {
                                  setOpenDropdownIdx(null);
                                  setDropdownCoords(null);
                                  setItemSearchText('');
                                } else {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setDropdownCoords({
                                    top: rect.bottom + window.scrollY,
                                    left: rect.left + window.scrollX,
                                    width: rect.width
                                  });
                                  setOpenDropdownIdx(idx);
                                  setItemSearchText('');
                                }
                              }}
                            >
                              <span className="truncate">
                                {row.itemName ? `${row.itemName} (${row.unit})` : 'Select item...'}
                              </span>
                              <span className="text-gray-400 text-xs ml-1 font-mono">▼</span>
                            </button>

                            {/* Dropdown Overlay via Portal */}
                            {openDropdownIdx === idx && dropdownCoords && createPortal(
                              <>
                                <div
                                  style={{ position: 'fixed', inset: 0, zIndex: 199 }}
                                  onClick={() => {
                                    setOpenDropdownIdx(null);
                                    setDropdownCoords(null);
                                    setItemSearchText('');
                                  }}
                                />
                                
                                <div
                                  className="card shadow-xl"
                                  style={{
                                    position: 'absolute',
                                    top: `${dropdownCoords.top}px`,
                                    left: `${dropdownCoords.left}px`,
                                    width: `${dropdownCoords.width}px`,
                                    zIndex: 200,
                                    maxHeight: '260px',
                                    overflowY: 'auto',
                                    marginTop: '4px',
                                    padding: '8px',
                                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                                    border: '1px solid #e5e7eb',
                                    background: '#fff',
                                  }}
                                >
                                  <input
                                    type="text"
                                    className="input text-xs mb-2 py-1.5 px-3 w-full"
                                    placeholder="Type to search..."
                                    value={itemSearchText}
                                    onChange={(e) => setItemSearchText(e.target.value)}
                                    autoFocus
                                  />
                                  <div style={{ display: 'grid', gap: '2px' }}>
                                    {stockItems
                                      .filter((i) =>
                                        i.name.toLowerCase().includes(itemSearchText.toLowerCase())
                                      )
                                      .map((i) => (
                                        <button
                                          key={i._id}
                                          type="button"
                                          className="text-left w-full px-2.5 py-2 text-xs font-semibold rounded-lg hover:bg-gray-100 text-gray-800 transition-colors"
                                          onClick={() => {
                                            handleItemChange(idx, i._id);
                                            setOpenDropdownIdx(null);
                                            setDropdownCoords(null);
                                            setItemSearchText('');
                                          }}
                                        >
                                          {i.name} (Stock: {formatQty(i.quantity)} {i.unit})
                                        </button>
                                      ))}
                                    {stockItems.filter((i) =>
                                      i.name.toLowerCase().includes(itemSearchText.toLowerCase())
                                    ).length === 0 && (
                                      <div className="text-center text-xs text-gray-400 py-3 font-semibold">
                                        No items match search
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </>,
                              document.body
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="any"
                          className="input text-right"
                          min="0.0001"
                          value={row.quantity}
                          onChange={(e) => handleRowChange(idx, 'quantity', e.target.value)}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="any"
                          className="input text-right"
                          value={row.price}
                          onChange={(e) => handleRowChange(idx, 'price', e.target.value)}
                          placeholder="0"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          className="input text-right font-semibold"
                          value={row.gst ?? 18}
                          onChange={(e) => handleRowChange(idx, 'gst', e.target.value)}
                        >
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </td>
                      <td className="py-2 px-2 text-right font-medium text-gray-700">
                        ₹{(row.total || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 px-2">
                        <button type="button" onClick={() => removeRow(idx)} className="text-red-400 hover:text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50">
                    <td colSpan={5} className="py-3 px-2 text-right font-semibold text-gray-700">Total Amount:</td>
                    <td className="py-3 px-2 text-right font-bold text-lg text-solar-700">
                      ₹{totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            {!isExpense && (
              <p className="text-xs text-gray-400 mt-3">
                Use <strong>Open Bill Sheet</strong> for 40-line entry, preview there, then apply. Or preview &amp; save from this form.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => navigate('/stock')} className="btn-secondary flex-1 min-w-[100px] justify-center">Cancel</button>
            <button
              type="button"
              onClick={handleOpenPreview}
              className="btn-secondary flex-1 min-w-[120px] justify-center gap-2"
              disabled={itemsLoading || saving}
            >
              <Eye className="w-4 h-4" /> Preview Bill
            </button>
            <button
              type="submit"
              className={`flex-1 min-w-[120px] justify-center ${isExpense ? 'btn-danger' : isSell ? 'btn-primary' : 'btn-success'}`}
              disabled={saving || itemsLoading}
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : `Save ${title}`}
            </button>
          </div>
        </form>
      </div>

      <VoucherBillSheetModal
        open={showBillSheet}
        onClose={() => setShowBillSheet(false)}
        onApply={handleBillSheetApply}
        stockItems={stockItems}
        isSell={isSell}
        initialRows={rows}
        party={party}
        partyAddress={partyAddress}
        date={date}
        note={note}
        preparedBy={user?.name}
        onPartyChange={setParty}
        onPartyAddressChange={setPartyAddress}
      />

      <VoucherBillPreviewModal
        open={showFormPreview}
        onClose={() => setShowFormPreview(false)}
        draftVoucher={formDraft}
        title={`${title} — Preview`}
        subtitle="Review the bill layout, then save or go back to edit"
        onConfirm={handlePreviewSave}
        confirmLabel={saving ? 'Saving…' : `Save ${title}`}
        confirmDisabled={saving}
      />
    </Layout>
  );
}
