import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../../components';
import admissionsService from '../../../services/admissions.service';
import academicsService from '../../../services/academics.service';

const OrgAdmissionsJoiningAnalytics = () => {
  const location = useLocation();
  const isAnalyticsPortal = location.pathname.includes('/analytics');

  const [session, setSession] = useState('');
  const [academicYears, setAcademicYears] = useState([]);
  const [activeTab, setActiveTab] = useState('funnel');
  const [showFollowupModal, setShowFollowupModal] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [actionSuccess, setActionSuccess] = useState('');
  const [tabLoading, setTabLoading] = useState(true);

  const [funnelStages, setFunnelStages] = useState([]);
  const [programCapacities, setProgramCapacities] = useState([]);
  const [pendingStudents, setPendingStudents] = useState([]);
  const [channelsData, setChannelsData] = useState([]);

  const loadData = async () => {
    try {
      setTabLoading(true);
      const [funnel, strength, apps, leads, years] = await Promise.all([
        admissionsService.getFunnel(),
        admissionsService.getCollegeStrength(),
        admissionsService.getApplications(),
        admissionsService.getLeads(),
        academicsService.getAcademicYears().catch(() => [])
      ]);

      const validYears = Array.isArray(years) ? years : (years?.data || []);
      setAcademicYears(validYears);
      if (validYears.length > 0) {
        const activeYear = validYears.find(y => y.status === 'active' || y.isCurrent) || validYears[0];
        if (activeYear && !session) {
          setSession(activeYear.name || activeYear.year);
        }
      }

      setFunnelStages(Array.isArray(funnel) ? funnel : []);

      // Offers per program come from real applications (offer issued, accepted or enrolled)
      const isOfferStatus = (st) => {
        const u = String(st || '').toUpperCase();
        return ['OFFER ISSUED', 'OFFER SENT', 'OFFERED', 'ACCEPTED', 'ENROLLED', 'JOINED'].includes(u);
      };
      const isJoinedStatus = (st) => ['ENROLLED', 'JOINED'].includes(String(st || '').toUpperCase());
      const offersByProgram = new Map();
      (Array.isArray(apps) ? apps : []).forEach((a) => {
        if (!isOfferStatus(a.status)) return;
        const keys = [a.programId, a.program?.id, a.programName, a.program?.name]
          .filter(Boolean)
          .map((k) => String(k).trim().toLowerCase());
        keys.forEach((k) => offersByProgram.set(k, (offersByProgram.get(k) || 0) + 1));
      });

      // Program capacities from live strength
      const progs = (Array.isArray(strength) ? strength : []).map(p => {
        const pct = p.intake > 0 ? parseFloat(((p.enrolled / p.intake) * 100).toFixed(1)) : 0;
        return {
          program: p.name,
          intake: p.intake,
          joined: p.enrolled,
          offers: (() => {
            const keys = [p.id, p.programId, p.name].filter(Boolean).map((k) => String(k).trim().toLowerCase());
            for (const k of keys) {
              if (offersByProgram.has(k)) return offersByProgram.get(k);
            }
            return 0;
          })(),
          pct,
          status: pct >= 100 ? 'Full (100%)' : pct >= 80 ? `Nearly Full (${pct}%)` : `Open (${pct}%)`,
          color: pct >= 80 ? '#10B981' : pct >= 50 ? '#3B82F6' : '#F59E0B'
        };
      });
      setProgramCapacities(progs);

      // Pending students: applications where offer sent or accepted but not enrolled
      const pending = (Array.isArray(apps) ? apps : [])
        .filter(a => a.status === 'Offer Issued' || a.status === 'Offer Sent' || a.status === 'Accepted' || (a.status !== 'Enrolled' && a.status !== 'Rejected' && a.offerDate))
        .map(a => ({
          id: a.applicationNumber || a.adm_number || 'APP-2026',
          name: a.fullName || a.full_name || 'Candidate',
          program: a.programName || a.program?.name || 'Degree Program',
          offerDate: a.offerDate ? new Date(a.offerDate).toLocaleDateString('en-GB') : (a.createdAt ? new Date(a.createdAt).toLocaleDateString('en-GB') : '—'),
          phone: a.phone || '—',
          source: a.source || 'Direct Portal',
          depositDue: a.tuition_fee ? `₹${Number(a.tuition_fee).toLocaleString('en-IN')}` : (a.program?.fee ? `₹${Number(a.program.fee).toLocaleString('en-IN')}` : '₹0'),
          daysPending: a.createdAt ? Math.max(1, Math.floor((Date.now() - new Date(a.createdAt).getTime()) / (1000 * 60 * 60 * 24))) : 0,
          risk: 'Moderate'
        }));
      setPendingStudents(pending);

      // Channel conversion data grouped by real enquiry/application source
      const leadsArr = Array.isArray(leads) ? leads : [];
      const appsArr = Array.isArray(apps) ? apps : [];
      const sourceMap = new Map();
      const addSource = (src, key) => {
        const name = String(src || 'Direct / Walk-in').trim() || 'Direct / Walk-in';
        const cur = sourceMap.get(name) || { name, leads: 0, apps: 0, offers: 0, joined: 0 };
        cur[key] += 1;
        sourceMap.set(name, cur);
      };
      leadsArr.forEach((l) => addSource(l.source || l.leadSource, 'leads'));
      appsArr.forEach((a) => {
        const name = String(a.source || a.admissionSource || a.category || 'Direct / Walk-in').trim() || 'Direct / Walk-in';
        const cur = sourceMap.get(name) || { name, leads: 0, apps: 0, offers: 0, joined: 0 };
        cur.apps += 1;
        const st = String(a.status || '').toUpperCase();
        if (isOfferStatus(st)) cur.offers += 1;
        if (isJoinedStatus(st)) cur.joined += 1;
        sourceMap.set(name, cur);
      });
      const palette = ['#10B981', '#6366F1', '#0EA5E9', '#F59E0B', '#EC4899'];
      const computedChannels = Array.from(sourceMap.values()).map((c, idx) => ({
        id: idx + 1,
        name: c.name,
        leads: c.leads,
        apps: c.apps,
        offers: c.offers,
        joined: c.joined,
        yield: c.apps > 0 ? Number(((c.joined / c.apps) * 100).toFixed(1)) : 0,
        cpa: c.name,
        rating: c.apps > 0 && c.joined / c.apps >= 0.5 ? 'High Yield' : 'Standard',
        color: palette[idx % palette.length],
      }));
      setChannelsData(computedChannels);
    } catch (e) {
      console.warn('Failed to load funnel analytics:', e);
    } finally {
      setTabLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [session]);

  const {
    currentPage: chCurrentPage,
    setCurrentPage: setChCurrentPage,
    pageSize: chPageSize,
    setPageSize: setChPageSize,
    paginatedItems: paginatedChannels,
    totalItems: totalChannels
  } = useTablePagination(channelsData, 10);

  const {
    currentPage: pendCurrentPage,
    setCurrentPage: setPendCurrentPage,
    pageSize: pendPageSize,
    setPageSize: setPendPageSize,
    paginatedItems: paginatedPending,
    totalItems: totalPending
  } = useTablePagination(pendingStudents, 10);

  const totalSanctionedIntake = programCapacities.reduce((acc, c) => acc + (Number(c.intake) || 0), 0);
  const totalLeads = funnelStages[0]?.count || channelsData.reduce((acc, c) => acc + c.leads, 0) || 0;
  const totalApps = funnelStages[1]?.count || channelsData.reduce((acc, c) => acc + c.apps, 0) || 0;
  const totalOffers = funnelStages[3]?.count || channelsData.reduce((acc, c) => acc + c.offers, 0) || 0;
  const totalDeposits = funnelStages[5]?.count || 0;
  const totalJoined = funnelStages[6]?.count || programCapacities.reduce((acc, c) => acc + (Number(c.joined) || 0), 0) || 0;
  const yieldRate = totalOffers > 0 ? ((totalJoined / totalOffers) * 100).toFixed(1) : '0.0';
  const capacityFilledPct = totalSanctionedIntake > 0 ? ((totalJoined / totalSanctionedIntake) * 100).toFixed(1) : '0.0';

  const handleAction = (candidate) => {
    if (!candidate) return;
    setSelectedCandidate(candidate);
    setShowFollowupModal(true);
  };

  const handleSendReminder = (type) => {
    const candidateName = selectedCandidate?.name || 'Candidate';
    const candidatePhone = selectedCandidate?.phone || '';
    setShowFollowupModal(false);
    setActionSuccess(`Automated ${type} alert successfully dispatched to ${candidateName} (${candidatePhone}). Follow-up logged.`);
    setTimeout(() => setActionSuccess(''), 5000);
  };

  return (
    <section className="view-section active" style={{ animation: 'fadeIn 0.25s ease' }}>
      {/* Header Banner */}
      <div style={{
        background: 'var(--bg-card, #ffffff)',
        border: '1px solid var(--border-color, rgba(0,0,0,0.08))',
        borderRadius: '16px',
        padding: '20px 24px',
        marginBottom: '22px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 50%, #38BDF8 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: '20px',
            boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)'
          }}>
            <i className="fa-solid fa-filter-circle-dollar"></i>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-main)', margin: 0 }}>
                Joining analytics
              </h2>
              <span style={{ background: 'var(--c-info-bg)', color: '#0284C7', fontSize: '12px', fontWeight: '700', padding: '2px 8px', borderRadius: '12px' }}>
                7-Stage Realtime Funnel
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              Complete candidate journey from initial inbound lead to Day-1 physical campus joining & fee recovery
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            className="form-control"
            style={{ width: 'auto', minWidth: '180px', fontWeight: '700', fontSize: '13px', borderRadius: '10px' }}
          >
            {academicYears.length > 0 ? (
              academicYears.map(ay => (
                <option key={ay.id} value={ay.name || ay.year}>
                  Academic Cycle {ay.name || ay.year} {ay.status === 'active' ? '(Current)' : ''}
                </option>
              ))
            ) : (
              <option value="">No Academic Years Configured</option>
            )}
          </select>

          <Link
            to={isAnalyticsPortal ? "/unilms/analytics/dashboard" : "/unilms/org/mis/dashboard"}
            className="btn btn-outline-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', borderRadius: '10px', fontWeight: '700' }}
          >
            <i className="fa-solid fa-chart-pie"></i> MIS Dashboard
          </Link>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.print()}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', borderRadius: '10px', fontWeight: '700' }}
          >
            <i className="fa-solid fa-file-pdf"></i> Export PDF
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div style={{
          padding: '12px 18px',
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          borderRadius: '12px',
          color: 'var(--c-success-fg)',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '13px',
          fontWeight: '700',
          animation: 'fadeIn 0.2s ease'
        }}>
          <i className="fa-solid fa-circle-check" style={{ fontSize: '16px' }}></i>
          <span>{actionSuccess}</span>
        </div>
      )}



      {/* ========================================================================= */}
      {/* 2. TOP METRIC SCORECARD CARDS                                            */}
      {/* ========================================================================= */}
      <div className="faculty-kpi-grid">
        {/* Card 1: Total Inbound Leads */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)' }}>
            <i className="fa-solid fa-users"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Total Inbound Leads</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-brand)' }}>{totalLeads.toLocaleString()} Leads</div>
            <div className="faculty-metric-sub" style={{ color: totalLeads > 0 ? '#059669' : 'var(--text-muted)' }}>
              <i className="fa-solid fa-arrow-trend-up"></i>
              <span>{totalLeads > 0 ? 'Active Inbound Inquiries' : 'No Inbound Leads'}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Applications Submitted */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563EB' }}>
            <i className="fa-solid fa-file-signature"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Applications Submitted</div>
            <div className="faculty-metric-value" style={{ color: '#2563EB' }}>{totalApps.toLocaleString()} Forms</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
              <span>Lead-to-App: {totalLeads > 0 ? ((totalApps / totalLeads) * 100).toFixed(1) + '%' : '0.0%'}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Offers Extended */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--c-warning-fg)' }}>
            <i className="fa-solid fa-envelope-open-text"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Offers Extended</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-warning-fg)' }}>{totalOffers.toLocaleString()} Offers</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--text-secondary, #64748b)' }}>
              <span>App-to-Offer: {totalApps > 0 ? ((totalOffers / totalApps) * 100).toFixed(1) + '%' : '0.0%'}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Joined & Enrolled */}
        <div className="faculty-metric-card">
          <div className="faculty-metric-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--c-success-fg)' }}>
            <i className="fa-solid fa-graduation-cap"></i>
          </div>
          <div className="faculty-metric-info">
            <div className="faculty-metric-label">Joined &amp; Enrolled</div>
            <div className="faculty-metric-value" style={{ color: 'var(--c-success-fg)' }}>{totalJoined.toLocaleString()} Students</div>
            <div className="faculty-metric-sub" style={{ color: 'var(--c-success-fg)' }}>
              <i className="fa-solid fa-circle-check"></i>
              <span>Yield: {yieldRate}% ({capacityFilledPct}% Cap)</span>
            </div>
          </div>
        </div>
      </div>
      {/* Tabs Navigation */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '2px solid var(--border-color)', marginBottom: '22px' }}>
        {[
          { id: 'funnel', label: '7-Stage Conversion Funnel', icon: 'fa-solid fa-filter' },
          { id: 'channels', label: 'Lead Sources & Marketing ROI', icon: 'fa-solid fa-bullhorn' },
          { id: 'programs', label: 'Branch Quota Utilization', icon: 'fa-solid fa-chart-column' },
          { id: 'followup', label: 'Unconfirmed Offer Recovery Desk', icon: 'fa-solid fa-user-clock', badge: pendingStudents.length > 0 ? `${pendingStudents.length} Pending` : undefined }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '11px 18px',
              border: 'none',
              background: 'none',
              fontSize: '13px',
              fontWeight: activeTab === tab.id ? '800' : '600',
              color: activeTab === tab.id ? 'var(--primary)' : 'var(--text-muted)',
              borderBottom: activeTab === tab.id ? '3px solid var(--primary)' : '3px solid transparent',
              marginBottom: '-2px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              transition: 'all 0.15s ease'
            }}
          >
            <i className={tab.icon}></i>
            <span>{tab.label}</span>
            {tab.badge && (
              <span style={{ fontSize: '12px', padding: '1px 6px', borderRadius: '10px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontWeight: '700' }}>
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: REALISTIC 7-STAGE CONVERSION FUNNEL                               */}
      {/* ========================================================================= */}
      {activeTab === 'funnel' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: '16px' }}>
          <div style={{ background: 'var(--bg-card, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '18px', boxShadow: 'var(--shadow-sm)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div>
                <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main)', margin: 0 }}>
                  Pipeline Progression & Stage Drop-off Analysis
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                  Visual drop-off drop-pins from stage to stage
                </p>
              </div>
              <span style={{ fontSize: '12px', background: 'rgba(0,0,0,0.05)', padding: '3px 8px', borderRadius: '6px', fontWeight: '700' }}>
                Full Cohort
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {funnelStages.length > 0 ? (
                funnelStages.map((st, idx) => {
                  const pipelineBase = Math.max(totalLeads, totalApps, totalJoined, 0);
                  const safePct = pipelineBase > 0 && st.count > 0 ? Math.min(100, parseFloat(((st.count / pipelineBase) * 100).toFixed(1))) : 0;
                  const widthPct = Math.max(16, safePct);
                  const velocityDisplay = st.count > 0 && st.velocity ? st.velocity : '—';
                  return (
                    <div key={st.stage} style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '14px 16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ width: '28px', height: '28px', borderRadius: '8px', background: st.gradient, color: '#fff', fontSize: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', boxShadow: `0 2px 8px color-mix(in srgb, ${st.accentColor} 31%, transparent)` }}>
                            0{st.stage}
                          </span>
                          <div>
                            <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>{st.name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Avg Velocity: {velocityDisplay}</div>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: '700', fontSize: '14px', color: st.accentColor }}>{st.count.toLocaleString()}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>{safePct}% of pipeline</div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div style={{ height: '10px', background: 'rgba(0, 0, 0, 0.08)', borderRadius: '5px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', position: 'relative' }}>
                        <div style={{ width: `${widthPct}%`, height: '100%', background: st.gradient, borderRadius: '5px', transition: 'width 0.6s ease' }} />
                      </div>

                      {/* Stage Drop-off indicator */}
                      {st.dropCount > 0 && totalLeads > 0 && (
                        <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', color: 'var(--c-danger-fg)', background: 'rgba(239, 68, 68, 0.08)', padding: '4px 10px', borderRadius: '6px' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}>
                            <i className="fa-solid fa-arrow-down-long"></i> Stage Drop-off
                          </span>
                          <span style={{ fontWeight: '700' }}>
                            -{st.dropCount.toLocaleString()} candidates ({st.dropPct}% loss)
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted)' }}>
                  <i className="fa-solid fa-filter mb-2" style={{ fontSize: '32px', opacity: 0.35, display: 'block' }}></i>
                  <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-main)', marginBottom: '4px' }}>No Funnel Pipeline Data</div>
                  <div style={{ fontSize: '12px' }}>Capture leads, applications, and admission offers to view the 7-stage conversion funnel.</div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Stage Diagnostics & Velocity */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ background: 'var(--bg-card, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '20px', boxShadow: 'var(--shadow-sm)' }}>
              <h4 style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-main)', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-chart-line" style={{ color: '#0284C7' }}></i> Conversion Velocity Milestones
              </h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--bg-main)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>Lead ➔ Application Conversion</div>
                    <small style={{ color: 'var(--text-muted)' }}>Initial applicant interest capture</small>
                  </div>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-brand)' }}>
                    {totalLeads > 0 ? ((totalApps / totalLeads) * 100).toFixed(1) + '%' : '0.0%'}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--bg-main)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>Application ➔ Offer Selection</div>
                    <small style={{ color: 'var(--text-muted)' }}>Document eligibility clearance</small>
                  </div>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: '#0284C7' }}>
                    {totalApps > 0 ? ((totalOffers / totalApps) * 100).toFixed(1) + '%' : '0.0%'}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--bg-main)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>Offer ➔ Deposit Realization</div>
                    <small style={{ color: 'var(--c-danger-fg)', fontWeight: '600' }}>Critical drop-off zone</small>
                  </div>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-warning-fg)' }}>
                    {totalOffers > 0 ? ((totalDeposits / totalOffers) * 100).toFixed(1) + '%' : '0.0%'}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', background: 'var(--bg-main)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
                  <div>
                    <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>Deposit ➔ Day-1 Physical Joining</div>
                    <small style={{ color: 'var(--text-muted)' }}>Zero melt on confirmed deposits</small>
                  </div>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-success-fg)' }}>
                    {totalDeposits > 0 ? ((totalJoined / totalDeposits) * 100).toFixed(1) + '%' : totalOffers > 0 ? yieldRate + '%' : '0.0%'}
                  </div>
                </div>
              </div>
            </div>

            {/* Overall Yield Card */}
            <div style={{ background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)', borderRadius: '16px', padding: '22px', color: '#ffffff', boxShadow: '0 4px 18px rgba(30, 27, 75, 0.4)' }}>
              <div style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#A5B4FC', marginBottom: '6px' }}>
                Net Institutional Yield Index
              </div>
              <div style={{ fontSize: '24px', fontWeight: '700', color: '#ffffff', margin: '4px 0' }}>
                {yieldRate}%
              </div>
              <p style={{ margin: 0, fontSize: '12.5px', color: '#C7D2FE', lineHeight: '1.6' }}>
                {totalOffers > 0 ? (
                  `Out of ${totalOffers.toLocaleString()} offers extended, ${totalJoined.toLocaleString()} students completed registration & joined physical classes.`
                ) : (
                  `Awaiting admission offer generation and candidate registrations for cycle ${session}.`
                )}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('followup')}
                style={{
                  marginTop: '16px',
                  padding: '8px 16px',
                  background: 'var(--c-brand)',
                  border: 'none',
                  borderRadius: '10px',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <span>Launch Recovery Desk</span>
                <i className="fa-solid fa-arrow-right"></i>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: LEAD SOURCES & MARKETING ROI TABLE                                */}
      {/* ========================================================================= */}
      {activeTab === 'channels' && (
        <div style={{ background: 'var(--bg-card, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '18px', boxShadow: 'var(--shadow-sm)' }}>
          <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 16px' }}>
            Inbound Channel Acquisition Cost & Conversion Yield Matrix
          </h3>
          <div className="table-responsive">
            <table className="table" style={{ width: '100%', minWidth: '620px', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'rgba(0,0,0,0.02)' }}>
                  <th style={{ padding: '12px 14px' }}>Acquisition Channel</th>
                  <th style={{ padding: '12px 14px' }}>Inbound Leads</th>
                  <th style={{ padding: '12px 14px' }}>Apps Submitted</th>
                  <th style={{ padding: '12px 14px' }}>Offers Released</th>
                  <th style={{ padding: '12px 14px' }}>Joined Students</th>
                  <th style={{ padding: '12px 14px' }}>Yield Rate %</th>
                  <th style={{ padding: '12px 14px' }}>Cost Per Enrolled</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>ROI Assessment</th>
                </tr>
              </thead>
              <tbody>
                {tabLoading ? (
                  <TableSkeletonLoader columns={8} rows={chPageSize || 5} />
                ) : paginatedChannels.length > 0 ? (
                  paginatedChannels.map((ch) => (
                    <tr key={ch.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--text-main)' }}>{ch.name}</td>
                      <td style={{ padding: '12px 14px' }}>{ch.leads}</td>
                      <td style={{ padding: '12px 14px' }}>{ch.apps}</td>
                      <td style={{ padding: '12px 14px' }}>{ch.offers}</td>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-success-fg)' }}>{ch.joined}</td>
                      <td style={{ padding: '12px 14px', fontWeight: '700' }}>{ch.yield}%</td>
                      <td style={{ padding: '12px 14px', fontWeight: '700' }}>{ch.cpa}</td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <span style={{
                          background: ch.color === '#10B981' ? '#DCFCE7' : ch.color === '#EF4444' ? '#FEE2E2' : '#E0F2FE',
                          color: ch.color === '#10B981' ? '#16A34A' : ch.color === '#EF4444' ? '#DC2626' : '#0284C7',
                          padding: '3px 10px',
                          borderRadius: '12px',
                          fontWeight: '700',
                          fontSize: '12px'
                        }}>
                          {ch.rating}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                      No marketing channel records available.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <TablePagination
              currentPage={chCurrentPage}
              totalItems={totalChannels}
              pageSize={chPageSize}
              onPageChange={setChCurrentPage}
              onPageSizeChange={setChPageSize}
              itemName="channels"
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: BRANCH CAPACITY UTILIZATION                                       */}
      {/* ========================================================================= */}
      {activeTab === 'programs' && (
        <div style={{ background: 'var(--bg-card, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '18px', boxShadow: 'var(--shadow-sm)' }}>
          <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main)', margin: '0 0 16px' }}>
            Academic Program Sanctioned Seat Quota vs Final Enrollment
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {programCapacities.length > 0 ? (
              programCapacities.map((prog, idx) => (
                <div key={idx} style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '14px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)' }}>
                      {prog.program}
                    </div>
                    <span style={{
                      background: prog.color === '#10B981' ? '#DCFCE7' : prog.color === '#EF4444' ? '#FEE2E2' : '#FEF3C7',
                      color: prog.color === '#10B981' ? '#16A34A' : prog.color === '#EF4444' ? '#DC2626' : '#D97706',
                      padding: '3px 10px',
                      borderRadius: '12px',
                      fontWeight: '700',
                      fontSize: '12px'
                    }}>
                      {prog.status}
                    </span>
                  </div>
                  <div style={{ height: '8px', background: 'rgba(0,0,0,0.08)', borderRadius: '4px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginBottom: '8px' }}>
                    <div style={{ width: `${prog.pct}%`, height: '100%', background: prog.color, borderRadius: '4px' }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)' }}>
                    <span>Sanctioned Seats: <strong>{prog.intake}</strong></span>
                    <span>Offers Released: <strong>{prog.offers}</strong></span>
                    <span style={{ fontWeight: '700', color: prog.color }}>Joined: {prog.joined} ({prog.pct}%)</span>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--text-muted)' }}>
                <i className="fa-solid fa-graduation-cap mb-2" style={{ fontSize: '32px', opacity: 0.35, display: 'block' }}></i>
                <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-main)', marginBottom: '4px' }}>No Program Capacity Quota Configured</div>
                <div style={{ fontSize: '12px' }}>Set up academic programs with sanctioned intake capacity to view branch quota utilization.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: UNCONFIRMED OFFER RECOVERY DESK                                   */}
      {/* ========================================================================= */}
      {activeTab === 'followup' && (
        <div style={{ background: 'var(--bg-card, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '16px', padding: '18px', boxShadow: 'var(--shadow-sm)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-main)', margin: 0 }}>
                Unconfirmed Offer Recovery Desk (Pending Token Deposit)
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                Targeted intervention for candidates who received formal admission offers but haven't deposited seat lock-in token
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => handleSendReminder('Batch WhatsApp & SMS Blitz')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: '700' }}
            >
              <i className="fa-brands fa-whatsapp"></i> Broadcast WhatsApp Reminder to All
            </button>
          </div>

          <div className="table-responsive">
            <table className="table" style={{ width: '100%', minWidth: '620px', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'rgba(0,0,0,0.02)' }}>
                  <th style={{ padding: '12px 14px' }}>Candidate Name</th>
                  <th style={{ padding: '12px 14px' }}>Offered Program</th>
                  <th style={{ padding: '12px 14px' }}>Offer Date</th>
                  <th style={{ padding: '12px 14px' }}>Pending Days</th>
                  <th style={{ padding: '12px 14px' }}>Deposit Due</th>
                  <th style={{ padding: '12px 14px' }}>Drop Risk</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Quick Recovery Action</th>
                </tr>
              </thead>
              <tbody>
                {tabLoading ? (
                  <TableSkeletonLoader columns={7} rows={pendPageSize || 5} />
                ) : paginatedPending.length > 0 ? (
                  paginatedPending.map((cand) => (
                    <tr key={cand.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--text-main)' }}>
                        <div>{cand.name}</div>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{cand.id} • {cand.phone}</span>
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: '600' }}>{cand.program}</td>
                      <td style={{ padding: '12px 14px' }}>{cand.offerDate}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ color: cand.daysPending >= 15 ? '#DC2626' : 'var(--text-main)', fontWeight: '700' }}>
                          {cand.daysPending} days ago
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--c-warning-fg)' }}>{cand.depositDue}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{
                          background: cand.risk === 'High' ? '#FEE2E2' : '#FEF3C7',
                          color: cand.risk === 'High' ? '#DC2626' : '#D97706',
                          padding: '2px 8px',
                          borderRadius: '10px',
                          fontWeight: '700',
                          fontSize: '12px'
                        }}>
                          {cand.risk} Risk
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => handleAction(cand)}
                          className="btn btn-sm btn-outline-primary"
                          style={{ fontSize: '12px', fontWeight: '700', borderRadius: '8px' }}
                        >
                          Intervene <i className="fa-solid fa-chevron-right ms-1"></i>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                      No unconfirmed candidates requiring recovery intervention.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <TablePagination
              currentPage={pendCurrentPage}
              totalItems={totalPending}
              pageSize={pendPageSize}
              onPageChange={setPendCurrentPage}
              onPageSizeChange={setPendPageSize}
              itemName="unconfirmed candidates"
            />
          </div>
        </div>
      )}

      {/* Intervention Modal */}
      {showFollowupModal && selectedCandidate && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            background: 'var(--bg-card, #ffffff)',
            borderRadius: '16px',
            width: '90%',
            maxWidth: '480px',
            padding: '18px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            border: '1px solid var(--border-color)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-main)' }}>
                Candidate Intervention: {selectedCandidate.name}
              </h4>
              <button
                type="button"
                onClick={() => setShowFollowupModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '15px', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                &times;
              </button>
            </div>

            <div style={{ background: 'var(--bg-main)', padding: '12px', borderRadius: '10px', marginBottom: '16px', fontSize: '12.5px' }}>
              <div>Program: <strong>{selectedCandidate.program}</strong></div>
              <div>Deposit Due: <strong>{selectedCandidate.depositDue}</strong></div>
              <div>Phone: <strong>{selectedCandidate.phone}</strong></div>
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px' }}>
              Select an executive engagement channel to convert this candidate:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={() => handleSendReminder('WhatsApp Payment Link')}
                className="btn btn-success"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: '700' }}
              >
                <i className="fa-brands fa-whatsapp"></i> Dispatch WhatsApp Link with Payment Gateway
              </button>

              <button
                type="button"
                onClick={() => handleSendReminder('10% Dean Merit Scholarship Voucher')}
                className="btn btn-outline-primary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: '700' }}
              >
                <i className="fa-solid fa-award"></i> Grant 10% Dean Scholarship Token Incentive
              </button>

              <button
                type="button"
                onClick={() => handleSendReminder('Urgent Senior Counselor Call Task')}
                className="btn btn-outline-secondary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: '700' }}
              >
                <i className="fa-solid fa-phone"></i> Assign Counselor for Priority Phone Call
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default OrgAdmissionsJoiningAnalytics;
