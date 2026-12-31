import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import hostelService from '../../../services/hostel.service';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog } from '../../../components';

const OrgHostelIndex = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [hostels, setHostels] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [outings, setOutings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const pollTimerRef = useRef(null);

  const showToast = (text, type = 'danger') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const [formData, setFormData] = useState({
    name: '',
    type: 'BOYS',
    location: 'North Campus Quadrangle',
    warden_name: '',
    warden_contact: '',
    capacity: 100,
  });

  const loadHostelData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setIsPolling(true);

    try {
      const [hList, rList, aList, oList] = await Promise.all([
        hostelService.getHostels(),
        hostelService.getRooms(),
        hostelService.getAllocations(),
        hostelService.getOutings(),
      ]);

      setHostels(Array.isArray(hList) ? hList : []);
      setRooms(Array.isArray(rList) ? rList : []);
      setAllocations(Array.isArray(aList) ? aList : []);
      setOutings(Array.isArray(oList) ? oList : []);
      setLastSynced(new Date());
    } catch (err) {
      console.error('Failed to load hostel data:', err);
    } finally {
      setLoading(false);
      setIsPolling(false);
    }
  }, []);

  useEffect(() => {
    loadHostelData(false);

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(() => {
      loadHostelData(true);
    }, 30000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [loadHostelData]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedHostels,
    totalItems
  } = useTablePagination(hostels, 10);

  const totalCapacity = hostels.reduce((sum, h) => sum + Number(h.capacity || 0), 0);
  const totalHostels = hostels.length;
  const totalRooms = rooms.length;
  const activeResidents = allocations.filter((a) => a.status === 'ACTIVE').length;
  const activeOutings = outings.filter((o) => o.status === 'APPROVED' || o.status === 'OUTSIDE').length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name) return;

    const confirmed = await confirm({
      title: 'Confirm Add Hostel Block',
      message: `Establish new residential facility "${formData.name}"?`,
      details: [
        `Block Name: ${formData.name}`,
        `Type: ${formData.type} Hostel`,
        `Warden: ${formData.warden_name || 'To Be Assigned'} (${formData.warden_contact || 'N/A'})`,
        `Initial Capacity: ${formData.capacity} beds`,
      ],
      confirmText: 'Create Block',
      type: 'primary',
    });

    if (!confirmed) return;

    try {
      await hostelService.createHostel({
        name: formData.name,
        type: formData.type,
        location: formData.location,
        warden_name: formData.warden_name,
        warden_contact: formData.warden_contact,
        capacity: Number(formData.capacity),
      });

      setIsModalOpen(false);
      setFormData({
        name: '',
        type: 'BOYS',
        location: 'North Campus Quadrangle',
        warden_name: '',
        warden_contact: '',
        capacity: 100,
      });
      await loadHostelData(false);
    } catch (err) {
      console.error('Failed to create hostel block:', err);
      showToast('Error creating block: ' + (err?.response?.data?.message || err.message));
    }
  };

  const handleDeleteHostel = async (hostel) => {
    const confirmed = await confirm({
      title: 'Delete Hostel Block',
      message: `Are you sure you want to decommission "${hostel.name}"? All associated rooms and bed records will be removed.`,
      confirmText: 'Yes, Delete Block',
      type: 'danger',
    });

    if (!confirmed) return;

    try {
      await hostelService.deleteHostel(hostel.id);
      await loadHostelData(false);
    } catch (err) {
      showToast('Failed to delete block: ' + (err?.response?.data?.message || err.message));
    }
  };

  return (
    <>
      <ConfirmDialog />
      {toastMsg && (
        <div style={{ position: 'fixed', top: '20px', right: '24px', zIndex: 9999, background: toastMsg.type === 'danger' ? '#EF4444' : '#10B981', color: '#fff', padding: '12px 20px', borderRadius: '10px', fontWeight: '600', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}>
          {toastMsg.text}
        </div>
      )}
      <section className="view-section active">
        {/* Top Header Card */}
        <div
          style={{
            background: 'var(--card-bg, #fff)',
            border: '1px solid var(--border-color)',
            borderRadius: '16px',
            padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
            marginBottom: '20px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '46px',
                height: '46px',
                minWidth: '46px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #F59E0B, #D97706)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(217, 119, 6, 0.3)'
              }}
            >
              <i className="fa-solid fa-bed"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Hostel
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Blocks, wardens and bed occupancy.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => loadHostelData(false)}
              className="btn btn-outline"
              style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              title="Refresh Data"
            >
              <i className={`fa-solid fa-rotate-right ${isPolling ? 'fa-spin' : ''}`}></i>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsModalOpen(true)}
              style={{ background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', color: '#fff', border: 'none', padding: '10px 18px', borderRadius: '10px', fontSize: '13px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', boxShadow: '0 4px 14px rgba(217, 119, 6, 0.25)', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Add Hostel Block</span>
            </button>
            <Link
              to="/unilms/org/hostel/rooms"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-door-open" style={{ color: 'var(--c-warning-fg)' }}></i>
              <span>Rooms ({totalRooms})</span>
            </Link>
            <Link
              to="/unilms/org/hostel/registrations"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-user-check" style={{ color: 'var(--c-warning-fg)' }}></i>
              <span>Allocations ({activeResidents})</span>
            </Link>
            <Link
              to="/unilms/org/hostel/outings"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-person-walking-arrow-right" style={{ color: 'var(--c-warning-fg)' }}></i>
              <span>Outings ({outings.length})</span>
            </Link>
          </div>
        </div>

        {/* 4 Metric KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '14px', marginBottom: '16px' }}>
          <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #F59E0B' }}>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Total Hostel Capacity</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-warning-fg)', marginTop: '6px' }}>{totalCapacity} Beds</div>
            <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)', marginTop: '3px' }}>Across {totalHostels} Blocks</div>
          </div>
          <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #10B981' }}>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Active Residents</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '6px' }}>{activeResidents} Enrolled</div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-success-fg)', marginTop: '3px' }}>
              <i className="fa-solid fa-circle-check me-1"></i> Bed Allocations Confirmed
            </div>
          </div>
          <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #4F46E5' }}>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Hostel Rooms</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: 'var(--c-brand)', marginTop: '6px' }}>{totalRooms} Rooms</div>
            <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)', marginTop: '3px' }}>Single &amp; Sharing Suites</div>
          </div>
          <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', padding: '16px 18px', borderLeft: '4px solid #06B6D4' }}>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>Active Gatepasses / Outings</div>
            <div style={{ fontSize: '20px', fontWeight: '700', color: '#0891B2', marginTop: '6px' }}>{activeOutings} Outside</div>
            <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)', marginTop: '3px' }}>Warden Approved Exits</div>
          </div>
        </div>

        {/* Hostel Blocks Table Card */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-building" style={{ color: 'var(--c-warning-fg)' }}></i> Campus Residential Blocks ({totalItems})
          </h3>

          {loading ? (
            <TableSkeletonLoader standalone rows={4} columns={6} />
          ) : paginatedHostels.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--c-text-muted)' }}>
              <i className="fa-solid fa-hotel" style={{ fontSize: '36px', color: '#CBD5E1', marginBottom: '12px' }}></i>
              <p style={{ margin: 0, fontWeight: '700', fontSize: '13.5px' }}>No hostel blocks registered. Click "Add Hostel Block" to establish one.</p>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)' }}>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Block Name</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Type</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Campus Location</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Resident Warden</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Capacity</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedHostels.map((h) => {
                      const isBoys = (h.type || '').toUpperCase() === 'BOYS';
                      return (
                        <tr key={h.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                            {h.name}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{
                              padding: '4px 10px',
                              borderRadius: '20px',
                              fontSize: '12px',
                              fontWeight: '700',
                              background: isBoys ? '#EEF2FF' : '#FCE7F3',
                              color: isBoys ? '#4F46E5' : '#BE185D'
                            }}>
                              <i className={`fa-solid ${isBoys ? 'fa-mars' : 'fa-venus'} me-1`}></i>
                              {h.type}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                            {h.location || 'Campus Quadrangle'}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>{h.wardenName || 'Assigned Staff'}</div>
                            <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{h.wardenContact || '+91 98000 00000'}</div>
                          </td>
                          <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                            {h.capacity} Beds
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            <Link
                              to={`/unilms/org/hostel/rooms?hostelId=${h.id}`}
                              style={{
                                background: 'var(--c-brand-tint)',
                                color: 'var(--c-brand)',
                                textDecoration: 'none',
                                padding: '4px 10px',
                                borderRadius: '6px',
                                fontSize: '12px',
                                fontWeight: '700',
                                marginRight: '8px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <i className="fa-solid fa-door-open"></i> Rooms
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDeleteHostel(h)}
                              style={{
                                background: 'var(--c-danger-bg)',
                                color: 'var(--c-danger-fg)',
                                border: 'none',
                                borderRadius: '6px',
                                padding: '4px 10px',
                                fontSize: '12px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <TablePagination
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                pageSize={pageSize}
                setPageSize={setPageSize}
                totalItems={totalItems}
              />
            </>
          )}
        </div>

        {/* Add Hostel Modal */}
        {isModalOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}>
            <div style={{ background: 'var(--c-surface)', borderRadius: '16px', width: '100%', maxWidth: '520px', padding: '18px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-hotel text-warning me-2"></i> Register Hostel Block
                </h3>
                <button type="button" onClick={() => setIsModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}>&times;</button>
              </div>

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Block Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Block C - Ramanujan Hall of Residence"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Hostel Type</label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    >
                      <option value="BOYS">Boys Hostel</option>
                      <option value="GIRLS">Girls Hostel</option>
                      <option value="CO-ED">Co-Ed Executive</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Capacity (Beds)</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.capacity}
                      onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Campus Location</label>
                  <input
                    type="text"
                    placeholder="e.g. North Campus Residential Quadrangle"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Warden Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Dr. A. P. Sengupta"
                      value={formData.warden_name}
                      onChange={(e) => setFormData({ ...formData, warden_name: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Warden Phone</label>
                    <input
                      type="text"
                      placeholder="e.g. +91 98450 11223"
                      value={formData.warden_contact}
                      onChange={(e) => setFormData({ ...formData, warden_contact: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', fontSize: '13px', cursor: 'pointer', color: 'var(--c-text)' }}>Cancel</button>
                  <button type="submit" style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', background: '#D97706', color: '#fff', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>Save Block</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgHostelIndex;
