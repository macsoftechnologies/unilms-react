import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination, useConfirmDialog, IndianDateInput } from '../../../components';
import placementsService from '../../../services/placements.service';
import studentsService from '../../../services/students.service';
import { formatDate } from '../../../utils/date';

// Offers follow the drive pipeline: a candidate moved to "Selected" on a drive is issued an offer here.
// Off-campus offers can be recorded separately. An offer is never created as "Accepted": the student
// accepts it from their portal, or the TPO records the student's reply.

const STATUS_STYLE = {
  'Offer issued': { bg: '#FEF3C7', fg: '#B45309' },
  Accepted: { bg: '#D1FAE5', fg: '#047857' },
  Declined: { bg: '#FEE2E2', fg: '#B91C1C' },
};

const emptyForm = {
  mode: 'campus',
  applicationId: '',
  studentId: '',
  companyId: '',
  jobRole: '',
  ctc: '',
  offerDate: new Date().toISOString().slice(0, 10),
  offerLetterRef: '',
};

const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

const OrgPlacementsOffers = () => {
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [offers, setOffers] = useState([]);
  const [selectedApps, setSelectedApps] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const showToast = (msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [dbOffers, dbApps, dbComps, dbStudents] = await Promise.all([
        placementsService.getOffers(),
        placementsService.getApplications(),
        placementsService.getCompanies(),
        studentsService.lookupStudents({ limit: 100 }).catch(() => []),
      ]);
      const offerList = Array.isArray(dbOffers) ? dbOffers : [];
      setOffers(
        offerList.map((o) => ({
          id: o.id,
          application_id: o.applicationId || null,
          is_campus: Boolean(o.applicationId),
          student_name: `${o.student?.firstName || ''} ${o.student?.lastName || ''}`.trim(),
          roll_number: o.student?.rollNumber || '',
          company_name: o.company?.name || '',
          job_role: o.jobRole || '',
          ctc_lpa: Number(o.ctc) || 0,
          offer_date: o.offerDate ? String(o.offerDate).slice(0, 10) : '',
          status: o.status,
          department: o.department || o.student?.program?.name || '',
          offer_letter_ref: o.offerLetterRef || '',
        })),
      );
      const apps = Array.isArray(dbApps) ? dbApps : [];
      setSelectedApps(
        apps
          .filter((a) => a.status === 'Selected')
          .map((a) => ({
            id: a.id,
            label: `${a.student?.rollNumber || ''} · ${`${a.student?.firstName || ''} ${a.student?.lastName || ''}`.trim()} — ${a.drive?.company?.name || ''} (${a.drive?.jobRole || ''})`,
            jobRole: a.drive?.jobRole || '',
            ctc: a.drive?.ctcNumeric !== undefined ? Number(a.drive.ctcNumeric) : '',
          })),
      );
      setCompanies((Array.isArray(dbComps) ? dbComps : []).map((c) => ({ id: c.id, name: c.name })));
      setStudents(
        (Array.isArray(dbStudents) ? dbStudents : []).map((s) => ({
          id: s.id,
          label: `${s.rollNumber || ''} · ${`${s.firstName || ''} ${s.lastName || ''}`.trim()}`,
        })),
      );
    } catch (e) {
      showToast(errMsg(e, 'Could not load offers.'), 'err');
      setOffers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const departments = useMemo(
    () => Array.from(new Set(offers.map((o) => o.department).filter(Boolean))).sort(),
    [offers],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return offers.filter((o) => {
      const matchQ =
        !q ||
        o.student_name.toLowerCase().includes(q) ||
        o.roll_number.toLowerCase().includes(q) ||
        o.company_name.toLowerCase().includes(q) ||
        o.job_role.toLowerCase().includes(q);
      const matchS = statusFilter === 'All' || o.status === statusFilter;
      const matchD = departmentFilter === 'All' || o.department === departmentFilter;
      return matchQ && matchS && matchD;
    });
  }, [offers, searchQuery, statusFilter, departmentFilter]);

  const { currentPage, setCurrentPage, pageSize, setPageSize, paginatedItems, totalItems } = useTablePagination(filtered, 10);

  const accepted = offers.filter((o) => o.status === 'Accepted');
  const pending = offers.filter((o) => o.status === 'Offer issued');
  const highest = offers.reduce((m, o) => Math.max(m, o.ctc_lpa), 0);
  const avgAccepted = accepted.length ? accepted.reduce((s, o) => s + o.ctc_lpa, 0) / accepted.length : 0;

  const openIssue = () => {
    setEditingOffer(null);
    setFormError('');
    const first = selectedApps[0];
    setFormData({ ...emptyForm, applicationId: first?.id || '', jobRole: first?.jobRole || '', ctc: first?.ctc ?? '' });
    setIsModalOpen(true);
  };

  const openEdit = (o) => {
    setEditingOffer(o);
    setFormError('');
    setFormData({
      ...emptyForm,
      jobRole: o.job_role,
      ctc: o.ctc_lpa,
      offerDate: o.offer_date || emptyForm.offerDate,
      offerLetterRef: o.offer_letter_ref,
    });
    setIsModalOpen(true);
  };

  const onPickApplication = (id) => {
    const app = selectedApps.find((a) => a.id === id);
    setFormData((f) => ({ ...f, applicationId: id, jobRole: app?.jobRole || '', ctc: app?.ctc ?? '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    const ctc = Number(formData.ctc);
    if (!formData.ctc || !Number.isFinite(ctc) || ctc <= 0) {
      setFormError('Enter the CTC in lakhs per annum (LPA).');
      return;
    }
    setSaving(true);
    try {
      if (editingOffer) {
        await placementsService.updateOffer(editingOffer.id, {
          jobRole: formData.jobRole,
          ctc,
          offerDate: formData.offerDate,
          offerLetterRef: formData.offerLetterRef,
        });
        showToast('Offer details updated.');
      } else if (formData.mode === 'campus') {
        if (!formData.applicationId) {
          setFormError('Choose a selected candidate.');
          setSaving(false);
          return;
        }
        await placementsService.createOffer({
          applicationId: formData.applicationId,
          jobRole: formData.jobRole,
          ctc,
          offerDate: formData.offerDate,
          offerLetterRef: formData.offerLetterRef,
        });
        showToast('Offer issued. The student has been notified to accept or decline.');
      } else {
        if (!formData.studentId || !formData.companyId || !formData.jobRole.trim()) {
          setFormError('Student, recruiter and job role are required.');
          setSaving(false);
          return;
        }
        await placementsService.createOffer({
          offCampus: true,
          studentId: formData.studentId,
          companyId: formData.companyId,
          jobRole: formData.jobRole.trim(),
          ctc,
          offerDate: formData.offerDate,
          offerLetterRef: formData.offerLetterRef,
        });
        showToast('Off-campus offer recorded.');
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(errMsg(err, 'Could not save the offer.'));
    } finally {
      setSaving(false);
    }
  };

  const recordReply = async (o, status) => {
    const ok = await confirm({
      title: `Record "${status}"?`,
      message: `Record that ${o.student_name} has ${status.toLowerCase()} the ${o.company_name} offer? This cannot be changed afterwards.`,
      confirmText: `Yes, ${status}`,
      variant: status === 'Accepted' ? 'success' : 'danger',
    });
    if (!ok) return;
    try {
      await placementsService.updateOffer(o.id, { status });
      showToast(`Offer marked ${status}.`);
      await loadData();
    } catch (err) {
      showToast(errMsg(err, 'Could not update the offer.'), 'err');
    }
  };

  const withdraw = async (o) => {
    const ok = await confirm({
      title: 'Withdraw offer?',
      message: o.is_campus
        ? `Withdraw the ${o.company_name} offer for ${o.student_name}? The application goes back to "Selected" so a corrected offer can be issued.`
        : `Withdraw the off-campus ${o.company_name} offer for ${o.student_name}?`,
      confirmText: 'Withdraw',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await placementsService.deleteOffer(o.id);
      showToast('Offer withdrawn.');
      await loadData();
    } catch (err) {
      showToast(errMsg(err, 'Could not withdraw the offer.'), 'err');
    }
  };

  const card = { padding: '18px 20px', borderRadius: '12px', border: '1px solid var(--c-border)', background: 'var(--c-surface)' };
  const label = { display: 'block', fontSize: '12.5px', fontWeight: 700, color: 'var(--c-text)', marginBottom: '6px' };
  const input = { width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--c-border)', padding: '0 10px', fontSize: '13px' };

  return (
    <div className="placements-offers">
      <ConfirmDialog />

      {toast && (
        <div
          style={{
            background: toast.kind === 'err' ? '#FEF2F2' : '#ECFDF5',
            color: toast.kind === 'err' ? '#B91C1C' : '#047857',
            border: `1px solid ${toast.kind === 'err' ? '#FECACA' : '#A7F3D0'}`,
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '16px',
            fontWeight: 600,
            fontSize: '13px',
          }}
        >
          {toast.msg}
        </div>
      )}

      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: 'clamp(16px, 3vw, 22px) clamp(18px, 3vw, 26px)',
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #059669, #0D9488)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
            }}
          >
            <i className="fa-solid fa-file-signature"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Job Offers</h2>
            <p style={{ margin: '4px 0 0', color: 'var(--c-text-muted)', fontSize: '13px' }}>
              Issue offers to selected candidates, track replies and record off-campus offers
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openIssue}
            style={{ background: '#059669', color: '#fff', fontWeight: 700, border: 'none', padding: '10px 18px', borderRadius: '10px' }}
          >
            <i className="fa-solid fa-plus me-1"></i> Issue / Record Offer
          </button>
          <Link
            to="/unilms/org/placements/drives"
            className="btn btn-outline"
            style={{ fontWeight: 700, border: '1px solid var(--border-color)', padding: '10px 18px', borderRadius: '10px', textDecoration: 'none' }}
          >
            <i className="fa-solid fa-diagram-project me-1"></i> Drive pipeline
          </Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={card}>
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Offers issued</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{offers.length}</div>
          <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', fontWeight: 600 }}>{pending.length} awaiting student reply</div>
        </div>
        <div style={card}>
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Accepted</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{accepted.length}</div>
          <div style={{ fontSize: '12px', color: 'var(--c-success-fg)', fontWeight: 600 }}>
            {new Set(accepted.map((o) => o.roll_number)).size} students placed
          </div>
        </div>
        <div style={card}>
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Highest CTC</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{highest ? `${highest.toFixed(2)} LPA` : '—'}</div>
        </div>
        <div style={card}>
          <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Average accepted CTC</div>
          <div style={{ fontSize: '20px', fontWeight: 700 }}>{avgAccepted ? `${avgAccepted.toFixed(2)} LPA` : '—'}</div>
        </div>
      </div>

      <div className="card" style={{ borderRadius: '14px', border: '1px solid var(--c-border)', background: 'var(--c-surface)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', padding: '14px 18px', borderBottom: '1px solid #f1f5f9' }}>
          <input
            type="text"
            placeholder="Search student, roll no, company or role…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ ...input, width: '300px', maxWidth: '100%' }}
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ ...input, width: '180px' }}>
            <option value="All">All statuses</option>
            <option value="Offer issued">Offer issued</option>
            <option value="Accepted">Accepted</option>
            <option value="Declined">Declined</option>
          </select>
          <select value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} style={{ ...input, width: '220px' }}>
            <option value="All">All programs</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="table-responsive" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '900px', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'var(--c-surface-subtle)', color: 'var(--c-text-muted)', textAlign: 'left' }}>
                <th style={{ padding: '10px 14px' }}>Student</th>
                <th style={{ padding: '10px 14px' }}>Company &amp; role</th>
                <th style={{ padding: '10px 14px' }}>CTC</th>
                <th style={{ padding: '10px 14px' }}>Offer date / ref</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={6} rows={5} />
              ) : paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: 'var(--c-text-muted)' }}>
                    No offers yet. Move a candidate to "Selected" on a drive, then issue the offer here.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((o) => {
                  const st = STATUS_STYLE[o.status] || { bg: '#F1F5F9', fg: '#475569' };
                  return (
                    <tr key={o.id} style={{ borderTop: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 700 }}>{o.student_name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                          {o.roll_number}
                          {o.department ? ` · ${o.department}` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 600 }}>{o.company_name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                          {o.job_role} · {o.is_campus ? 'Campus drive' : 'Off-campus'}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700 }}>{o.ctc_lpa.toFixed(2)} LPA</td>
                      <td style={{ padding: '12px 14px' }}>
                        <div>{o.offer_date ? formatDate(o.offer_date) : '—'}</div>
                        <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{o.offer_letter_ref || 'No reference'}</div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ background: st.bg, color: st.fg, padding: '3px 9px', borderRadius: '6px', fontWeight: 700, fontSize: '12px' }}>
                          {o.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {o.status === 'Offer issued' ? (
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button type="button" className="btn btn-outline" onClick={() => recordReply(o, 'Accepted')} title="Record student's acceptance" style={{ padding: '5px 9px', fontSize: '12px', color: 'var(--c-success-fg)' }}>
                              Accepted
                            </button>
                            <button type="button" className="btn btn-outline" onClick={() => recordReply(o, 'Declined')} title="Record student's decline" style={{ padding: '5px 9px', fontSize: '12px', color: 'var(--c-danger-fg)' }}>
                              Declined
                            </button>
                            <button type="button" className="btn btn-outline" onClick={() => openEdit(o)} title="Edit offer details" style={{ padding: '5px 9px', fontSize: '12px' }}>
                              <i className="fa-solid fa-pen"></i>
                            </button>
                            <button type="button" className="btn btn-outline" onClick={() => withdraw(o)} title="Withdraw offer" style={{ padding: '5px 9px', fontSize: '12px', color: 'var(--c-danger-fg)' }}>
                              <i className="fa-solid fa-ban"></i>
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Final</span>
                        )}
                      </td>
                    </tr>
                  );
                })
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
          itemName="offers"
        />
      </div>

      {isModalOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}
          onClick={() => !saving && setIsModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmit}
            style={{ background: 'var(--c-surface)', borderRadius: '14px', width: '560px', maxWidth: '100%', padding: '22px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: 700 }}>
              {editingOffer ? `Edit offer — ${editingOffer.student_name}` : 'Issue or record an offer'}
            </h3>

            {!editingOffer && (
              <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                {[
                  ['campus', 'Campus drive offer'],
                  ['off', 'Off-campus offer'],
                ].map(([v, t]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setFormData((f) => ({ ...f, mode: v }))}
                    style={{
                      flex: 1,
                      padding: '8px',
                      borderRadius: '8px',
                      border: '1px solid var(--c-border)',
                      fontWeight: 700,
                      fontSize: '12.5px',
                      background: formData.mode === v ? '#059669' : '#fff',
                      color: formData.mode === v ? '#fff' : '#334155',
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            {!editingOffer && formData.mode === 'campus' && (
              <div style={{ marginBottom: '14px' }}>
                <label style={label}>Selected candidate *</label>
                <select value={formData.applicationId} onChange={(e) => onPickApplication(e.target.value)} style={input}>
                  <option value="">{selectedApps.length ? '-- Choose --' : 'No candidates in "Selected" yet'}</option>
                  {selectedApps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: '12px', color: 'var(--c-text-muted)', marginTop: '6px' }}>
                  Candidates appear here after they clear the final round and are moved to "Selected" on the drive.
                </div>
              </div>
            )}

            {!editingOffer && formData.mode === 'off' && (
              <>
                <div style={{ marginBottom: '14px' }}>
                  <label style={label}>Student *</label>
                  <select value={formData.studentId} onChange={(e) => setFormData({ ...formData, studentId: e.target.value })} style={input}>
                    <option value="">-- Choose --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: '14px' }}>
                  <label style={label}>Recruiter *</label>
                  <select value={formData.companyId} onChange={(e) => setFormData({ ...formData, companyId: e.target.value })} style={input}>
                    <option value="">{companies.length ? '-- Choose --' : 'Add the recruiter under Companies first'}</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
              <div>
                <label style={label}>Job role *</label>
                <input type="text" value={formData.jobRole} onChange={(e) => setFormData({ ...formData, jobRole: e.target.value })} style={input} />
              </div>
              <div>
                <label style={label}>CTC (LPA) *</label>
                <input type="number" min="0" step="0.01" value={formData.ctc} onChange={(e) => setFormData({ ...formData, ctc: e.target.value })} style={input} />
              </div>
              <div>
                <label style={label}>Offer date</label>
                <IndianDateInput value={formData.offerDate} onChange={(val) => setFormData({ ...formData, offerDate: val })} style={input} />
              </div>
              <div>
                <label style={label}>Offer letter reference</label>
                <input type="text" value={formData.offerLetterRef} onChange={(e) => setFormData({ ...formData, offerLetterRef: e.target.value })} style={input} />
              </div>
            </div>

            {formError && (
              <div style={{ background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', padding: '10px 12px', borderRadius: '8px', fontSize: '12.5px', fontWeight: 600, marginBottom: '12px' }}>
                {formError}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-outline" onClick={() => setIsModalOpen(false)} disabled={saving} style={{ padding: '8px 16px', borderRadius: '8px' }}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn btn-primary" style={{ padding: '8px 18px', borderRadius: '8px', background: '#059669', color: '#fff', border: 'none', fontWeight: 700 }}>
                {saving ? 'Saving…' : editingOffer ? 'Save changes' : formData.mode === 'campus' ? 'Issue offer' : 'Record offer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default OrgPlacementsOffers;
