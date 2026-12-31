import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import CampusSetupGuide from '../../../components/CampusSetupGuide';
import admissionsService from '../../../services/admissions.service';

const OrgAdmissionsDashboard = () => {
  const [selectedCohortId, setSelectedCohortId] = useState('');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalLeads: 0,
    totalApplications: 0,
    totalEnrolled: 0,
    offersIssued: 0,
    verifiedCount: 0,
    tuitionRealized: 0,
    seatOccupancy: 0,
    activeCohortsCount: 0,
    cohorts: [],
    programIntake: []
  });

  const loadStats = async () => {
    const storedUser = (() => {
      try {
        return JSON.parse(localStorage.getItem('unilms_user') || 'null');
      } catch {
        return null;
      }
    })();
    const roleLower = String(storedUser?.baseRole || storedUser?.role || localStorage.getItem('org_user_role') || '').toLowerCase();
    const perms = Array.isArray(storedUser?.permissions) ? storedUser.permissions : [];
    const canReadAdmissions = roleLower === 'super_admin' || Boolean(storedUser?.is_org_admin) || perms.some((p) => String(p).startsWith('adm_'));
    if (!canReadAdmissions) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await admissionsService.getDashboardStats(selectedCohortId);
      if (data) {
        setStats(data);
      }
    } catch (e) {
      console.warn('Failed to load admissions dashboard stats:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, [selectedCohortId]);

  const {
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    paginatedItems: paginatedPrograms,
    totalItems
  } = useTablePagination(stats.programIntake || [], 10);

  return (
    <section className="view-section active">
      {/* Sleek High-Density Header Toolbar */}
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          padding: '8px 14px',
          marginBottom: '8px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              minWidth: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #059669, #0D9488)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
              boxShadow: '0 2px 6px rgba(5, 150, 105, 0.25)'
            }}
          >
            <i className="fa-solid fa-graduation-cap"></i>
          </div>
          <div>
            <h2 style={{ fontSize: '13.5px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.2px' }}>
              Admissions
            </h2>
            <p style={{ margin: '2px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '12px' }}>
              Enquiries, applications and admissions at a glance.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            to="/unilms/org/admissions/joining_analytics"
            className="btn btn-primary"
            style={{
              background: '#0D9488',
              color: '#fff',
              border: 'none',
              padding: '4px 12px',
              borderRadius: '6px',
              fontWeight: '600',
              fontSize: '12px',
              height: '30px',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(13, 148, 136, 0.2)',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-filter-circle-dollar"></i>
            <span>Joining Funnel Analytics</span>
          </Link>
          <Link
            to="/unilms/org/admissions/applications"
            className="btn btn-outline"
            style={{
              background: 'var(--c-surface)',
              padding: '4px 12px',
              borderRadius: '6px',
              fontWeight: '600',
              fontSize: '12px',
              height: '30px',
              textDecoration: 'none',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap'
            }}
          >
            <i className="fa-solid fa-file-circle-plus text-primary"></i>
            <span>New Applications</span>
          </Link>
        </div>
      </div>

      {/* First-Time Campus Setup Guide (visible until core setup is complete) */}
      <CampusSetupGuide />

      {/* Sleek High-Density Executive Yield Intelligence Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(13, 148, 136, 0.07) 0%, rgba(79, 70, 229, 0.04) 100%)',
          border: '1px solid rgba(13, 148, 136, 0.2)',
          borderRadius: '8px',
          padding: '6px 14px',
          marginBottom: '8px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'linear-gradient(135deg, #0D9488 0%, #059669 100%)', color: '#fff', padding: '2px 7px', borderRadius: '4px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase' }}>
            <i className="fa-solid fa-sparkles"></i> Executive Yield
          </span>
          <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-primary)' }}>
            Admission ➔ Joining Analytics &amp; Conversion Velocity
          </span>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            • Candidate drop-offs, lead source ROI &amp; automated seat projections
          </span>
        </div>

        <Link
          to="/unilms/org/admissions/joining_analytics"
          className="btn btn-outline"
          style={{
            background: 'var(--c-surface)',
            color: '#0D9488',
            borderColor: '#0D9488',
            fontWeight: '600',
            fontSize: '12px',
            padding: '3px 10px',
            height: '26px',
            borderRadius: '6px',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            whiteSpace: 'nowrap'
          }}
        >
          <span>Open Joining Analytics</span>
          <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }}></i>
        </Link>
      </div>

      {/* Primary KPI Cards matching Image 1 Reference */}
      <div className="faculty-kpi-grid">
        {/* Card 1: Total Leads (CRM) */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
            <i className="fa-solid fa-users"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Total Leads (CRM)</div>
            <div className="faculty-metric-value">{stats.totalLeads} Leads</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-arrow-trend-up"></i>
              <span>Active Prospects</span>
            </div>
          </div>
        </div>

        {/* Card 2: Enrolled & Joined */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
            <i className="fa-solid fa-user-check"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Enrolled &amp; Joined</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>{stats.totalEnrolled} Students</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-circle-check"></i>
              <span>Yield: {stats.totalApplications > 0 ? Math.round((stats.totalEnrolled / stats.totalApplications) * 100) : 0}%</span>
            </div>
          </div>
        </div>

        {/* Card 3: Active Applications */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(6, 182, 212, 0.1)', color: '#0891B2' }}>
            <i className="fa-solid fa-file-lines"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Active Applications</div>
            <div className="faculty-metric-value" style={{ color: '#0891B2' }}>{stats.totalApplications} Forms</div>
            <div className="faculty-metric-sub" style={{ color: '#0891B2' }}>
              <i className="fa-solid fa-chart-line"></i>
              <span>Conversion: {stats.totalLeads > 0 ? Math.round((stats.totalApplications / stats.totalLeads) * 100) : 0}%</span>
            </div>
          </div>
        </div>

        {/* Card 4: Offer Letters Sent */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
            <i className="fa-solid fa-envelope-open-text"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Offer Letters Sent</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>{stats.offersIssued} Sent</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-warning-fg)' }}>
              <i className="fa-solid fa-paper-plane"></i>
              <span>Offer Rate: {stats.totalApplications > 0 ? Math.round((stats.offersIssued / stats.totalApplications) * 100) : 0}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Admissions Cycle Row */}
      <div className="faculty-kpi-grid" style={{ marginBottom: '10px' }}>
        {/* Card 5: Document Verification */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(13, 148, 136, 0.1)', color: '#0D9488' }}>
            <i className="fa-solid fa-shield-halved"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Document Verification</div>
            <div className="faculty-metric-value" style={{ color: '#0D9488' }}>{stats.verifiedCount} Verified</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-circle-check"></i>
              <span>Active Intake Progress</span>
            </div>
          </div>
        </div>

        {/* Card 6: Fee Collections */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
            <i className="fa-solid fa-indian-rupee-sign"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Tuition Fee Realized</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>₹{(stats.tuitionRealized / 100000).toFixed(1)} L</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-check-double"></i>
              <span>Realized Tuition</span>
            </div>
          </div>
        </div>

        {/* Card 7: Campus Capacity */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--c-brand)' }}>
            <i className="fa-solid fa-building-columns"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Campus Seat Occupancy</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-brand)' }}>{stats.seatOccupancy}% Filled</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary)' }}>
              <span>Live Campus Ratio</span>
            </div>
          </div>
        </div>

        {/* Card 8: Merit Scholarships */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(225, 29, 72, 0.1)', color: '#E11D48' }}>
            <i className="fa-solid fa-award"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Active Degree Cohorts</div>
            <div className="faculty-metric-value" style={{ color: '#E11D48' }}>{stats.activeCohortsCount ?? stats.programIntake?.length ?? 0} Batches</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-check"></i>
              <span>Accredited Streams</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sleek Admissions Modules Quick Launch Toolbar */}
      <div style={{ marginBottom: '10px', background: 'var(--card-bg, #fff)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '8px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <i className="fa-solid fa-compass" style={{ color: '#0D9488' }}></i>
            <span>Admissions Modules &amp; Direct Workflow Engines</span>
          </div>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>10 Direct Shortcuts</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <Link to="/unilms/org/admissions/joining_analytics" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-filter-circle-dollar" style={{ color: '#0D9488' }}></i>
            <span>Joining Analytics</span>
          </Link>
          <Link to="/unilms/org/admissions/leads" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-users" style={{ color: 'var(--c-brand)' }}></i>
            <span>Leads (CRM)</span>
          </Link>
          <Link to="/unilms/org/admissions/applications" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-file-lines" style={{ color: '#0284C7' }}></i>
            <span>Applications</span>
          </Link>
          <Link to="/unilms/org/admissions/documents" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-shield-halved" style={{ color: 'var(--c-success-fg)' }}></i>
            <span>Verification</span>
          </Link>
          <Link to="/unilms/org/admissions/offers" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-envelope-open-text" style={{ color: 'var(--c-warning-fg)' }}></i>
            <span>Offers</span>
          </Link>
          <Link to="/unilms/org/admissions/payments" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-indian-rupee-sign" style={{ color: 'var(--c-success-fg)' }}></i>
            <span>Payments</span>
          </Link>
          <Link to="/unilms/org/admissions/enrollment" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-user-plus" style={{ color: 'var(--c-brand)' }}></i>
            <span>Enrollment</span>
          </Link>
          <Link to="/unilms/org/admissions/college_strength" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-chart-column" style={{ color: 'var(--c-warning-fg)' }}></i>
            <span>College Strength</span>
          </Link>
          <Link to="/unilms/org/admissions/scholarships" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-award" style={{ color: '#BE123C' }}></i>
            <span>Scholarships</span>
          </Link>
          <Link to="/unilms/org/admissions/categories" className="btn btn-outline" style={{ padding: '3px 8px', fontSize: '12px', borderRadius: '6px', textDecoration: 'none', color: 'var(--text-primary)', border: '1px solid var(--border-color)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <i className="fa-solid fa-tags" style={{ color: 'var(--c-text)' }}></i>
            <span>Categories</span>
          </Link>
        </div>
      </div>

      {/* Program-wise Intake Fulfillment Table Card */}
      <div
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          overflowX: 'auto', WebkitOverflowScrolling: 'touch',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
          marginBottom: '12px'
        }}
      >
        <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', background: 'var(--bg-main, #fafafa)' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <i className="fa-solid fa-chart-pie" style={{ color: '#0D9488' }}></i>
              <span>Batch / Cohort Intake &amp; Seat Fulfillment Status</span>
            </h3>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Per-batch intake capacity and live enrollment across cohorts
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={selectedCohortId}
              onChange={(e) => setSelectedCohortId(e.target.value)}
              className="form-control"
              style={{ width: 'auto', minWidth: '210px', height: '26px', padding: '2px 8px', fontSize: '12px', fontWeight: '600', borderRadius: '6px' }}
            >
              <option value="">All Batches / Cohorts</option>
              {(stats.cohorts || []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <Link
            to="/unilms/org/admissions/college_strength"
            className="btn btn-outline"
            style={{
              background: 'var(--c-surface)',
              fontSize: '12px',
              fontWeight: '600',
              padding: '3px 10px',
              height: '26px',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <span>Detailed Capacity View</span>
            <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '12px' }}></i>
          </Link>
          </div>
        </div>

        <div className="mobile-scroll-cue" style={{ margin: '8px 14px 4px' }}>
          <i className="fa-solid fa-arrows-left-right"></i>
          <span>Scroll table horizontally to view program metrics and conversion rates</span>
        </div>
        <div className="table-responsive" style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'auto', WebkitOverflowScrolling: 'touch', display: 'block', boxSizing: 'border-box' }}>
          <table className="data-table" style={{ width: '100%', minWidth: '680px', margin: 0 }}>
            <thead>
              <tr style={{ background: 'var(--bg-main, #f8fafc)', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '14px 18px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Batch / Program</th>
                <th style={{ textAlign: 'center', padding: '14px 14px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Intake Cap</th>
                <th style={{ textAlign: 'center', padding: '14px 14px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Total Applied</th>
                <th style={{ textAlign: 'center', padding: '14px 14px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Offered</th>
                <th style={{ textAlign: 'center', padding: '14px 14px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Enrolled &amp; Paid</th>
                <th style={{ textAlign: 'center', padding: '14px 14px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Fulfillment %</th>
                <th style={{ textAlign: 'center', padding: '14px 14px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>Admission Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <TableSkeletonLoader columns={7} rows={pageSize || 6} />
              ) : paginatedPrograms.length > 0 ? (
                paginatedPrograms.map((prog) => (
                  <tr key={prog.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-primary)' }}>{prog.cohortName || prog.program}</div>
                      <div style={{ fontSize: '12px', color: 'var(--c-text-muted)' }}>
                        {prog.program}{prog.code ? ` • ${prog.code}` : ''}{prog.academicYear ? ` • ${prog.academicYear}` : ''}
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', padding: '14px 14px', fontWeight: '700', fontSize: '13px' }}>
                      {prog.intake}
                    </td>
                    <td style={{ textAlign: 'center', padding: '14px 14px', fontWeight: '700', fontSize: '13px', color: '#2563EB' }}>
                      {prog.applied.toLocaleString()}
                    </td>
                    <td style={{ textAlign: 'center', padding: '14px 14px', fontWeight: '700', fontSize: '13px', color: 'var(--c-warning-fg)' }}>
                      {prog.offered}
                    </td>
                    <td style={{ textAlign: 'center', padding: '14px 14px', fontWeight: '700', fontSize: '13.5px', color: 'var(--c-success-fg)' }}>
                      {prog.enrolled}
                    </td>
                    <td style={{ textAlign: 'center', padding: '14px 14px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: '700', fontSize: '13px', color: prog.fillRate >= 95 ? '#059669' : '#D97706' }}>
                          {prog.fillRate}%
                        </span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', padding: '14px 14px' }}>
                      <span
                        className="badge"
                        style={{
                          background: prog.fillRate >= 95 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                          color: prog.fillRate >= 95 ? '#059669' : '#D97706',
                          fontWeight: '700',
                          padding: '4px 12px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <i className={`fa-solid ${prog.fillRate >= 95 ? 'fa-circle-check' : 'fa-clock'} me-1`}></i>
                        {prog.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                    No degree program intake records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <TablePagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            itemName="academic programs"
          />
        </div>
      </div>
    </section>
  );
};

export default OrgAdmissionsDashboard;
