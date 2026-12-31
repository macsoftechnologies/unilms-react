import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import hostelService from '../../../services/hostel.service';
import studentsService from '../../../services/students.service';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';
import { formatDate } from '../../../utils/date';

const OrgHostelRegistrations = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [hostelRequests, setHostelRequests] = useState([]);
  const [selectedRoomByReq, setSelectedRoomByReq] = useState({});
  const [selectedBedByReq, setSelectedBedByReq] = useState({});
  const [hostels, setHostels] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [students, setStudents] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);
  const [isPolling, setIsPolling] = useState(false);
  const [lastSynced, setLastSynced] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [studentLookupQuery, setStudentLookupQuery] = useState('');
  const [toastMsg, setToastMsg] = useState(null);
  const [modalError, setModalError] = useState('');
  const pollTimerRef = useRef(null);

  const {
    items: rawAllocations,
    total: totalItems,
    page: currentPage,
    pageSize,
    counts,
    loading: listLoading,
    isTruncated,
    search,
    filters,
    setSearch,
    setFilter,
    setPage: setCurrentPage,
    setPageSize,
    resetFilters,
    refresh: refreshAllocations,
  } = usePagedList(
    (params) => hostelService.getAllocations(params),
    {
      defaultPageSize: 10,
      defaultSortBy: 'allocatedFrom',
      defaultSortOrder: 'desc',
    }
  );

  const hostelFilter = filters.hostelId || 'all';
  const statusFilter = filters.status || 'all';
  const loading = loadingLookups || listLoading;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/hostel/allocations/export', {
        format,
        search: search || undefined,
        hostelId: hostelFilter !== 'all' ? hostelFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      }, `hostel-allocations.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      showToast(err.message || 'Export failed', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const showToast = (text, type = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [formData, setFormData] = useState({
    student_id: '',
    hostel_id: '',
    room_id: '',
    bed_no: 'Bed 1',
    joining_date: todayStr,
  });

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoadingLookups(true);
    else setIsPolling(true);

    try {
      const [hList, rList, sList, reqList] = await Promise.all([
        hostelService.getHostels(),
        hostelService.getRooms(),
        studentsService.lookupStudents({ limit: 100 }),
        hostelService.getRequests().catch(() => []),
      ]);
      setHostelRequests(Array.isArray(reqList) ? reqList : []);
      setHostels(Array.isArray(hList) ? hList : []);
      setRooms(Array.isArray(rList) ? rList : []);
      const sItems = Array.isArray(sList) ? sList : (sList?.items || []);
      setStudents(sItems);

      if (sItems.length > 0) {
        setFormData(prev => ({
          ...prev,
          student_id: prev.student_id || sItems[0].id,
          hostel_id: prev.hostel_id || hList[0]?.id || '',
          room_id: prev.room_id || rList[0]?.id || '',
        }));
      }

      if (silent) await refreshAllocations();
      setLastSynced(new Date());
    } catch (e) {
      console.error('Failed to load hostel allocations:', e);
    } finally {
      setLoadingLookups(false);
      setIsPolling(false);
    }
  }, [refreshAllocations]);

  useEffect(() => {
    if (!isModalOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await studentsService.lookupStudents({ q: studentLookupQuery.trim(), limit: 100 });
        setStudents(Array.isArray(res) ? res : (res?.items || []));
      } catch {
        // Keep existing list on lookup error
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [studentLookupQuery, isModalOpen]);

  const allocations = useMemo(() => {
    return (Array.isArray(rawAllocations) ? rawAllocations : []).map(a => ({
      id: a.id,
      student_id: a.studentId,
      student_name: a.student ? `${a.student.firstName} ${a.student.lastName || ''}`.trim() : 'Enrolled Student',
      roll_no: a.student?.rollNumber || 'N/A',
      program_cohort: a.student?.program?.name ? `${a.student.program.name}` : 'B.Tech CSE',
      hostel_id: a.room?.hostelId,
      hostel_name: a.room?.hostel?.name || 'Assigned Block',
      room_id: a.roomId,
      room_no: a.room?.roomNumber || 'N/A',
      room_type: a.room?.roomType || 'Double Sharing',
      bed_no: a.bedNumber || 'Bed 1',
      joining_date: a.allocatedFrom ? new Date(a.allocatedFrom).toLocaleDateString('en-GB') : todayStr,
      status: a.status || 'ACTIVE',
      phone: a.student?.phone || '+91 98765 00000',
    }));
  }, [rawAllocations, todayStr]);

  const paginatedAllocations = allocations;

  useEffect(() => {
    loadData(false);

    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(() => {
      loadData(true);
    }, 30000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [loadData]);

  // Filter available rooms based on selected hostel & student gender
  const availableRooms = useMemo(() => {
    const selStudent = students.find((s) => s.id === formData.student_id);
    const stuGender = String(selStudent?.gender || '').toUpperCase();
    const genderOk = (rm) => {
      const ht = String(rm.hostel?.type || '').toUpperCase();
      if (!stuGender || !ht || ht === 'CO_ED' || ht === 'COED' || ht === 'MIXED') return true;
      if (stuGender === 'FEMALE' || stuGender === 'F') return ht === 'GIRLS' || ht === 'FEMALE';
      if (stuGender === 'MALE' || stuGender === 'M') return ht === 'BOYS' || ht === 'MALE';
      return true;
    };
    const byHostel = formData.hostel_id
      ? rooms.filter((r) => (r.hostelId === formData.hostel_id || r.hostel?.id === formData.hostel_id) && genderOk(r))
      : rooms.filter(genderOk);
    if (byHostel.length > 0) return byHostel;
    const byGender = rooms.filter(genderOk);
    return byGender.length > 0 ? byGender : rooms;
  }, [rooms, formData.hostel_id, formData.student_id, students]);

  // Handle hostel block change in modal
  const handleHostelChange = (hId) => {
    const matchedRooms = rooms.filter(r => r.hostelId === hId || r.hostel?.id === hId);
    setFormData(prev => ({
      ...prev,
      hostel_id: hId,
      room_id: matchedRooms[0]?.id || prev.room_id,
    }));
  };

  // Allocations list comes pre-filtered and paginated from server via usePagedList

  const handleOpenAllocate = () => {
    const firstHostel = hostels[0];
    const matchedRooms = rooms.filter(r => r.hostelId === firstHostel?.id);
    setModalError('');
    setFormData({
      student_id: students[0]?.id || '',
      hostel_id: firstHostel?.id || '',
      room_id: matchedRooms[0]?.id || rooms[0]?.id || '',
      bed_no: 'Bed 1',
      joining_date: todayStr,
    });
    setIsModalOpen(true);
  };

  const handleAllocateSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!formData.student_id || !formData.room_id) {
      const msg = 'Please select both an enrolled student and a hostel room.';
      setModalError(msg);
      showToast(msg, 'danger');
      return;
    }

    const matchedStudent = students.find(s => s.id === formData.student_id);
    const matchedRoom = rooms.find(r => r.id === formData.room_id);
    const matchedHostel = hostels.find(h => h.id === formData.hostel_id);

    const studentName = matchedStudent ? `${matchedStudent.firstName} ${matchedStudent.lastName || ''}`.trim() : 'Student';

    const confirmed = await confirm({
      title: 'Confirm Student Bed Allocation',
      message: `Allocate hostel bed to ${studentName} (${matchedStudent?.rollNumber})?`,
      details: [
        `Candidate: ${studentName} (Roll: ${matchedStudent?.rollNumber})`,
        `Hostel Block: ${matchedHostel?.name || matchedRoom?.hostel?.name}`,
        `Room Number: ${matchedRoom?.roomNumber} (${matchedRoom?.roomType})`,
        `Bed Space: ${formData.bed_no}`,
        `Effective From: ${formatDate(formData.joining_date)}`,
      ],
      confirmText: 'Confirm Allotment',
      type: 'primary',
    });

    if (!confirmed) return;

    try {
      await hostelService.createAllocation({
        studentId: formData.student_id,
        roomId: formData.room_id,
        bedNumber: formData.bed_no,
        allocatedFrom: formData.joining_date,
      });

      setIsModalOpen(false);
      setModalError('');
      showToast(`Hostel bed allocated to ${studentName} successfully!`, 'success');
      await loadData(false);
      await refreshAllocations();
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to allocate hostel bed.';
      setModalError(Array.isArray(msg) ? msg.join(', ') : msg);
      showToast('Failed to allocate hostel bed: ' + (Array.isArray(msg) ? msg.join(', ') : msg), 'danger');
    }
  };

  const handleVacateAllocation = async (item) => {
    const confirmed = await confirm({
      title: 'Vacate Student Hostel Bed',
      message: `Vacate bed for ${item.student_name} (${item.roll_no}) in Room ${item.room_no}?`,
      details: [
        `Student: ${item.student_name}`,
        `Roll Number: ${item.roll_no}`,
        `Hostel & Room: ${item.hostel_name} - ${item.room_no}`,
        `Bed: ${item.bed_no}`,
      ],
      confirmText: 'Yes, Vacate Bed',
      type: 'danger',
    });

    if (!confirmed) return;

    try {
      await hostelService.deleteAllocation(item.id);
      showToast(`Vacated bed for ${item.student_name}.`, 'success');
      await loadData(false);
      await refreshAllocations();
    } catch (err) {
      showToast('Failed to vacate bed: ' + (err?.response?.data?.message || err.message), 'danger');
    }
  };

  return (
    <>
      <ConfirmDialog />
      {toastMsg && (
        <div style={{ position: 'fixed', top: '20px', right: '24px', zIndex: 99999, background: toastMsg.type === 'danger' ? '#EF4444' : '#10B981', color: '#fff', padding: '12px 20px', borderRadius: '10px', fontWeight: '600', boxShadow: '0 8px 24px rgba(0,0,0,0.15)' }}>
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
              <i className="fa-solid fa-user-check"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Room allotments
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Room allotments and vacating.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => loadData(false)}
              className="btn btn-outline"
              style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              title="Refresh Data"
            >
              <i className={`fa-solid fa-rotate-right ${isPolling ? 'fa-spin' : ''}`}></i>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleOpenAllocate}
              style={{
                background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
                color: '#fff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '10px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(217, 119, 6, 0.25)',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Allocate Student Bed</span>
            </button>
            <Link
              to="/unilms/org/hostel"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-building"></i>
              <span>Blocks</span>
            </Link>
            <Link
              to="/unilms/org/hostel/rooms"
              className="btn btn-outline"
              style={{ padding: '10px 18px', borderRadius: '10px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', background: 'var(--card-bg, #fff)', fontWeight: '700', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap' }}
            >
              <i className="fa-solid fa-door-open"></i>
              <span>Rooms</span>
            </Link>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <ListFilters
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search candidate by name, roll number, or room..."
          statusChips={[
            { value: 'all', label: 'All Statuses', count: counts?.all },
            { value: 'ACTIVE', label: 'Active', count: counts?.ACTIVE },
            { value: 'VACATED', label: 'Vacated', count: counts?.VACATED },
          ]}
          activeStatus={statusFilter}
          onStatusChange={(val) => setFilter('status', val === 'all' ? '' : val)}
          extraFilters={[
            {
              key: 'hostelId',
              label: 'Hostel Block',
              value: hostelFilter,
              options: [
                { value: 'all', label: 'All Hostel Blocks' },
                ...hostels.map((h) => ({ value: h.id, label: h.name })),
              ],
              onChange: (val) => setFilter('hostelId', val === 'all' ? '' : val),
            },
          ]}
          onReset={resetFilters}
          onExport={handleExport}
          exporting={exporting}
          exportWarning={exportWarning}
          isTruncated={isTruncated}
          total={totalItems}
        />

        {/* Allocations Table Card */}
        {hostelRequests.filter(r => r.status === 'Pending').length > 0 && (
          <div style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid #FDE68A', padding: '20px 24px', marginBottom: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <h3 style={{ margin: '0 0 14px 0', fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--c-warning-fg)' }}>
              <i className="fa-solid fa-inbox"></i> Pending Student Hostel Requests ({hostelRequests.filter(r => r.status === 'Pending').length})
            </h3>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--c-warning-bg)', borderBottom: '1px solid #FDE68A' }}>
                    <th style={{ padding: '10px 12px', fontWeight: 700 }}>Student</th>
                    <th style={{ padding: '10px 12px', fontWeight: 700 }}>Preference &amp; Move-in</th>
                    <th style={{ padding: '10px 12px', fontWeight: 700 }}>Allot Room</th>
                    <th style={{ padding: '10px 12px', fontWeight: 700, textAlign: 'right' }}>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {hostelRequests.filter(r => r.status === 'Pending').map((req) => {
                    const stuGender = String(req.student?.gender || '').toUpperCase();
                    const genderOk = (rm) => {
                      const ht = String(rm.hostel?.type || '').toUpperCase();
                      if (!stuGender || !ht || ht === 'CO_ED' || ht === 'COED' || ht === 'MIXED') return true;
                      if (stuGender === 'FEMALE' || stuGender === 'F') return ht === 'GIRLS' || ht === 'FEMALE';
                      if (stuGender === 'MALE' || stuGender === 'M') return ht === 'BOYS' || ht === 'MALE';
                      return true;
                    };
                    const freeRooms = rooms.filter((rm) => Number(rm.occupied || 0) < Number(rm.capacity || 0) && genderOk(rm));
                    const chosenRoomId = selectedRoomByReq[req.id] || freeRooms[0]?.id || '';
                    const chosenRoom = freeRooms.find((rm) => rm.id === chosenRoomId);
                    const takenBeds = new Set(
                      allocations
                        .filter((a) => a.room_id === chosenRoomId && String(a.status || '').toUpperCase() === 'ACTIVE')
                        .map((a) => String(a.bed_no || '').trim().toLowerCase())
                    );
                    const freeBeds = chosenRoom
                      ? Array.from({ length: Number(chosenRoom.capacity || 0) }, (_, idx) => `Bed-${idx + 1}`).filter(
                          (b) => !takenBeds.has(b.toLowerCase())
                        )
                      : [];
                    const chosenBed = selectedBedByReq[req.id] && freeBeds.includes(selectedBedByReq[req.id])
                      ? selectedBedByReq[req.id]
                      : (freeBeds[0] || '');
                    return (
                      <tr key={req.id} style={{ borderBottom: '1px solid #FEF3C7' }}>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 700 }}>{req.student ? `${req.student.firstName} ${req.student.lastName || ''}`.trim() : 'Student'}</div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{req.student?.rollNumber}</div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600 }}>{req.roomType || 'Standard'}</div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>From {String(req.fromDate || '').slice(0, 10)} {req.reason ? `• ${req.reason}` : ''}</div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <select
                              value={chosenRoomId}
                              onChange={(e) => setSelectedRoomByReq((prev) => ({ ...prev, [req.id]: e.target.value }))}
                              style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '12.5px' }}
                            >
                              {freeRooms.length === 0 ? (
                                <option value="">No rooms with free beds</option>
                              ) : (
                                freeRooms.map((rm) => (
                                  <option key={rm.id} value={rm.id}>
                                    {rm.hostel?.name || 'Hostel'} - Room {rm.roomNumber} ({rm.capacity - rm.occupied} free • ₹{rm.monthlyFee || 0})
                                  </option>
                                ))
                              )}
                            </select>
                            <select
                              value={chosenBed}
                              onChange={(e) => setSelectedBedByReq((prev) => ({ ...prev, [req.id]: e.target.value }))}
                              disabled={freeBeds.length === 0}
                              style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '12.5px' }}
                            >
                              {freeBeds.length === 0 ? (
                                <option value="">No free beds</option>
                              ) : (
                                freeBeds.map((b) => (
                                  <option key={b} value={b}>{b}</option>
                                ))
                              )}
                            </select>
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              disabled={!chosenRoomId || !chosenBed}
                              onClick={async () => {
                                try {
                                  await hostelService.decideRequest(req.id, { decision: 'Approved', roomId: chosenRoomId, bedNumber: chosenBed });
                                  showToast('Hostel room allotted and request approved!', 'success');
                                  await loadData(false);
      await refreshAllocations();
                                } catch (err) {
                                  showToast(err?.response?.data?.message || err.message || 'Failed to allot room.', 'danger');
                                }
                              }}
                              style={{ padding: '5px 10px', borderRadius: '6px', border: 'none', background: '#16A34A', color: '#fff', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Approve &amp; Allot
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const rejectReason = window.prompt('Enter rejection reason:');
                                if (!rejectReason || !rejectReason.trim()) return;
                                try {
                                  await hostelService.decideRequest(req.id, { decision: 'Rejected', rejectReason: rejectReason.trim() });
                                  showToast('Hostel request rejected.', 'success');
                                  await loadData(false);
      await refreshAllocations();
                                } catch (err) {
                                  showToast(err?.response?.data?.message || err.message || 'Failed to reject request.', 'danger');
                                }
                              }}
                              style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #FECACA', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div style={{ background: 'var(--c-surface)', borderRadius: '16px', border: '1px solid var(--c-border)', padding: '18px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
          <h3 style={{ margin: '0 0 16px 0', fontSize: '14px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <i className="fa-solid fa-id-card-clip" style={{ color: 'var(--c-warning-fg)' }}></i> Enrolled Resident Ledger ({totalItems})
          </h3>

          {loading ? (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <TableSkeletonLoader rows={6} columns={7} />
              </tbody>
            </table>
          ) : paginatedAllocations.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--c-text-muted)' }}>
              <i className="fa-solid fa-user-xmark" style={{ fontSize: '36px', color: '#CBD5E1', marginBottom: '12px' }}></i>
              <p style={{ margin: 0, fontWeight: '700', fontSize: '13.5px' }}>No student hostel allocations match the selected criteria.</p>
            </div>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '2px solid var(--c-border)' }}>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Roll No</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Resident Name</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Hostel Block</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Room &amp; Bed</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase' }}>Allotted Date</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)', fontSize: '12px', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedAllocations.map((item) => (
                      <tr key={item.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-brand)' }}>
                          {item.roll_no}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: '700', color: 'var(--c-text-strong)' }}>{item.student_name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{item.phone}</div>
                        </td>
                        <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-text)' }}>
                          {item.hostel_name}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ fontWeight: '700', color: 'var(--c-warning-fg)' }}>Room {item.room_no}</span>
                          <span style={{ fontSize: '12px', color: 'var(--c-text-muted)', display: 'block' }}>{item.bed_no}</span>
                        </td>
                        <td style={{ padding: '12px 14px', color: 'var(--c-text-muted)' }}>
                          {item.joining_date}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <span style={{
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '12px',
                            fontWeight: '700',
                            background: item.status === 'ACTIVE' ? '#DCFCE7' : '#F1F5F9',
                            color: item.status === 'ACTIVE' ? '#15803D' : '#64748B'
                          }}>
                            {item.status}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => handleVacateAllocation(item)}
                            style={{
                              background: 'var(--c-danger-bg)',
                              color: 'var(--c-danger-fg)',
                              border: 'none',
                              borderRadius: '6px',
                              padding: '5px 12px',
                              fontSize: '12px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <i className="fa-solid fa-arrow-right-from-bracket"></i> Vacate Bed
                          </button>
                        </td>
                      </tr>
                    ))}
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

        {/* Allocate Bed Modal */}
        {isModalOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '16px' }}>
            <div style={{ background: 'var(--c-surface)', borderRadius: '16px', width: '100%', maxWidth: '520px', padding: '18px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--c-border)', paddingBottom: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700', color: 'var(--c-text-strong)' }}>
                  <i className="fa-solid fa-user-plus text-warning me-2"></i> Allocate Student to Hostel Bed
                </h3>
                <button type="button" onClick={() => setIsModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '15px', color: 'var(--c-text-muted)', cursor: 'pointer' }}>&times;</button>
              </div>

              <form onSubmit={handleAllocateSubmit}>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Select Enrolled Candidate</label>
                  <select
                    value={formData.student_id}
                    onChange={(e) => setFormData({ ...formData, student_id: e.target.value })}
                    required
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                  >
                    <option value="">-- Select Student --</option>
                    {students.map(s => (
                      <option key={s.id} value={s.id}>{s.firstName} {s.lastName || ''} ({s.rollNumber})</option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Hostel Block</label>
                    <select
                      value={formData.hostel_id}
                      onChange={(e) => handleHostelChange(e.target.value)}
                      required
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    >
                      {hostels.map(h => (
                        <option key={h.id} value={h.id}>{h.name} ({h.type})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Room Number</label>
                    <select
                      value={formData.room_id}
                      onChange={(e) => setFormData({ ...formData, room_id: e.target.value })}
                      required
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    >
                      <option value="">-- Select Room --</option>
                      {availableRooms.map(r => (
                        <option key={r.id} value={r.id}>Room {r.roomNumber} ({r.roomType})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Bed Space</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bed A-1 (Window)"
                      value={formData.bed_no}
                      onChange={(e) => setFormData({ ...formData, bed_no: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: 'var(--c-text)', marginBottom: '6px', textTransform: 'uppercase' }}>Effective From</label>
                    <IndianDateInput
                      value={formData.joining_date}
                      onChange={(val) => setFormData({ ...formData, joining_date: val })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '13px' }}
                    />
                  </div>
                </div>

                {modalError && (
                  <div style={{ background: 'var(--c-danger-bg)', border: '1px solid #FECACA', color: 'var(--c-danger-fg)', padding: '10px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '600', marginBottom: '14px' }}>
                    {modalError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: '9px 16px', borderRadius: '8px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', fontWeight: '700', fontSize: '13px', cursor: 'pointer', color: 'var(--c-text)' }}>Cancel</button>
                  <button type="submit" style={{ padding: '9px 20px', borderRadius: '8px', border: 'none', background: '#D97706', color: '#fff', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>Confirm Allotment</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgHostelRegistrations;
