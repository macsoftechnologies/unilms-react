import React, { useState, useEffect } from 'react';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog, IndianDateInput } from '../../../components';
import { hostelService } from '../../../services/hostel.service';
import { notify } from '../../../utils/notify';
import { formatDate } from '../../../utils/date';

const LmsPortalHostel = () => {
  const user = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || '{}'); } catch { return {}; } })();
  const studentName = user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Student';
  const rollNumber = user.rollNumber || user.roll_number || '—';

  const [loading, setLoading] = useState(true);
  const [allocations, setAllocations] = useState([]);
  const [requests, setRequests] = useState([]);
  const [outings, setOutings] = useState([]);
  const [outingForm, setOutingForm] = useState({ purpose: '', outDate: '', outTime: '', returnDate: '', returnTime: '' });
  const [submittingOuting, setSubmittingOuting] = useState(false);
  // D5: options come from the college's hostel rooms; value = "<hostelId>|<roomType>".
  const [roomOptions, setRoomOptions] = useState(null);
  const [preferredKey, setPreferredKey] = useState('');
  const prettyType = (t) => String(t || '').replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  const optionKey = (o) => `${o.hostelId}|${o.roomType}|${o.monthlyFee}`;
  const selectedOption = (roomOptions || []).find((o) => optionKey(o) === preferredKey) || null;
  const preferredType = selectedOption ? `${prettyType(selectedOption.roomType)} (${selectedOption.hostelName})` : '';
  useEffect(() => {
    hostelService.getRoomOptions()
      .then((list) => {
        setRoomOptions(list);
        const firstFree = list.find((o) => o.freeBeds > 0) || list[0];
        if (firstFree) setPreferredKey(`${firstFree.hostelId}|${firstFree.roomType}|${firstFree.monthlyFee}`);
      })
      .catch(() => setRoomOptions([]));
  }, []);
  const [moveInDate, setMoveInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [emergencyContact, setEmergencyContact] = useState('');
  const [toastMsg, setToastMsg] = useState(null);

  const { confirm, ConfirmDialog } = useConfirmDialog();

  const loadAllocations = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    try {
      const [allocRes, reqRes, outRes] = await Promise.all([
        hostelService.getAllocations(),
        hostelService.getMyRequests(),
        hostelService.getOutings().catch(() => []),
      ]);
      const list = allocRes?.data || allocRes || [];
      setAllocations(Array.isArray(list) ? list : []);
      const reqList = reqRes?.data || reqRes || [];
      setRequests(Array.isArray(reqList) ? reqList : []);
      const outList = Array.isArray(outRes) ? outRes : (outRes?.items || outRes?.data || []);
      setOutings(Array.isArray(outList) ? outList : []);
    } catch (err) {
      console.warn('Failed to load hostel data from PostgreSQL:', err);
    } finally {
      if (!isBackground) setLoading(false);
    }
  };

  useEffect(() => {
    loadAllocations();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadAllocations(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems,
    totalItems
  } = useTablePagination(allocations, 5);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const todayIso = new Date().toISOString().slice(0, 10);
    if (!moveInDate || moveInDate < todayIso) {
      notify('Expected move-in date cannot be in the past.', 'warning');
      return;
    }
    const phoneDigits = String(emergencyContact || '').replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      notify('Please enter a valid 10-digit emergency contact phone number.', 'warning');
      return;
    }

    const confirmed = await confirm({
      title: 'Confirm Accommodation Application',
      message: `Submit application for room category "${preferredType}"?`,
      details: [
        `Preferred Category: ${preferredType}`,
        `Target Move-In Date: ${formatDate(moveInDate)}`,
        `Emergency Contact: ${emergencyContact}`,
        'Amenities: High-Speed Campus WiFi & Mess Dining Access',
        'Verification: Transmitted to Chief Hostel Warden office'
      ],
      confirmText: 'Yes, Submit Application',
      variant: 'primary',
      icon: 'fa-solid fa-hotel'
    });
    if (!confirmed) return;

    try {
      if (!selectedOption) {
        notify('Choose a room type first.', 'warning');
        return;
      }
      await hostelService.createRequest({
        roomType: selectedOption.roomType,
        preferredHostelId: selectedOption.hostelId,
        fromDate: moveInDate,
        reason: emergencyContact,
      });

      showToast('Accommodation request submitted! The Hostel Warden desk is reviewing room availability.');
      await loadAllocations();
    } catch (err) {
      notify('Error submitting room application: ' + (err?.response?.data?.message || err.message), 'error');
    }
  };

  const handleCancelRequest = async (req) => {
    const ok = await confirm({
      title: 'Cancel Hostel Request',
      message: 'Cancel your pending hostel accommodation request?',
      confirmText: 'Yes, Cancel Request',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await hostelService.cancelRequest(req.id);
      showToast('Hostel request cancelled.');
      await loadAllocations();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to cancel hostel request.', 'error');
    }
  };

  return (
    <>
      <ConfirmDialog />

      <div className="lms-page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              <i className="fa-solid fa-bed me-2" style={{ color: "var(--info)" }}></i>
              Campus Hostel &amp; Residential Accommodation
              
            </h1>
            <p style={{ margin: '4px 0 0', color: 'var(--text-muted)' }}>
              Apply for a room and see your allotment.
            </p>
          </div>
        </div>
      </div>

      {toastMsg && (
        <div style={{ background: "rgba(16, 185, 129, 0.12)", color: "var(--c-success-fg)", padding: "14px 18px", borderRadius: "12px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "10px", fontWeight: "600" }}>
          <i className="fa-solid fa-circle-check" style={{ fontSize: "18px" }}></i>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Active Hostel Room Status Card */}
      {(() => {
        const activeAlloc = allocations.find(a => (a.status || '').toLowerCase() === 'approved' || (a.status || '').toLowerCase() === 'active');
        if (!activeAlloc) return null;
        return (
          <div
            className="card"
            style={{
              padding: '16px 20px',
              borderLeft: '4px solid #06B6D4',
              borderTop: '1px solid var(--border, var(--c-border))',
              borderRight: '1px solid var(--border, var(--c-border))',
              borderBottom: '1px solid var(--border, var(--c-border))',
              borderRadius: '14px',
              background: 'var(--surface, #FFFFFF)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
              marginBottom: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(6, 182, 212, 0.12)', color: '#06B6D4', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>
                <i className="fa-solid fa-hotel"></i>
              </div>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>
                  Current Residential Allotment
                </div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--c-text-strong)', marginTop: '2px' }}>
                  {(activeAlloc.room?.hostel?.name || activeAlloc.room?.block?.name) ? `${activeAlloc.room?.hostel?.name || activeAlloc.room?.block?.name}, ` : ''}
                  {activeAlloc.room?.roomNumber ? `Room ${activeAlloc.room.roomNumber} (${activeAlloc.bedNumber || 'Bed Assigned'})` : (activeAlloc.bedNumber || 'Hostel Room Allotted')}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '2px' }}>
                  {activeAlloc.room?.hostel?.name || activeAlloc.room?.block?.name || 'Hostel'} &bull; Resident: {studentName || 'Student'}{rollNumber && rollNumber !== '-' ? ` (${rollNumber})` : ''}
                </div>
              </div>
            </div>
            <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--c-success-fg)', fontSize: '12px', padding: '6px 14px', borderRadius: '20px', fontWeight: '700' }}>
              <i className="fa-solid fa-circle-check me-1"></i> ACTIVE &amp; ALLOTTED
            </span>
          </div>
        );
      })()}

      <div className="lms-portal-grid-split">
        <div className="card" style={{ border: "1px solid var(--border)", borderRadius: "16px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "18px" }}>
            <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "rgba(6, 182, 212, 0.1)", color: "var(--info)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "14px" }}>
              <i className="fa-solid fa-hotel"></i>
            </div>
            <div>
              <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: "700", margin: "0", color: "var(--text-main)" }}>Apply for Accommodation</h3>
              <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Includes High-Speed WiFi &amp; Mess Dining</span>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group" style={{ marginBottom: "14px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px", color: "var(--text-main)" }}>Preferred Room Type *</label>
              {roomOptions && roomOptions.length === 0 ? (
                <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "10px 12px", border: "1px dashed var(--border)", borderRadius: "10px" }}>
                  No hostel rooms are set up yet. Please contact the hostel office.
                </div>
              ) : (
              <select name="roomOption" value={preferredKey} onChange={(e) => setPreferredKey(e.target.value)} className="form-control" required style={{ width: "100%", padding: "10px 14px", border: "1px solid var(--border)", borderRadius: "10px", fontSize: "13px", background: "var(--surface)" }}>
                {!roomOptions && <option value="">Loading room types...</option>}
                {(roomOptions || []).map((o) => (
                  <option key={optionKey(o)} value={optionKey(o)} disabled={o.freeBeds <= 0}>
                    {`${prettyType(o.roomType)} · ${o.hostelName} · ₹${Number(o.monthlyFee || 0).toLocaleString('en-IN')}/month · ${o.freeBeds > 0 ? `${o.freeBeds} bed${o.freeBeds === 1 ? '' : 's'} free` : 'full'}`}
                  </option>
                ))}
              </select>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: "14px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px", color: "var(--text-main)" }}>Expected Move-In Date *</label>
              <IndianDateInput value={moveInDate} onChange={(val) => setMoveInDate(val)} name="joining_date" className="form-control" required style={{ width: "100%", padding: "10px 14px", border: "1px solid var(--border)", borderRadius: "10px", fontSize: "13px", background: "var(--surface)" }} />
            </div>

            <div className="form-group" style={{ marginBottom: "18px" }}>
              <label style={{ fontSize: "12.5px", fontWeight: "700", display: "block", marginBottom: "6px", color: "var(--text-main)" }}>Emergency Contact *</label>
              <input type="text" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="+91 98765 43210 (Parent / Local Guardian)" className="form-control" required style={{ width: "100%", padding: "10px 14px", border: "1px solid var(--border)", borderRadius: "10px", fontSize: "13px", background: "var(--surface)" }} />
            </div>

            <div style={{ background: "var(--bg-canvas)", border: "1px solid var(--border)", borderRadius: "12px", padding: "12px 14px", marginBottom: "18px", fontSize: "12px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "10px" }}>
              <i className="fa-solid fa-utensils" style={{ color: "#06B6D4", fontSize: "16px" }}></i>
              <span>All hostel wings provide automated mess meal bookings and 24/7 security escorts.</span>
            </div>

            <button type="submit" disabled={!selectedOption} className="btn btn-primary" style={{ width: "100%", fontWeight: "700", padding: "11px", borderRadius: "10px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
              <i className="fa-solid fa-paper-plane"></i> Submit Application
            </button>
          </form>
        </div>

        <div className="card" style={{ border: "1px solid var(--border)", borderRadius: "16px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: "700", margin: "0", color: "var(--text-main)" }}>
              <i className="fa-solid fa-clock-rotate-left me-2" style={{ color: "var(--primary)" }}></i> Room history &amp; keys
            </h3>
            <span className="badge" style={{ background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)", fontSize: "12px", padding: "3px 8px", borderRadius: "10px", fontWeight: "700" }}>
              {totalItems} Allotments • {requests.length} Requests
            </span>
          </div>

          {requests.length > 0 && (
            <div style={{ marginBottom: "18px", padding: "12px", borderRadius: "10px", background: "var(--bg-canvas)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: "12.5px", fontWeight: "700", marginBottom: "8px", color: "var(--text-main)" }}>My Hostel Requests</div>
              {requests.map((r) => (
                <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderTop: "1px solid var(--border)", fontSize: "12.5px" }}>
                  <div>
                    <div style={{ fontWeight: "700" }}>{r.roomType || 'Hostel Room'}</div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      From {formatDate(r.fromDate)} {r.decisionNote ? `• ${r.decisionNote}` : ''}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span className="badge" style={{ padding: "3px 8px", borderRadius: "8px", fontSize: "12px", fontWeight: "700", background: String(r.status || '').toUpperCase() === 'APPROVED' ? '#DCFCE7' : String(r.status || '').toUpperCase() === 'REJECTED' ? '#FEE2E2' : '#FEF3C7', color: String(r.status || '').toUpperCase() === 'APPROVED' ? '#16A34A' : String(r.status || '').toUpperCase() === 'REJECTED' ? '#DC2626' : '#D97706' }}>
                      {r.status}
                    </span>
                    {String(r.status || '').toUpperCase() === 'PENDING' && (
                      <button type="button" onClick={() => handleCancelRequest(r)} style={{ padding: "3px 8px", fontSize: "12px", borderRadius: "6px", border: "1px solid #FCA5A5", background: "var(--c-danger-bg)", color: "var(--c-danger-fg)", cursor: "pointer", fontWeight: "700" }}>
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ overflowX: "auto", width: "100%", WebkitOverflowScrolling: "touch" }}>
            <table className="data-table" style={{ width: "100%", minWidth: "480px", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "var(--bg-canvas)" }}>
                  <th style={{ padding: "10px 14px", fontSize: "12px", color: "var(--text-muted)" }}>Applied Date</th>
                  <th style={{ padding: "10px 14px", fontSize: "12px", color: "var(--text-muted)" }}>Room Category &amp; Block</th>
                  <th style={{ padding: "10px 14px", textAlign: "center", fontSize: "12px", color: "var(--text-muted)" }}>Allotment Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={3} rows={pageSize || 4} />
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan="3" style={{ padding: "30px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                      No active accommodation allotments found in database.
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((alloc) => (
                    <tr key={alloc.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "12px 14px", fontSize: "12px", color: "var(--text-muted)" }}>
                        {alloc.allocatedFrom ? new Date(alloc.allocatedFrom).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : (alloc.appliedDate || 'Today')}
                      </td>
                      <td style={{ padding: "12px 14px" }}>
                        <div style={{ fontWeight: "700", fontSize: "13px", color: "var(--text-main)" }}>
                          {alloc.room?.hostel?.name || 'Block B - Aryabhata Residency'} &bull; Room {alloc.room?.roomNumber || 'B-304'}
                        </div>
                        <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          {alloc.bedNumber || alloc.room?.roomType || '—'}
                        </span>
                      </td>
                      <td style={{ padding: "12px 14px", textAlign: "center" }}>
                        <span className="badge" style={{
                          background: String(alloc.status || '').toUpperCase() === "ACTIVE" || String(alloc.status || '').toUpperCase() === "ALLOTTED" ? "rgba(16, 185, 129, 0.12)" : "rgba(245, 158, 11, 0.12)",
                          color: String(alloc.status || '').toUpperCase() === "ACTIVE" || String(alloc.status || '').toUpperCase() === "ALLOTTED" ? "var(--success)" : "var(--warning)",
                          fontSize: "12px",
                          padding: "4px 10px",
                          borderRadius: "8px",
                          fontWeight: "700"
                        }}>
                          <i className={`fa-solid ${String(alloc.status || '').toUpperCase() === "ACTIVE" || String(alloc.status || '').toUpperCase() === "ALLOTTED" ? "fa-key" : "fa-clock"} me-1`}></i>
                          {String(alloc.status || '').toUpperCase() === "ACTIVE" ? "Allotted" : alloc.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="allotments"
          />

          <div style={{ marginTop: "22px", paddingTop: "18px", borderTop: "1px solid var(--border)" }}>
            <h4 style={{ fontSize: "14px", fontWeight: "700", margin: "0 0 12px", color: "var(--text-main)" }}>
              <i className="fa-solid fa-person-walking-arrow-right me-2" style={{ color: "var(--c-warning-fg)" }}></i>
              Outing &amp; Gatepass Requests
            </h4>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!outingForm.purpose.trim()) return;
                setSubmittingOuting(true);
                try {
                  const combineDt = (d, t) => (d ? new Date(`${d}T${t || '09:00'}`) : null);
                  await hostelService.createOuting({
                    studentId: user.studentId,
                    purpose: outingForm.purpose.trim(),
                    outTime: combineDt(outingForm.outDate, outingForm.outTime) || new Date(),
                    expectedReturnTime: combineDt(outingForm.returnDate, outingForm.returnTime),
                  });
                  notify('Outing request submitted to warden.', 'success');
                  setOutingForm({ purpose: '', outDate: '', outTime: '', returnDate: '', returnTime: '' });
                  await loadAllocations(false);
                } catch (err) {
                  notify(err?.response?.data?.message || 'Failed to submit outing request.', 'error');
                } finally {
                  setSubmittingOuting(false);
                }
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginBottom: "14px", alignItems: "end" }}
            >
              <div>
                <label style={{ fontSize: "12px", fontWeight: "700", display: "block", marginBottom: "4px" }}>Purpose / Destination *</label>
                <input
                  type="text"
                  required
                  className="form-control"
                  placeholder="e.g. Home visit / Medical checkup"
                  value={outingForm.purpose}
                  onChange={(e) => setOutingForm({ ...outingForm, purpose: e.target.value })}
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: "700", display: "block", marginBottom: "4px" }}>Out Date &amp; Time</label>
                <div className="outing-datetime" style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 135px", minWidth: "135px" }}>
                    <IndianDateInput
                      className="form-control"
                      value={outingForm.outDate}
                      onChange={(val) => setOutingForm({ ...outingForm, outDate: val })}
                    />
                  </div>
                  <input
                    type="time"
                    className="form-control"
                    style={{ flex: "0 1 130px", minWidth: "120px" }}
                    value={outingForm.outTime}
                    onChange={(e) => setOutingForm({ ...outingForm, outTime: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: "12px", fontWeight: "700", display: "block", marginBottom: "4px" }}>Expected Return</label>
                <div className="outing-datetime" style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 135px", minWidth: "135px" }}>
                    <IndianDateInput
                      className="form-control"
                      value={outingForm.returnDate}
                      onChange={(val) => setOutingForm({ ...outingForm, returnDate: val })}
                    />
                  </div>
                  <input
                    type="time"
                    className="form-control"
                    style={{ flex: "0 1 130px", minWidth: "120px" }}
                    value={outingForm.returnTime}
                    onChange={(e) => setOutingForm({ ...outingForm, returnTime: e.target.value })}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-warning" disabled={submittingOuting} style={{ fontWeight: "700", color: "#fff" }}>
                {submittingOuting ? 'Submitting...' : 'Request Outing'}
              </button>
            </form>
            {outings.length === 0 ? (
              <div style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>No outing requests submitted yet.</div>
            ) : (
              <div style={{ display: "grid", gap: "8px" }}>
                {outings.map((o) => (
                  <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: "8px", background: "var(--bg-canvas)", border: "1px solid var(--border)", fontSize: "12.5px" }}>
                    <div>
                      <strong>{o.purpose}</strong>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                        Out: {o.outTime ? new Date(o.outTime).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                        {o.expectedReturnTime ? ` • Return: ${new Date(o.expectedReturnTime).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                      <span className={`badge ${o.parentApproved ? 'bg-success' : 'bg-secondary'}`}>{o.parentApproved ? 'Parent Consented' : 'No Parent Consent'}</span>
                      <span className="badge bg-primary">{o.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default LmsPortalHostel;
