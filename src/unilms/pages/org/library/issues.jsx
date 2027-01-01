import { notify } from '../../../utils/notify';
import { formatDate } from '../../../utils/date';
import { Link } from 'react-router-dom';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { TableSkeletonLoader, TablePagination, ListFilters, downloadTableExport, useConfirmDialog, IndianDateInput } from '../../../components';
import usePagedList from '../../../hooks/usePagedList';
import libraryService from '../../../services/library.service';

const OrgLibraryIssues = () => {
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(new Date().toLocaleTimeString());

  const {
    items: paginatedIssues,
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
    refresh: refreshIssues,
  } = usePagedList(
    (params) => libraryService.getIssues(params),
    {
      defaultPageSize: 10,
      defaultSortBy: 'issueDate',
      defaultSortOrder: 'desc',
    }
  );

  const statusFilter = filters.status || 'All';
  const loading = loadingLookups || listLoading;
  const issues = paginatedIssues;

  const [exporting, setExporting] = useState(false);
  const [exportWarning, setExportWarning] = useState('');

  const handleExport = async (format) => {
    try {
      setExporting(true);
      setExportWarning('');
      const res = await downloadTableExport('/library/issues/export', {
        format,
        search: search || undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
      }, `library-issues.${format === 'csv' ? 'csv' : 'xlsx'}`);
      if (res?.truncated) {
        setExportWarning(`Export capped at ${res.limit?.toLocaleString() || '50,000'} rows out of ${res.total?.toLocaleString() || 'all'}. Narrow filters to export fewer records.`);
      }
    } catch (err) {
      notify.error(err.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { confirmAction, promptDialog, ConfirmModal } = useConfirmDialog();

  const todayStr = new Date().toISOString().split('T')[0];
  const defaultDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [formData, setFormData] = useState({
    book_id: '',
    member_id: '',
    issue_date: todayStr,
    due_date: defaultDueDate,
    remarks: ''
  });

  const loadData = useCallback(async (isBackground = false) => {
    if (!isBackground) setLoadingLookups(true);
    else setIsSyncing(true);

    try {
      const [bookList, memberList] = await Promise.all([
        libraryService.getBooks(),
        libraryService.getMembers()
      ]);
      setBooks(Array.isArray(bookList) ? bookList : (bookList?.items || []));
      setMembers(Array.isArray(memberList) ? memberList : (memberList?.items || []));
      if (isBackground) await refreshIssues();
      setLastSyncTime(new Date().toLocaleTimeString());
    } catch (e) {
      console.warn('Failed to load library issues from PostgreSQL:', e);
    } finally {
      if (!isBackground) setLoadingLookups(false);
      else setIsSyncing(false);
    }
  }, [refreshIssues]);

  useEffect(() => {
    loadData();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        loadData(true);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [loadData]);

  const availableBooks = useMemo(() => {
    return books.filter(b => (b.availableCopies || 0) > 0);
  }, [books]);

  const handleOpenIssueModal = () => {
    setFormData({
      book_id: '',
      member_id: '',
      issue_date: todayStr,
      due_date: defaultDueDate,
      remarks: ''
    });
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.book_id || !formData.member_id) {
      notify('Please select both a book title and a library member.');
      return;
    }

    const member = members.find(m => m.id === formData.member_id);
    const studentId = member?.studentId || null;
    const staffId = member?.staffId || null;

    try {
      await libraryService.issueBook({
        bookId: formData.book_id,
        studentId,
        staffId,
        issueDate: formData.issue_date,
        dueDate: formData.due_date,
        remarks: formData.remarks || null
      });

      handleCloseModal();
      await loadData();
    } catch (err) {
      notify('Failed to issue book: ' + err.message);
    }
  };

  const handleMarkLost = async (issue) => {
    const borrower = issue.student
      ? `${issue.student.firstName} ${issue.student.lastName || ''}`.trim()
      : `${issue.staff?.firstName || ''} ${issue.staff?.lastName || ''}`.trim();
    const price = Number(issue.book?.price || 0);
    const input = await promptDialog({
      title: 'Mark Book as Lost',
      message: `Mark "${issue.book?.title || 'this book'}" as LOST for ${borrower}? Stock goes down by 1 and the charge below is added to the borrower's dues. Leave it blank to use the book price plus the processing fee from Library Settings.`,
      placeholder: price > 0 ? `Lost-book charge in ₹ (book price ₹${price.toLocaleString('en-IN')})` : 'Lost-book charge in ₹, e.g. 450',
      confirmText: 'Confirm Lost',
    });
    if (input === null || input === undefined || input === false) return;
    const raw = String(input).trim();
    let fineAmount;
    if (raw !== '') {
      fineAmount = Number(raw.replace(/[₹,\s]/g, ''));
      if (!Number.isFinite(fineAmount) || fineAmount < 0) {
        notify('Enter the lost-book charge as a number, e.g. 450.', 'error');
        return;
      }
    }
    try {
      await libraryService.markLost(issue.id, fineAmount);
      notify('Book marked as LOST and stock/dues updated.', 'success');
      await loadData();
    } catch (err) {
      notify(err?.response?.data?.message || err.message || 'Failed to mark book as lost.', 'error');
    }
  };

  const handleReturn = (issue) => {
    const isOverdue = new Date(issue.dueDate) < new Date() && issue.status !== 'RETURNED';

    confirmAction({
      title: 'Return Book Copy to Circulation',
      message: `Confirm return of "${issue.book?.title}" (Accession: ${issue.book?.accessionNo})?${isOverdue ? ' This book is overdue — any fine will be calculated using the college\'s library fine settings.' : ''}`,
      confirmText: 'Confirm Book Return',
      confirmVariant: isOverdue ? 'warning' : 'primary',
      onConfirm: async () => {
        try {
          const result = await libraryService.returnBook(issue.id);
          const charged = Number(result?.fineAmount || 0);
          if (charged > 0) {
            notify(`Book returned. Overdue fine applied: ₹${charged.toFixed(2)}.`, 'success');
          }
          await loadData();
        } catch (err) {
          notify('Failed to return book: ' + err.message);
        }
      }
    });
  };

  const handleRenew = (issue) => {
    confirmAction({
      title: 'Renew Book Loan',
      message: `Extend loan period for "${issue.book?.title}" by +14 days from current due date?`,
      confirmText: 'Renew for 14 Days',
      confirmVariant: 'primary',
      onConfirm: async () => {
        try {
          await libraryService.renewBook(issue.id, 14);
          await loadData();
        } catch (err) {
          notify('Failed to renew book: ' + err.message);
        }
      }
    });
  };

  return (
    <>
      <ConfirmModal />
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
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)'
              }}
            >
              <i className="fa-solid fa-hand-holding-hand"></i>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                  Issue and return
                </h2>
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: '700',
                    padding: '3px 8px',
                    borderRadius: '12px',
                    background: isSyncing ? 'rgba(99, 102, 241, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                    color: isSyncing ? '#6366F1' : '#10B981',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <i className={`fa-solid ${isSyncing ? 'fa-arrows-rotate fa-spin' : 'fa-circle-check'}`} style={{ fontSize: '12px' }}></i>
                  {isSyncing ? 'Syncing...' : 'Live Sync'}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Issue book loans to students &amp; faculty, assess overdue fines &amp; process returns &bull; Last Synced: {lastSyncTime}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link to="/unilms/org/library/books" className="btn btn-outline" style={{ textDecoration: 'none', padding: '10px 16px', borderRadius: '10px' }}>
              <i className="fa-solid fa-book me-1"></i> Catalog OPAC
            </Link>
            <button
              onClick={handleOpenIssueModal}
              className="btn btn-primary"
              style={{
                background: 'linear-gradient(135deg, #10B981, #059669)',
                color: '#fff',
                padding: '10px 18px',
                borderRadius: '10px',
                border: 'none',
                fontWeight: '700',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer'
              }}
            >
              <i className="fa-solid fa-plus"></i> Issue Book
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <ListFilters
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by book title, accession no, borrower name or roll number..."
          statusChips={[
            { value: 'All', label: 'All Loan Statuses', count: counts?.all },
            { value: 'ISSUED', label: 'Active Loans', count: counts?.ISSUED },
            { value: 'OVERDUE', label: 'Overdue Books', count: counts?.OVERDUE },
            { value: 'RETURNED', label: 'Returned History', count: counts?.RETURNED },
          ]}
          activeStatus={statusFilter}
          onStatusChange={(val) => setFilter('status', val === 'All' ? '' : val)}
          onReset={resetFilters}
          onExport={handleExport}
          exporting={exporting}
          exportWarning={exportWarning}
          isTruncated={isTruncated}
          total={totalItems}
        />

        {/* Circulation Table */}
        <div style={{ background: 'var(--c-surface)', borderRadius: '12px', border: '1px solid var(--c-border)', overflow: 'hidden' }}>
          <div className="table-responsive">
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: 'var(--c-surface-subtle)', borderBottom: '1px solid var(--c-border)' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)' }}>Accession &amp; Book Title</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)' }}>Borrower Member</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)' }}>Issue Date</th>
                  <th style={{ padding: '12px 16px', textAlign: 'left', fontWeight: '700', color: 'var(--c-text)' }}>Due Date</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '700', color: 'var(--c-text)' }}>Status</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '700', color: 'var(--c-text)' }}>Fine (₹)</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', fontWeight: '700', color: 'var(--c-text)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <TableSkeletonLoader columns={7} rows={pageSize || 8} />
                ) : paginatedIssues.length > 0 ? (
                  paginatedIssues.map((i) => {
                    const borrowerName = i.student ? `${i.student.firstName} ${i.student.lastName || ''}`.trim() : (i.staff ? `${i.staff.firstName} ${i.staff.lastName || ''}`.trim() : 'Borrower');
                    const rollOrCode = i.student?.rollNumber || i.staff?.employeeCode || '';
                    const isOverdue = i.status === 'OVERDUE' || (i.status === 'ISSUED' && new Date(i.dueDate) < new Date());

                    return (
                      <tr key={i.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ fontWeight: '700', color: 'var(--c-success-fg)', display: 'block' }}>{i.book?.accessionNo}</span>
                          <span style={{ fontWeight: '600', color: 'var(--c-text-strong)' }}>{i.book?.title}</span>
                          {i.book?.rackNo && <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>{i.book.rackNo}</div>}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ fontWeight: '700', color: 'var(--c-text)' }}>{borrowerName}</div>
                          <span style={{
                            fontSize: '12px',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: i.student ? '#EFF6FF' : '#F5F3FF',
                            color: i.student ? '#2563EB' : '#7C3AED',
                            fontWeight: '600'
                          }}>
                            {rollOrCode} ({i.student ? 'Student' : 'Faculty'})
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', color: 'var(--c-text-muted)' }}>
                          {i.issueDate ? formatDate(i.issueDate) : 'N/A'}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ color: isOverdue ? '#DC2626' : '#334155', fontWeight: isOverdue ? '800' : '600' }}>
                            {i.dueDate ? formatDate(i.dueDate) : 'N/A'}
                          </span>
                          {isOverdue && <div style={{ fontSize: '12px', color: 'var(--c-danger-fg)', fontWeight: '700' }}>Past Due Date</div>}
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                          <span style={{
                            fontSize: '12px',
                            fontWeight: '700',
                            padding: '4px 8px',
                            borderRadius: '12px',
                            background: i.status === 'RETURNED' ? '#DCFCE7' : i.status === 'LOST' ? '#FEE2E2' : (isOverdue ? '#FEE2E2' : '#FEF3C7'),
                            color: i.status === 'RETURNED' ? '#16A34A' : i.status === 'LOST' ? '#991B1B' : (isOverdue ? '#DC2626' : '#D97706')
                          }}>
                            {i.status}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'center', fontWeight: '700', color: Number(i.fineAmount) > 0 ? '#DC2626' : '#64748B' }}>
                          {Number(i.fineAmount) > 0 ? `₹${i.fineAmount}` : '₹0'}
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                          {i.status !== 'RETURNED' && i.status !== 'LOST' ? (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                              <button
                                onClick={() => handleReturn(i)}
                                className="btn btn-outline"
                                style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '12px', background: 'var(--c-success-bg)', borderColor: '#BBF7D0', color: 'var(--c-success-fg)', fontWeight: '700' }}
                                title="Return Book"
                              >
                                <i className="fa-solid fa-arrow-down-left-and-arrow-up-right-to-center me-1"></i> Return
                              </button>
                              <button
                                onClick={() => handleRenew(i)}
                                className="btn btn-outline"
                                style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '12px', color: '#2563EB', borderColor: '#BFDBFE' }}
                                title="Renew for 14 Days"
                              >
                                <i className="fa-solid fa-rotate"></i>
                              </button>
                              <button
                                onClick={() => handleMarkLost(i)}
                                className="btn btn-outline"
                                style={{ padding: '5px 10px', borderRadius: '8px', fontSize: '12px', background: 'var(--c-danger-bg)', borderColor: '#FECACA', color: 'var(--c-danger-fg)', fontWeight: '700' }}
                                title="Mark Book as Lost"
                              >
                                Lost
                              </button>
                            </div>
                          ) : i.status === 'LOST' ? (
                            <span style={{ fontSize: '12px', color: 'var(--c-danger-fg)', fontWeight: '700' }}>Marked Lost</span>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>Returned on {formatDate(i.returnDate)}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '36px', color: 'var(--c-text-muted)' }}>
                      No circulation records found. Click 'Issue Book' to register a loan.
                    </td>
                  </tr>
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
            itemName="circulation records"
          />
        </div>

        {/* Issue Book Modal */}
        {isModalOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
            <div style={{ background: 'var(--c-surface)', borderRadius: '14px', padding: '18px', maxWidth: '480px', width: '100%', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>Circulation: Issue Book Loan</h3>
                <button onClick={handleCloseModal} style={{ background: 'transparent', border: 'none', fontSize: '18px', cursor: 'pointer' }}>&times;</button>
              </div>

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>Select Available Book *</label>
                  <select
                    required
                    value={formData.book_id}
                    onChange={(e) => setFormData({ ...formData, book_id: e.target.value })}
                    className="form-select"
                  >
                    <option value="">-- Choose Book from OPAC --</option>
                    {availableBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        [{b.accessionNo}] {b.title} ({b.availableCopies} avail)
                      </option>
                    ))}
                  </select>
                  {availableBooks.length === 0 && (
                    <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', marginTop: '4px' }}>
                      No books with available copies found. Add books in the OPAC Catalog first.
                    </div>
                  )}
                </div>

                <div style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>Borrower Member Card *</label>
                  <select
                    required
                    value={formData.member_id}
                    onChange={(e) => setFormData({ ...formData, member_id: e.target.value })}
                    className="form-select"
                  >
                    <option value="">-- Choose Member Card --</option>
                    {members.map((m) => {
                      const name = m.student ? `${m.student.firstName} ${m.student.lastName || ''}`.trim() : (m.staff ? `${m.staff.firstName} ${m.staff.lastName || ''}`.trim() : 'Cardholder');
                      const rollOrCode = m.student?.rollNumber || m.staff?.employeeCode || '';
                      return (
                        <option key={m.id} value={m.id}>
                          {m.cardNo} — {name} ({rollOrCode})
                        </option>
                      );
                    })}
                  </select>
                  {members.length === 0 && (
                    <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)', marginTop: '4px' }}>
                      No library member cards found. Register a member in Library Members first.
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>Issue Date</label>
                    <IndianDateInput
                      value={formData.issue_date}
                      onChange={(val) => setFormData({ ...formData, issue_date: val })}
                      className="form-control"
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>Due Date (+14 days)</label>
                    <IndianDateInput
                      value={formData.due_date}
                      onChange={(val) => setFormData({ ...formData, due_date: val })}
                      className="form-control"
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>Circulation Remarks</label>
                  <input
                    type="text"
                    placeholder="e.g. Semester project reference"
                    value={formData.remarks}
                    onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                    className="form-control"
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button type="button" onClick={handleCloseModal} className="btn btn-outline" style={{ padding: '8px 16px', borderRadius: '8px' }}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" style={{ background: '#10B981', color: '#fff', padding: '8px 18px', borderRadius: '8px', border: 'none', fontWeight: '700' }}>
                    Confirm &amp; Issue Book
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgLibraryIssues;
