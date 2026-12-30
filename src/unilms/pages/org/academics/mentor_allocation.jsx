import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, TablePagination } from '../../../components';
import { mentoringService } from '../../../services/mentoring.service';
import { academicsService } from '../../../services/academics.service';
import { formatDate } from '../../../utils/date';

const OrgMentorAllocation = () => {
  const [rows, setRows] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [summary, setSummary] = useState({ totalStudents: 0, assigned: 0, unassigned: 0 });
  const [cohorts, setCohorts] = useState([]);
  const [sections, setSections] = useState([]);

  const [cohortId, setCohortId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [staffFilter, setStaffFilter] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingId, setSavingId] = useState('');

  // Bulk modal state
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkCohortId, setBulkCohortId] = useState('');
  const [bulkSectionId, setBulkSectionId] = useState('');
  const [selectedStaffIds, setSelectedStaffIds] = useState([]);
  const [studentsPerMentor, setStudentsPerMentor] = useState('');
  const [onlyUnassignedBulk, setOnlyUnassignedBulk] = useState(true);
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    const loadDropdowns = async () => {
      try {
        const [cohRes, secRes] = await Promise.all([
          academicsService.getCohorts(),
          academicsService.getSections(),
        ]);
        setCohorts(Array.isArray(cohRes) ? cohRes : (cohRes?.items || []));
        setSections(Array.isArray(secRes) ? secRes : (secRes?.items || []));
      } catch {
        // ignore dropdown errors
      }
    };
    loadDropdowns();
  }, []);

  const fetchAssignments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await mentoringService.getAssignments({
        page,
        pageSize,
        cohortId: cohortId || undefined,
        sectionId: sectionId || undefined,
        staffId: staffFilter || undefined,
        unassignedOnly: unassignedOnly ? 'true' : undefined,
        search: search.trim() || undefined,
      });
      setRows(res?.items || []);
      setTotal(res?.total || 0);
      setSummary(res?.summary || { totalStudents: 0, assigned: 0, unassigned: 0 });
      setMentors(res?.mentors || []);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load mentor assignments.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, cohortId, sectionId, staffFilter, unassignedOnly, search]);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  const handleSingleAssign = async (studentId, newStaffId) => {
    if (!newStaffId) return;
    setSavingId(studentId);
    setError('');
    setSuccess('');
    try {
      await mentoringService.bulkAssign({
        assignments: [{ studentId, staffId: newStaffId }],
      });
      setSuccess('Mentor updated successfully.');
      await fetchAssignments();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to update mentor.');
    } finally {
      setSavingId('');
    }
  };

  const handleUnassign = async (assignmentId, studentName) => {
    if (!assignmentId) return;
    setSavingId(assignmentId);
    setError('');
    setSuccess('');
    try {
      await mentoringService.unassign(assignmentId);
      setSuccess(`Removed mentor assignment for ${studentName}.`);
      await fetchAssignments();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to unassign mentor.');
    } finally {
      setSavingId('');
    }
  };

  const toggleBulkStaff = (id) => {
    setSelectedStaffIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBulkSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!bulkCohortId && !bulkSectionId) {
      setError('Select a batch or section for bulk mentor allocation.');
      return;
    }
    if (selectedStaffIds.length === 0) {
      setError('Select at least one faculty mentor.');
      return;
    }
    setBulkSaving(true);
    try {
      const res = await mentoringService.bulkAssign({
        cohortId: bulkCohortId || undefined,
        sectionId: bulkSectionId || undefined,
        staffIds: selectedStaffIds,
        studentsPerMentor: studentsPerMentor ? Number(studentsPerMentor) : undefined,
        onlyUnassigned: onlyUnassignedBulk,
      });
      setSuccess(`Assigned ${res?.assignedCount || 0} student(s) across ${res?.mentorCount || selectedStaffIds.length} mentor(s).`);
      setShowBulkModal(false);
      setSelectedStaffIds([]);
      setStudentsPerMentor('');
      await fetchAssignments();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Bulk mentor allocation failed.');
    } finally {
      setBulkSaving(false);
    }
  };

  const filteredSections = bulkCohortId
    ? sections.filter((s) => s.cohortId === bulkCohortId)
    : sections;

  const filterBarSections = cohortId
    ? sections.filter((s) => s.cohortId === cohortId)
    : sections;

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Mentor Allocation</h4>
          <p className="text-muted mb-0">Assign faculty mentors to student batches and monitor mentorship coverage.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setBulkCohortId(cohortId || '');
            setBulkSectionId(sectionId || '');
            setShowBulkModal(true);
          }}
        >
          <i className="fa-solid fa-users-gear me-2"></i> Bulk Assign Mentors
        </button>
      </div>

      {error && (
        <div className="alert alert-danger d-flex justify-content-between align-items-center mb-3">
          <span>{error}</span>
          <button type="button" className="btn-close" onClick={() => setError('')}></button>
        </div>
      )}
      {success && (
        <div className="alert alert-success d-flex justify-content-between align-items-center mb-3">
          <span>{success}</span>
          <button type="button" className="btn-close" onClick={() => setSuccess('')}></button>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card border-0 shadow-sm p-3">
            <div className="text-muted small fw-semibold text-uppercase">Active Students in Scope</div>
            <div className="fs-3 fw-bold mt-1">{summary.totalStudents}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-0 shadow-sm p-3">
            <div className="text-muted small fw-semibold text-uppercase">Mentor Assigned</div>
            <div className="fs-3 fw-bold text-success mt-1">{summary.assigned}</div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-0 shadow-sm p-3">
            <div className="text-muted small fw-semibold text-uppercase">Unassigned Students</div>
            <div className="fs-3 fw-bold text-warning mt-1">{summary.unassigned}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-2 align-items-end">
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Search Student</label>
            <input
              type="text"
              className="form-control"
              placeholder="Roll no. or name..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Batch</label>
            <select
              className="form-select"
              value={cohortId}
              onChange={(e) => { setCohortId(e.target.value); setSectionId(''); setPage(1); }}
            >
              <option value="">All Batches</option>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <label className="form-label small fw-semibold">Section</label>
            <select
              className="form-select"
              value={sectionId}
              onChange={(e) => { setSectionId(e.target.value); setPage(1); }}
            >
              <option value="">All Sections</option>
              {filterBarSections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Filter by Mentor</label>
            <select
              className="form-select"
              value={staffFilter}
              onChange={(e) => { setStaffFilter(e.target.value); setUnassignedOnly(false); setPage(1); }}
            >
              <option value="">All Mentors</option>
              {mentors.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.activeMentees})</option>
              ))}
            </select>
          </div>
          <div className="col-md-2">
            <div className="form-check mb-2">
              <input
                id="unassignedOnlyToggle"
                type="checkbox"
                className="form-check-input"
                checked={unassignedOnly}
                onChange={(e) => {
                  setUnassignedOnly(e.target.checked);
                  if (e.target.checked) setStaffFilter('');
                  setPage(1);
                }}
              />
              <label htmlFor="unassignedOnlyToggle" className="form-check-label small fw-semibold">
                Unassigned only
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Allocation Table */}
      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Roll No</th>
                <th>Student</th>
                <th>Batch &amp; Section</th>
                <th>Current Mentor</th>
                <th>Since</th>
                <th style={{ minWidth: '240px' }}>Assign / Reassign</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={6} />
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    No students match the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.studentId}>
                    <td className="fw-semibold">{r.rollNumber}</td>
                    <td>
                      <div className="fw-semibold">{r.studentName}</div>
                      <div className="small text-muted">Sem {r.semester} &bull; {r.program?.code || r.program?.name || '—'}</div>
                    </td>
                    <td>
                      {r.cohort?.name || '—'}{r.section?.name ? ` (${r.section.name})` : ''}
                    </td>
                    <td>
                      {r.mentor ? (
                        <div>
                          <span className="badge bg-success-subtle text-success me-2">Assigned</span>
                          <span className="fw-semibold">{r.mentor.name}</span>
                          <div className="small text-muted">{r.mentor.designation}</div>
                        </div>
                      ) : (
                        <span className="badge bg-warning-subtle text-warning">Unassigned</span>
                      )}
                    </td>
                    <td className="small text-muted">
                      {r.fromDate ? formatDate(r.fromDate) : '—'}
                    </td>
                    <td>
                      <div className="d-flex gap-2 align-items-center">
                        <select
                          className="form-select form-select-sm"
                          value={r.mentor?.id || ''}
                          disabled={savingId === r.studentId}
                          onChange={(e) => handleSingleAssign(r.studentId, e.target.value)}
                        >
                          <option value="">Select Mentor...</option>
                          {mentors.map((m) => (
                            <option key={m.id} value={m.id}>{m.name} ({m.activeMentees})</option>
                          ))}
                        </select>
                        {r.assignmentId && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            title="Unassign mentor"
                            disabled={savingId === r.assignmentId}
                            onClick={() => handleUnassign(r.assignmentId, r.studentName)}
                          >
                            <i className="fa-solid fa-xmark"></i>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-3 border-top">
          <TablePagination
            currentPage={page}
            pageSize={pageSize}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
            itemName="students"
          />
        </div>
      </div>

      {/* Bulk Assign Modal */}
      {showBulkModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleBulkSubmit}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Bulk Assign Faculty Mentors</h5>
                <button type="button" className="btn-close" onClick={() => setShowBulkModal(false)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Batch *</label>
                    <select
                      className="form-select"
                      value={bulkCohortId}
                      onChange={(e) => { setBulkCohortId(e.target.value); setBulkSectionId(''); }}
                    >
                      <option value="">Select Batch...</option>
                      {cohorts.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Section (Optional)</label>
                    <select
                      className="form-select"
                      value={bulkSectionId}
                      onChange={(e) => setBulkSectionId(e.target.value)}
                    >
                      <option value="">All Sections in Batch</option>
                      {filteredSections.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Students per Mentor (Optional)</label>
                    <input
                      type="number"
                      min="1"
                      className="form-control"
                      placeholder="Leave blank to split evenly"
                      value={studentsPerMentor}
                      onChange={(e) => setStudentsPerMentor(e.target.value)}
                    />
                  </div>
                  <div className="col-md-6 d-flex align-items-end">
                    <div className="form-check mb-2">
                      <input
                        id="onlyUnassignedBulk"
                        type="checkbox"
                        className="form-check-input"
                        checked={onlyUnassignedBulk}
                        onChange={(e) => setOnlyUnassignedBulk(e.target.checked)}
                      />
                      <label htmlFor="onlyUnassignedBulk" className="form-check-label fw-semibold">
                        Only assign currently unassigned students
                      </label>
                    </div>
                  </div>
                </div>

                <label className="form-label fw-semibold">
                  Select Faculty Mentors ({selectedStaffIds.length} selected)
                </label>
                <div className="border rounded p-2" style={{ maxHeight: '240px', overflowY: 'auto' }}>
                  {mentors.map((m) => (
                    <label
                      key={m.id}
                      className="d-flex align-items-center justify-content-between p-2 rounded hover-bg-light"
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="d-flex align-items-center gap-2">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={selectedStaffIds.includes(m.id)}
                          onChange={() => toggleBulkStaff(m.id)}
                        />
                        <span className="fw-semibold">{m.name}</span>
                        <span className="small text-muted">({m.designation})</span>
                      </div>
                      <span className="badge bg-light text-dark">{m.activeMentees} mentees</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowBulkModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={bulkSaving}>
                  {bulkSaving ? 'Assigning...' : 'Assign Mentors'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgMentorAllocation;
