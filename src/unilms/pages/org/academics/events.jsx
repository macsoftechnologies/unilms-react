import React, { useState, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, IndianDateInput, TablePagination } from '../../../components';
import { eventsService } from '../../../services/events.service';
import { academicsService } from '../../../services/academics.service';
import { formatDate, getCurrentAcademicYear } from '../../../utils/date';

const EVENT_TYPES = [
  'SEMINAR',
  'WORKSHOP',
  'FDP',
  'EXTENSION',
  'NSS',
  'NCC',
  'CULTURAL',
  'SPORTS',
  'INDUSTRIAL_VISIT',
  'GUEST_LECTURE',
  'OTHER',
];

const PARTICIPANT_ROLES = ['PARTICIPANT', 'ORGANISER', 'VOLUNTEER', 'WINNER'];

const OrgEventsPage = () => {
  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [sections, setSections] = useState([]);

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'calendar'
  const [filterType, setFilterType] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Event modal
  const [showEventModal, setShowEventModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    title: '',
    type: 'SEMINAR',
    departmentId: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    venue: '',
    resourcePerson: '',
    collaborator: '',
    studentCount: 0,
    staffCount: 0,
    externalCount: 0,
    budget: '',
    reportText: '',
    status: 'PLANNED',
    academicYear: getCurrentAcademicYear(),
  });
  const [saving, setSaving] = useState(false);

  // Participants modal
  const [participantsEvent, setParticipantsEvent] = useState(null);
  const [partForm, setPartForm] = useState({ cohortId: '', sectionId: '', role: 'PARTICIPANT' });
  const [savingParts, setSavingParts] = useState(false);

  useEffect(() => {
    const loadMeta = async () => {
      try {
        const [deptRes, cohRes, secRes] = await Promise.all([
          academicsService.getDepartments(),
          academicsService.getCohorts(),
          academicsService.getSections(),
        ]);
        setDepartments(Array.isArray(deptRes) ? deptRes : (deptRes?.items || []));
        setCohorts(Array.isArray(cohRes) ? cohRes : (cohRes?.items || []));
        setSections(Array.isArray(secRes) ? secRes : (secRes?.items || []));
      } catch {
        // ignore
      }
    };
    loadMeta();
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listRes, sumRes] = await Promise.all([
        eventsService.getAll({
          page,
          pageSize,
          type: filterType || undefined,
          departmentId: filterDept || undefined,
          status: filterStatus || undefined,
          search: search.trim() || undefined,
        }),
        eventsService.getSummary(),
      ]);
      setEvents(listRes?.items || []);
      setTotal(listRes?.total || 0);
      setSummary(sumRes || null);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load events.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, filterType, filterDept, filterStatus, search]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      title: '',
      type: 'SEMINAR',
      departmentId: '',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      venue: '',
      resourcePerson: '',
      collaborator: '',
      studentCount: 0,
      staffCount: 0,
      externalCount: 0,
      budget: '',
      reportText: '',
      status: 'PLANNED',
      academicYear: getCurrentAcademicYear(),
    });
    setShowEventModal(true);
  };

  const openEditModal = (ev) => {
    setEditingId(ev.id);
    setForm({
      title: ev.title || '',
      type: ev.type || 'SEMINAR',
      departmentId: ev.departmentId || '',
      startDate: ev.startDate ? String(ev.startDate).slice(0, 10) : '',
      endDate: ev.endDate ? String(ev.endDate).slice(0, 10) : '',
      venue: ev.venue || '',
      resourcePerson: ev.resourcePerson || '',
      collaborator: ev.collaborator || '',
      studentCount: ev.studentCount ?? 0,
      staffCount: ev.staffCount ?? 0,
      externalCount: ev.externalCount ?? 0,
      budget: ev.budget ?? '',
      reportText: ev.reportText || '',
      status: ev.status || 'PLANNED',
      academicYear: ev.academicYear || getCurrentAcademicYear(),
    });
    setShowEventModal(true);
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        ...form,
        departmentId: form.departmentId || null,
        endDate: form.endDate || null,
        budget: form.budget === '' ? null : Number(form.budget),
      };
      if (editingId) {
        await eventsService.update(editingId, payload);
        setSuccess('Event updated successfully.');
      } else {
        await eventsService.create(payload);
        setSuccess('Event created successfully.');
      }
      setShowEventModal(false);
      await loadEvents();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to save event.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id) => {
    setError('');
    setSuccess('');
    try {
      await eventsService.approve(id);
      setSuccess('Event approved for NAAC/IQAC records.');
      await loadEvents();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to approve event.');
    }
  };

  const handleDelete = async (id) => {
    setError('');
    setSuccess('');
    try {
      await eventsService.remove(id);
      setSuccess('Event deleted.');
      await loadEvents();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to delete event.');
    }
  };

  const openParticipantsModal = async (id) => {
    setError('');
    try {
      const detail = await eventsService.getOne(id);
      setParticipantsEvent(detail);
      setPartForm({ cohortId: '', sectionId: '', role: 'PARTICIPANT' });
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load participants.');
    }
  };

  const handleBulkAddParticipants = async (e) => {
    e.preventDefault();
    if (!participantsEvent) return;
    if (!partForm.cohortId && !partForm.sectionId) {
      setError('Select a batch or section to add participants.');
      return;
    }
    setSavingParts(true);
    setError('');
    try {
      const res = await eventsService.addParticipants(participantsEvent.id, partForm);
      setSuccess(`Added ${res?.added || 0} participant(s).`);
      const detail = await eventsService.getOne(participantsEvent.id);
      setParticipantsEvent(detail);
      await loadEvents();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to add participants.');
    } finally {
      setSavingParts(false);
    }
  };

  const handleRemoveParticipant = async (pid) => {
    if (!participantsEvent) return;
    try {
      await eventsService.removeParticipant(participantsEvent.id, pid);
      const detail = await eventsService.getOne(participantsEvent.id);
      setParticipantsEvent(detail);
      await loadEvents();
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to remove participant.');
    }
  };

  const filteredPartSections = partForm.cohortId
    ? sections.filter((s) => s.cohortId === partForm.cohortId)
    : sections;

  // Group events by month-year for Calendar view
  const calendarGroups = events.reduce((acc, ev) => {
    const dt = new Date(ev.startDate);
    const label = Number.isNaN(dt.getTime())
      ? 'Unscheduled'
      : dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
    if (!acc[label]) acc[label] = [];
    acc[label].push(ev);
    return acc;
  }, {});

  return (
    <div style={{ paddingBottom: '40px' }}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Events &amp; Extension Activities</h4>
          <p className="text-muted mb-0">
            Track seminars, workshops, FDPs, NSS/NCC camps, and student participation for NAAC/NIRF.
          </p>
        </div>
        <div className="d-flex gap-2">
          <div className="btn-group">
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'list' ? 'btn-dark' : 'btn-outline-secondary'}`}
              onClick={() => setViewMode('list')}
            >
              <i className="fa-solid fa-list me-1"></i> List
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'calendar' ? 'btn-dark' : 'btn-outline-secondary'}`}
              onClick={() => setViewMode('calendar')}
            >
              <i className="fa-solid fa-calendar-days me-1"></i> Calendar
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <i className="fa-solid fa-plus me-2"></i> New Event
          </button>
        </div>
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

      {summary && (
        <div className="row g-3 mb-4">
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Total Events</div>
              <div className="fs-3 fw-bold mt-1">{summary.totalEvents}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Approved</div>
              <div className="fs-3 fw-bold text-success mt-1">{summary.approvedEvents}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Extension / NSS / NCC</div>
              <div className="fs-3 fw-bold text-primary mt-1">{summary.extensionNssNccCount}</div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm p-3">
              <div className="small text-muted fw-semibold text-uppercase">Student Participants</div>
              <div className="fs-3 fw-bold text-info mt-1">{summary.totalStudents}</div>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="card border-0 shadow-sm p-3 mb-4">
        <div className="row g-2">
          <div className="col-md-3">
            <input
              type="text"
              className="form-control"
              placeholder="Search title, venue, speaker..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterType}
              onChange={(e) => { setFilterType(e.target.value); setPage(1); }}
            >
              <option value="">All Activity Types</option>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterDept}
              onChange={(e) => { setFilterDept(e.target.value); setPage(1); }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-3">
            <select
              className="form-select"
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}
            >
              <option value="">All Statuses</option>
              <option value="PLANNED">Planned</option>
              <option value="COMPLETED">Completed</option>
              <option value="APPROVED">Approved</option>
            </select>
          </div>
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Event</th>
                  <th>Type</th>
                  <th>Dates &amp; Venue</th>
                  <th>Participation</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={6} rows={5} />
                ) : events.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      No events found.
                    </td>
                  </tr>
                ) : (
                  events.map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <div className="fw-semibold">{ev.title}</div>
                        <div className="small text-muted">
                          {ev.department?.name || 'Institution-wide'} &bull; AY {ev.academicYear}
                          {ev.resourcePerson ? ` • ${ev.resourcePerson}` : ''}
                        </div>
                      </td>
                      <td>
                        <span className="badge bg-info-subtle text-info">{ev.type.replace(/_/g, ' ')}</span>
                      </td>
                      <td className="small">
                        <div className="fw-semibold">
                          {formatDate(ev.startDate)}{ev.endDate ? ` – ${formatDate(ev.endDate)}` : ''}
                        </div>
                        <div className="text-muted">{ev.venue || '—'}</div>
                      </td>
                      <td className="small">
                        <div>Students: <strong>{ev.studentCount}</strong></div>
                        <div className="text-muted">Staff: {ev.staffCount} &bull; Ext: {ev.externalCount}</div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            ev.status === 'APPROVED'
                              ? 'bg-success-subtle text-success'
                              : ev.status === 'COMPLETED'
                              ? 'bg-primary-subtle text-primary'
                              : 'bg-warning-subtle text-warning'
                          }`}
                        >
                          {ev.status}
                        </span>
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => openParticipantsModal(ev.id)}
                          >
                            Participants ({ev.participantCount ?? 0})
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => openEditModal(ev)}
                          >
                            Edit
                          </button>
                          {ev.status !== 'APPROVED' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() => handleApprove(ev.id)}
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleDelete(ev.id)}
                          >
                            <i className="fa-solid fa-trash"></i>
                          </button>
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
              itemName="events"
            />
          </div>
        </div>
      ) : (
        <div className="row g-3">
          {Object.keys(calendarGroups).length === 0 ? (
            <div className="col-12">
              <div className="card border-0 shadow-sm p-4 text-center text-muted">No events to display.</div>
            </div>
          ) : (
            Object.entries(calendarGroups).map(([monthLabel, monthEvents]) => (
              <div key={monthLabel} className="col-md-6">
                <div className="card border-0 shadow-sm p-3 h-100">
                  <h6 className="fw-bold text-primary mb-3">{monthLabel}</h6>
                  <div className="d-flex flex-column gap-2">
                    {monthEvents.map((ev) => (
                      <div key={ev.id} className="border rounded p-2 d-flex justify-content-between align-items-center">
                        <div>
                          <div className="fw-semibold">{ev.title}</div>
                          <div className="small text-muted">
                            {formatDate(ev.startDate)} &bull; {ev.type.replace(/_/g, ' ')} &bull; {ev.venue || 'Campus'}
                          </div>
                        </div>
                        <span className="badge bg-light text-dark">{ev.studentCount} students</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Event Create / Edit Modal */}
      {showEventModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <form className="modal-content" onSubmit={handleSaveEvent}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">{editingId ? 'Edit Event' : 'Create Event / Extension Activity'}</h5>
                <button type="button" className="btn-close" onClick={() => setShowEventModal(false)}></button>
              </div>
              <div className="modal-body">
                <div className="row g-3 mb-3">
                  <div className="col-md-8">
                    <label className="form-label fw-semibold">Title *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.title}
                      onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Type *</label>
                    <select
                      className="form-select"
                      value={form.type}
                      onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                    >
                      {EVENT_TYPES.map((t) => (
                        <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Start Date *</label>
                    <IndianDateInput
                      value={form.startDate}
                      onChange={(val) => setForm((p) => ({ ...p, startDate: val }))}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">End Date</label>
                    <IndianDateInput
                      value={form.endDate}
                      onChange={(val) => setForm((p) => ({ ...p, endDate: val }))}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Academic Year *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.academicYear}
                      onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Department</label>
                    <select
                      className="form-select"
                      value={form.departmentId}
                      onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                    >
                      <option value="">Institution-wide</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Venue</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.venue}
                      onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-semibold">Status</label>
                    <select
                      className="form-select"
                      value={form.status}
                      onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                    >
                      <option value="PLANNED">Planned</option>
                      <option value="COMPLETED">Completed</option>
                    </select>
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Resource Person / Speaker</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.resourcePerson}
                      onChange={(e) => setForm((p) => ({ ...p, resourcePerson: e.target.value }))}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-semibold">Collaborating Agency / Partner</label>
                    <input
                      type="text"
                      className="form-control"
                      value={form.collaborator}
                      onChange={(e) => setForm((p) => ({ ...p, collaborator: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="row g-3 mb-3">
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Student Count</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={form.studentCount}
                      onChange={(e) => setForm((p) => ({ ...p, studentCount: Number(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Staff Count</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={form.staffCount}
                      onChange={(e) => setForm((p) => ({ ...p, staffCount: Number(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">External Count</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={form.externalCount}
                      onChange={(e) => setForm((p) => ({ ...p, externalCount: Number(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Budget (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={form.budget}
                      onChange={(e) => setForm((p) => ({ ...p, budget: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label fw-semibold">Activity Report / Outcome</label>
                  <textarea
                    rows={3}
                    className="form-control"
                    value={form.reportText}
                    onChange={(e) => setForm((p) => ({ ...p, reportText: e.target.value }))}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setShowEventModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Participants Modal */}
      {participantsEvent && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-dialog modal-lg modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Participants — {participantsEvent.title}</h5>
                <button type="button" className="btn-close" onClick={() => setParticipantsEvent(null)}></button>
              </div>
              <div className="modal-body">
                <form onSubmit={handleBulkAddParticipants} className="border rounded p-3 bg-light mb-3">
                  <div className="fw-semibold mb-2">Bulk Add Students by Batch / Section</div>
                  <div className="row g-2 align-items-end">
                    <div className="col-md-4">
                      <label className="form-label small">Batch</label>
                      <select
                        className="form-select form-select-sm"
                        value={partForm.cohortId}
                        onChange={(e) => setPartForm((p) => ({ ...p, cohortId: e.target.value, sectionId: '' }))}
                      >
                        <option value="">Select Batch...</option>
                        {cohorts.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small">Section</label>
                      <select
                        className="form-select form-select-sm"
                        value={partForm.sectionId}
                        onChange={(e) => setPartForm((p) => ({ ...p, sectionId: e.target.value }))}
                      >
                        <option value="">All Sections</option>
                        {filteredPartSections.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small">Role</label>
                      <select
                        className="form-select form-select-sm"
                        value={partForm.role}
                        onChange={(e) => setPartForm((p) => ({ ...p, role: e.target.value }))}
                      >
                        {PARTICIPANT_ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-2">
                      <button type="submit" className="btn btn-primary btn-sm w-100" disabled={savingParts}>
                        {savingParts ? 'Adding...' : 'Add'}
                      </button>
                    </div>
                  </div>
                </form>

                <div className="table-responsive">
                  <table className="table table-sm align-middle">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>ID / Roll No</th>
                        <th>Role</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {(participantsEvent.participants || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center text-muted py-3">
                            No individual participants recorded yet.
                          </td>
                        </tr>
                      ) : (
                        participantsEvent.participants.map((p) => (
                          <tr key={p.id}>
                            <td className="fw-semibold">
                              {p.student
                                ? `${p.student.firstName} ${p.student.lastName || ''}`.trim()
                                : p.staff
                                ? `${p.staff.firstName} ${p.staff.lastName || ''}`.trim()
                                : 'Participant'}
                            </td>
                            <td className="small text-muted">
                              {p.student?.rollNumber || p.staff?.employeeCode || '—'}
                            </td>
                            <td>
                              <span className="badge bg-info-subtle text-info">{p.role}</span>
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => handleRemoveParticipant(p.id)}
                              >
                                <i className="fa-solid fa-xmark"></i>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-light" onClick={() => setParticipantsEvent(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrgEventsPage;
