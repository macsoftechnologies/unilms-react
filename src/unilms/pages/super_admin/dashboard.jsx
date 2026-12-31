import React, { useState, useEffect } from 'react';
import '../lms/student-home.css';
import { Link } from 'react-router-dom';
import { TableSkeletonLoader, TablePagination, useTablePagination } from '../../components';
import superAdminService from '../../services/superAdmin.service';
import { formatDate } from '../../utils/date';

const SuperAdminDashboard = () => {
    const [orgs, setOrgs] = useState([]);
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadDashboardData = async () => {
        setLoading(true);
        try {
            const [statsRes, orgsRes] = await Promise.allSettled([
                superAdminService.getDashboardStats(),
                superAdminService.getOrganizations()
            ]);

            if (statsRes.status === 'fulfilled' && statsRes.value) {
                setStats(statsRes.value);
            }

            if (orgsRes.status === 'fulfilled' && Array.isArray(orgsRes.value)) {
                const formatted = orgsRes.value.map(o => ({
                    id: o.id,
                    name: o.name,
                    code: o.code,
                    plan: o.plan?.name || 'Professional',
                    planColor: o.plan?.name === 'Enterprise' ? '#6366f1' : o.plan?.name === 'Professional' ? '#10b981' : '#64748b',
                    planBg: o.plan?.name === 'Enterprise' ? 'rgba(99, 102, 241, 0.12)' : o.plan?.name === 'Professional' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(100, 116, 139, 0.12)',
                    status: (o.status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'Active' : (o.status || '').toUpperCase() === 'EXPIRED' ? 'Expired' : 'Suspended',
                    joinedDate: formatDate(o.createdAt)
                }));
                setOrgs(formatted);
            }
        } catch (e) {
            console.warn('Dashboard data fetch error:', e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDashboardData();
    }, []);

    const {
        currentPage,
        setCurrentPage,
        pageSize,
        setPageSize,
        paginatedItems,
        totalItems
    } = useTablePagination(orgs, 5);

    return (
        <>
            <section className="view-section active" style={{ padding: 'clamp(12px, 3vw, 24px) clamp(10px, 2.5vw, 20px)' }}>
                {/* Top Header Card matching Reference UI (Image 1) */}
                <div
                    style={{
                        background: 'var(--bg-card, #ffffff)',
                        border: '1px solid var(--border-color, var(--c-border))',
                        borderRadius: '16px',
                        padding: 'clamp(14px, 2.5vw, 20px) clamp(16px, 3vw, 24px)',
                        marginBottom: '22px',
                        boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '16px'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                        <div
                            style={{
                                width: '46px',
                                height: '46px',
                                minWidth: '46px',
                                borderRadius: '12px',
                                background: 'linear-gradient(135deg, #2563EB, #1D4ED8)',
                                color: '#ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '18px',
                                boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
                            }}
                        >
                            <i className="fa-solid fa-gauge-high"></i>
                        </div>
                        <div>
                            <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-main, #1e293b)', letterSpacing: '-0.3px' }}>
                                {(() => { const h = Number(new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' })); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; })()}
                            </h2>
                            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
                                Colleges, plans and payments across UniLMS.
                            </p>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Link to="/unilms/superadmin/plans" className="btn btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <i className="fa-solid fa-tags"></i> Plans
                        </Link>
                        <Link to="/unilms/superadmin/org_form" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <i className="fa-solid fa-plus"></i> Add college
                        </Link>
                    </div>
                </div>

                {(stats?.expiringSoon ?? 0) > 0 && (
                    <div className="sh-alert ui-rise" style={{ '--al-fg': 'var(--c-warning-fg)', '--al-bg': 'var(--c-warning-bg)', marginBottom: '16px' }}>
                        <i className="fa-solid fa-hourglass-half" aria-hidden="true"></i>
                        <span>{stats.expiringSoon} college plan{stats.expiringSoon > 1 ? 's end' : ' ends'} within 30 days.</span>
                        <Link to="/unilms/superadmin/expiring" className="sh-alert-btn">Review and renew</Link>
                    </div>
                )}

                {/* Academic Summary KPI Cards */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
                        gap: '12px',
                        marginBottom: '16px'
                    }}
                >
                    <div
                        className="card"
                        style={{
                            padding: '12px 16px',
                            borderLeft: '4px solid var(--primary, #4F46E5)',
                            borderTop: '1px solid var(--border-color, var(--c-border))',
                            borderRight: '1px solid var(--border-color, var(--c-border))',
                            borderBottom: '1px solid var(--border-color, var(--c-border))',
                            borderRadius: '12px',
                            background: 'var(--bg-card, #FFFFFF)',
                            boxShadow: 'var(--shadow-sm)'
                        }}
                    >
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>
                            Colleges
                        </div>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--primary, #4F46E5)', marginTop: '3px', lineHeight: '1.2' }}>
                            {stats?.totalTenants ?? orgs.length} <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>active on UniLMS</span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '4px' }}>
                            <i className="fa-solid fa-building me-1"></i> View all colleges
                        </div>
                    </div>

                    <div
                        className="card"
                        style={{
                            padding: '12px 16px',
                            borderLeft: '4px solid var(--success, #10B981)',
                            borderTop: '1px solid var(--border-color, var(--c-border))',
                            borderRight: '1px solid var(--border-color, var(--c-border))',
                            borderBottom: '1px solid var(--border-color, var(--c-border))',
                            borderRadius: '12px',
                            background: 'var(--bg-card, #FFFFFF)',
                            boxShadow: 'var(--shadow-sm)'
                        }}
                    >
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>
                            Active plans
                        </div>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '3px', lineHeight: '1.2' }}>
                            {stats?.activeTenants ?? orgs.filter(o => o.status === 'Active').length} Active
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '4px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                            <Link to="/unilms/superadmin/expiring" style={{ color: 'var(--c-warning-fg)', fontWeight: '700', textDecoration: 'none' }} title="Ending within 30 days">
                                <i className="fa-solid fa-hourglass-half me-1"></i>{stats?.expiringSoon ?? 0} expiring
                            </Link>
                            <span style={{ color: 'var(--c-warning-fg)' }} title="Ended, still within grace period"><i className="fa-solid fa-hourglass-end me-1"></i>{stats?.inGracePeriod ?? 0} in grace</span>
                            <span style={{ color: 'var(--danger, #ef4444)' }} title="Access blocked until renewed"><i className="fa-solid fa-lock me-1"></i>{stats?.expiredTenants ?? 0} expired</span>
                            <span title="Suspended manually"><i className="fa-solid fa-ban me-1"></i>{stats?.suspendedTenants ?? 0} suspended</span>
                        </div>
                    </div>

                    <Link to="/unilms/superadmin/plans" className="card" style={{ padding: '12px 16px', borderLeft: '4px solid #7C3AED', borderTop: '1px solid var(--border-color, var(--c-border))', borderRight: '1px solid var(--border-color, var(--c-border))', borderBottom: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', background: 'var(--bg-card, #FFFFFF)', boxShadow: 'var(--shadow-sm)', textDecoration: 'none' }}>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Plans</div>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '3px', lineHeight: '1.2' }}>{stats?.totalPlans ?? 0} Plans</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '4px' }}><i className="fa-solid fa-layer-group me-1"></i> Manage plans</div>
                    </Link>

                    <Link to="/unilms/superadmin/payments" className="card" style={{ padding: '12px 16px', borderLeft: '4px solid #0EA5E9', borderTop: '1px solid var(--border-color, var(--c-border))', borderRight: '1px solid var(--border-color, var(--c-border))', borderBottom: '1px solid var(--border-color, var(--c-border))', borderRadius: '12px', background: 'var(--bg-card, #FFFFFF)', boxShadow: 'var(--shadow-sm)', textDecoration: 'none' }}>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600' }}>Payments</div>
                        <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-main, #0F172A)', marginTop: '3px', lineHeight: '1.2' }}>{stats?.totalPayments ?? 0} Payments</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748B)', fontWeight: '600', marginTop: '4px' }}><i className="fa-solid fa-indian-rupee-sign me-1"></i> {stats?.paymentsThisMonth ?? 0} this month · ₹{Number(stats?.totalRevenue || 0).toLocaleString('en-IN')} total</div>
                    </Link>
                </div>

                {/* Recent Organizations in Modern Background Card */}
                <div style={{
                    background: 'var(--bg-card, #ffffff)',
                    borderRadius: '16px',
                    border: '1px solid var(--border-color, var(--c-border))',
                    padding: '20px',
                    boxShadow: 'var(--shadow-sm)'
                }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>Recent colleges</h3>
                            <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>Newest colleges added to UniLMS</p>
                        </div>
                        <Link to="/unilms/superadmin/organizations" style={{ fontSize: '13px', fontWeight: '600', color: 'var(--primary, #6366f1)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            View All <i className="fa-solid fa-arrow-right" style={{ fontSize: '12px' }}></i>
                        </Link>
                    </div>

                    <div className="table-responsive" style={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                        <table className="data-table" style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ background: 'rgba(0, 0, 0, 0.02)', borderBottom: '1px solid var(--border-color, var(--c-border))' }}>
                                    <th style={{ textAlign: 'left', padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted, #64748b)' }}>College</th>
                                    <th style={{ textAlign: 'left', padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted, #64748b)' }}>Plan</th>
                                    <th style={{ textAlign: 'left', padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted, #64748b)' }}>Status</th>
                                    <th style={{ textAlign: 'left', padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted, #64748b)' }}>Joined</th>
                                    <th style={{ textAlign: 'center', padding: '12px 16px', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted, #64748b)' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <TableSkeletonLoader columns={5} rows={pageSize || 4} />
                                ) : paginatedItems.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                                            <div>No recent organizations found.</div>
                                            <div style={{ marginTop: '12px' }}>
                                                <Link to="/unilms/superadmin/org_form" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', padding: '6px 14px' }}>
                                                    <i className="fa-solid fa-plus"></i> Add college
                                                </Link>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedItems.map(org => (
                                        <tr key={org.id} style={{ borderBottom: '1px solid var(--border-color, #f1f5f9)' }}>
                                            <td style={{ padding: '12px 16px', fontWeight: '600', color: 'var(--text-main, #1e293b)' }}>
                                                {org.name}
                                            </td>
                                            <td style={{ padding: '12px 16px' }}>
                                                <span style={{ padding: '3px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', background: org.planBg, color: org.planColor }}>
                                                    {org.plan}
                                                </span>
                                            </td>
                                            <td style={{ padding: '12px 16px' }}>
                                                <span className={`badge ${org.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>{org.status}</span>
                                            </td>
                                            <td style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--text-muted, #64748b)' }}>
                                                {org.joinedDate}
                                            </td>
                                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                                                <Link to={`/unilms/superadmin/view_organization?id=${org.id}`} className="btn-icon text-info" title="View Details">
                                                    <i className="fa-solid fa-eye"></i>
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                        <TablePagination
                            currentPage={currentPage}
                            totalItems={totalItems}
                            pageSize={pageSize}
                            onPageChange={setCurrentPage}
                            onPageSizeChange={setPageSize}
                            itemName="recent organizations"
                        />
                    </div>
                </div>
            </section>
        </>
    );
};

export default SuperAdminDashboard;
