import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import academicsService from '../../../services/academics.service';
import { confirmText, notify } from '../../../utils/notify';


const OrgSystemsAccessGroups = () => {
  const [groups, setGroups] = useState([]);
  const [loadError, setLoadError] = useState('');

  const loadGroups = () => {
    academicsService.getAccessGroups().then(res => {
      setLoadError('');
      setGroups(Array.isArray(res) ? res : []);
    }).catch(e => {
      setLoadError(e?.response?.data?.message || e?.message || 'Could not load access groups.');
      setGroups([]);
    });
  };

  useEffect(() => {
    loadGroups();
  }, []);

  const handleDelete = async (group) => {
    const members = group.usersCount || 0;
    const question = members > 0
      ? `${members} user(s) belong to "${group.name}". Delete the group and remove its permissions from them?`
      : `Delete the access group "${group.name}"?`;
    if (!(await confirmText(question))) return;
    try {
      await academicsService.deleteAccessGroup(group.id, members > 0);
      loadGroups();
    } catch (e) {
      notify(e?.response?.data?.message || e?.message || 'Could not delete the access group.', 'error');
    }
  };

  return (
    <>
      <section className="view-section active">
        {/* Header matching Image 2 */}
        {/* Top Header Card matching Reference UI (Image 1 & 2) */}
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
                background: 'var(--c-brand)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '20px',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.3)'
              }}
            >
              <i className="fa-solid fa-shield-halved"></i>
            </div>
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: '700', margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.3px' }}>
                Access groups
              </h2>
              <p style={{ margin: '4px 0 0', color: 'var(--text-secondary, #64748b)', fontSize: '13px' }}>
                Who can see and do what.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <Link 
              to="/unilms/org/systems/access_group_form"
              className="btn btn-primary"
              style={{ 
                background: 'var(--c-brand)', 
                color: '#ffffff', 
                border: 'none', 
                padding: '10px 18px', 
                borderRadius: '10px', 
                fontWeight: '700', 
                fontSize: '13px',
                cursor: 'pointer', 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '8px', 
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(124, 58, 237, 0.25)',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Create Access Group</span>
            </Link>
            <Link 
              to="/unilms/org/systems/users"
              className="btn btn-outline"
              style={{ 
                border: '1px solid var(--border-color)', 
                background: 'var(--card-bg, #fff)', 
                color: 'var(--text-primary)', 
                padding: '10px 18px', 
                borderRadius: '10px', 
                fontWeight: '700', 
                fontSize: '13px',
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '8px', 
                textDecoration: 'none',
                whiteSpace: 'nowrap'
              }}
            >
              <i className="fa-solid fa-users" style={{ color: 'var(--c-brand)' }}></i>
              <span>User Directory</span>
            </Link>
          </div>
        </div>

        {loadError && (
          <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '13px' }}>{loadError}</div>
        )}
        {/* Group Cards Grid - Exactly matching Image 2 */}
        {groups.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '16px' }}>
            {groups.map((group) => (
              <div 
                key={group.id} 
                className="card" 
                style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  borderRadius: '14px', 
                  border: '1px solid var(--border-color)', 
                  background: 'var(--card-bg, #ffffff)', 
                  padding: '18px',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.03)'
                }}
              >
                <div style={{ marginBottom: '16px', flex: '1 0 auto' }}>
                  <h3 style={{ fontSize: '14px', fontWeight: '700', margin: '0 0 8px 0', color: 'var(--text-primary)' }}>
                    {group.name}
                    {group.isAdminGroup ? (
                      <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: 700, color: 'var(--c-brand)', background: 'var(--c-brand-tint)', padding: '2px 8px', borderRadius: '999px' }}>Full access</span>
                    ) : group.isSystem ? (
                      <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: 700, color: 'var(--c-text)', background: 'var(--c-surface-subtle)', padding: '2px 8px', borderRadius: '999px' }}>Standard</span>
                    ) : null}
                  </h3>
                  <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0, lineHeight: '1.5' }}>
                    {group.description || 'No description provided'}
                  </p>
                </div>

                {/* Permissions and Users Metric Counters */}
                <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                  <div>
                    <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)', display: 'block', lineHeight: 1 }}>
                      {group.isAdminGroup ? 'All' : (group.permissions || []).length}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                      Permissions
                    </span>
                  </div>
                  <div>
                    <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)', display: 'block', lineHeight: 1 }}>
                      {group.usersCount || 0}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginTop: '4px' }}>
                      Users
                    </span>
                  </div>
                </div>

                {/* Edit and Delete Buttons */}
                <div style={{ display: 'flex', gap: '10px', marginTop: 'auto', marginBottom: '16px' }}>
                  {!group.isAdminGroup && (
                  <Link 
                    to={`/unilms/org/systems/access_group_form?id=${group.id}`}
                    className="btn btn-outline" 
                    style={{ 
                      flex: 1, 
                      justifyContent: 'center', 
                      padding: '8px 12px', 
                      fontSize: '13px', 
                      fontWeight: '600', 
                      borderRadius: '8px', 
                      cursor: 'pointer', 
                      display: 'inline-flex', 
                      alignItems: 'center', 
                      gap: '6px', 
                      textDecoration: 'none',
                      border: '1px solid var(--c-border)',
                      color: 'var(--text-primary)',
                      background: 'var(--c-surface)'
                    }}
                  >
                    <i className="fa-solid fa-pen"></i> {group.isSystem ? 'Edit permissions' : 'Edit'}
                  </Link>
                  )}
                  {!group.isSystem && (
                  <button 
                    type="button" 
                    className="btn btn-outline" 
                    onClick={() => handleDelete(group)}
                    style={{ 
                      flex: 1, 
                      justifyContent: 'center', 
                      padding: '8px 12px', 
                      fontSize: '13px', 
                      fontWeight: '600', 
                      borderRadius: '8px', 
                      color: 'var(--c-danger-fg)', 
                      border: '1px solid #FCA5A5', 
                      background: 'var(--c-surface)',
                      cursor: 'pointer', 
                      display: 'inline-flex', 
                      alignItems: 'center', 
                      gap: '6px' 
                    }}
                  >
                    <i className="fa-solid fa-trash"></i> Delete
                  </button>
                  )}
                </div>
                
                {/* Audit Line matching Image 2: * Created by System (25/09/2026) */}
                <div style={{ paddingTop: '12px', borderTop: '1px dashed var(--border-color)', fontSize: '12px', color: 'var(--text-muted)' }}>
                  <span>* Created by <strong>{group.createdBy || 'System'}</strong>{group.createdAt ? ` (${new Date(group.createdAt).toLocaleDateString('en-GB')})` : ''}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="table-container card" style={{ padding: '60px', textAlign: 'center', borderRadius: '14px', border: '1px solid var(--border-color)', background: 'var(--card-bg, #ffffff)' }}>
            <i className="fa-solid fa-shield-halved" style={{ fontSize: '48px', color: 'var(--text-muted)', marginBottom: '16px' }}></i>
            <h3 style={{ marginBottom: '8px', fontSize: '15px' }}>No Access Groups Yet</h3>
            <p style={{ color: 'var(--text-muted)', marginBottom: '16px' }}>Create your first Access Group to start defining custom roles for your team.</p>
            <Link 
              to="/unilms/org/systems/access_group_form"
              className="btn btn-primary"
              style={{ background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: '600', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
            >
              <i className="fa-solid fa-plus"></i> Create Access Group
            </Link>
          </div>
        )}
      </section>
    </>
  );
};

export default OrgSystemsAccessGroups;