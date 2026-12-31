import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import academicsService from '../../../services/academics.service';

const MODULE_ICONS = {
  admissions: 'fa-user-plus',
  students: 'fa-user-graduate',
  academics: 'fa-building-columns',
  lms: 'fa-laptop-code',
  examinations: 'fa-file-pen',
  fees: 'fa-indian-rupee-sign',
  accounts: 'fa-credit-card',
  hr: 'fa-users',
  staff: 'fa-user-tie',
  hostel: 'fa-bed',
  transport: 'fa-bus',
  library: 'fa-book-bookmark',
  placements: 'fa-briefcase',
  front_office: 'fa-headset',
  correspondence: 'fa-bullhorn',
  administration: 'fa-building-user',
  mis: 'fa-chart-pie',
  systems: 'fa-gear',
};

const OrgSystemsAccessGroupForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('id');

  // The permission list comes from the server, which enforces the same permissions.
  const [permissionModules, setPermissionModules] = useState([]);
  const [existingGroups, setExistingGroups] = useState([]);
  const [editingGroup, setEditingGroup] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [showOnlySelected, setShowOnlySelected] = useState(false);
  const [selectedPerms, setSelectedPerms] = useState(new Set());
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const allPermIds = useMemo(() => {
    return permissionModules.flatMap(m => m.permissions.map(p => p.id));
  }, [permissionModules]);

  useEffect(() => {
    Promise.all([academicsService.getPermissionCatalog(), academicsService.getAccessGroups()])
      .then(([catalog, groups]) => {
        setPermissionModules((Array.isArray(catalog) ? catalog : []).map(m => ({
          module: m.id,
          category: m.label,
          icon: MODULE_ICONS[m.id] || 'fa-circle',
          permissions: m.permissions || [],
        })));
        const list = Array.isArray(groups) ? groups : [];
        setExistingGroups(list.filter(g => !g.isAdminGroup));
        if (editId) {
          const found = list.find(g => String(g.id) === String(editId));
          if (found) {
            setEditingGroup(found);
            setName(found.name || '');
            setDescription(found.description || '');
            setSelectedPerms(new Set(found.permissions || []));
          } else {
            setLoadError('This access group no longer exists.');
          }
        }
      })
      .catch(err => {
        setLoadError(err?.response?.data?.message || err?.message || 'Could not load permissions.');
      });
  }, [editId]);

  const handleSelectAll = () => {
    setSelectedPerms(new Set(allPermIds));
  };

  const handleClearAll = () => {
    setSelectedPerms(new Set());
  };

  const togglePerm = (id) => {
    const next = new Set(selectedPerms);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedPerms(next);
  };

  const toggleCategory = (perms) => {
    const ids = perms.map(p => p.id);
    const allChecked = ids.every(id => selectedPerms.has(id));
    const next = new Set(selectedPerms);
    if (allChecked) {
      ids.forEach(id => next.delete(id));
    } else {
      ids.forEach(id => next.add(id));
    }
    setSelectedPerms(next);
  };

  const handleClone = (e) => {
    const groupId = e.target.value;
    if (!groupId) return;
    const found = existingGroups.find(g => String(g.id) === String(groupId));
    if (found) {
      setSelectedPerms(new Set(found.permissions || []));
      if (!description.trim()) setDescription(found.description || '');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSaveError('');
    const payload = {
      name: name.trim(),
      description: description.trim(),
      permissions: Array.from(selectedPerms),
    };
    try {
      if (editId) {
        await academicsService.updateAccessGroup(editId, payload);
      } else {
        await academicsService.createAccessGroup(payload);
      }
      navigate('/unilms/org/systems/access_groups');
    } catch (err) {
      setSaveError(err?.response?.data?.message || err?.message || 'Could not save the access group.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="view-section active" style={{ paddingBottom: '90px' }}>
        {/* Header with Back button */}
        <div className="view-header" style={{ marginBottom: '16px' }}>
          <div>
            <Link 
              to="/unilms/org/systems/access_groups" 
              style={{ color: 'var(--text-muted)', textDecoration: 'none', fontSize: '13px', marginBottom: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <i className="fa-solid fa-arrow-left"></i> Back to Access Groups
            </Link>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>
              {editId ? `Edit Access Group: ${name || 'Role'}` : 'Create Access Group Settings'}
            </h2>
          </div>
        </div>

        {(loadError || saveError) && (
          <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: 'var(--c-danger-bg)', color: 'var(--c-danger-fg)', fontSize: '13px' }}>
            {saveError || loadError}
          </div>
        )}
        {editingGroup?.isSystem && (
          <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '10px', background: 'var(--c-surface-subtle)', color: 'var(--c-text)', fontSize: '13px', border: '1px solid var(--c-border)' }}>
            This is a standard group: its name stays the same, but you can change its permissions.
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(min(100%, 300px), 1fr) 2.2fr', gap: '18px', alignItems: 'start' }}>
            {/* Left Column: Group Settings */}
            <div style={{ position: 'sticky', top: '90px' }}>
              <div className="card" style={{ background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(124, 58, 237, 0.1)', color: 'var(--c-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', marginBottom: '16px' }}>
                  <i className="fa-solid fa-shield-halved"></i>
                </div>
                <h3 style={{ margin: '0 0 16px 0', fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  Group Definition
                </h3>
                
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontWeight: '600', fontSize: '13px', color: 'var(--c-text-muted)', marginBottom: '6px', display: 'block' }}>
                    Group Name <span style={{ color: 'var(--c-danger-fg)' }}>*</span>
                  </label>
                  <input 
                    type="text" 
                    value={name} 
                    onChange={(e) => setName(e.target.value)} 
                    className="form-control" 
                    required 
                    disabled={Boolean(editingGroup?.isSystem)}
                    title={editingGroup?.isSystem ? 'Standard groups keep their names' : undefined}
                    placeholder="e.g. Examination Cell, Accounts Desk" 
                    style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid var(--c-border)', fontSize: '13.5px', outline: 'none' }}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label style={{ fontWeight: '600', fontSize: '13px', color: 'var(--c-text-muted)', marginBottom: '6px', display: 'block' }}>
                    Description
                  </label>
                  <textarea 
                    rows="3" 
                    value={description} 
                    onChange={(e) => setDescription(e.target.value)} 
                    className="form-control" 
                    placeholder="Briefly describe what members of this group are permitted to do."
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1.5px solid var(--c-border)', fontSize: '13px', outline: 'none', resize: 'vertical' }}
                  ></textarea>
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label style={{ fontWeight: '600', fontSize: '13px', color: 'var(--c-text-muted)', marginBottom: '6px', display: 'block' }}>
                    <i className="fa-solid fa-clone" style={{ color: 'var(--c-brand)', marginRight: '6px' }}></i> Clone Permissions From
                  </label>
                  <select 
                    onChange={handleClone} 
                    className="form-control"
                    style={{ width: '100%', height: '42px', padding: '0 12px', borderRadius: '8px', border: '1.5px solid var(--c-border)', fontSize: '13px', outline: 'none', backgroundColor: 'var(--c-surface)', cursor: 'pointer' }}
                  >
                    <option value="">-- Start from template --</option>
                    {existingGroups.filter(g => String(g.id) !== String(editId)).map(g => (
                      <option key={g.id} value={g.id}>{g.name} ({(g.permissions || []).length} permissions)</option>
                    ))}
                  </select>
                </div>

                <div style={{ padding: '14px', background: 'var(--c-surface-subtle)', borderRadius: '8px', border: '1px solid var(--c-border)', fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                  <i className="fa-solid fa-circle-info" style={{ color: 'var(--c-brand)', marginRight: '6px' }}></i>
                  Members of this group get every ticked permission within a minute of saving. The server checks these permissions on every action, and menus show only what members may use.
                </div>
              </div>
            </div>

            {/* Right Column: Permissions Matrix */}
            <div>
              <div className="card" style={{ background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color)', borderRadius: '14px', padding: '18px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
                {/* Search & Actions Bar */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '12px' }}>
                  <div>
                    <h3 style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                      Select Module Permissions
                    </h3>
                    <span style={{ fontSize: '13px', color: 'var(--c-brand)', fontWeight: '700' }}>
                      {selectedPerms.size} of {allPermIds.length} Permissions Selected
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button 
                      type="button" 
                      className="btn btn-outline" 
                      onClick={handleSelectAll} 
                      style={{ padding: '7px 14px', fontSize: '12px', fontWeight: '600', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <i className="fa-solid fa-check-double"></i> Select All
                    </button>
                    <button 
                      type="button" 
                      className="btn btn-outline" 
                      onClick={handleClearAll} 
                      style={{ padding: '7px 14px', fontSize: '12px', fontWeight: '600', borderRadius: '8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <i className="fa-solid fa-eraser"></i> Clear
                    </button>
                    <button 
                      type="button" 
                      className="btn btn-outline" 
                      onClick={() => setShowOnlySelected(!showOnlySelected)} 
                      style={{ padding: '7px 14px', fontSize: '12px', fontWeight: '600', borderRadius: '8px', cursor: 'pointer', background: showOnlySelected ? '#F5F3FF' : '#fff', color: showOnlySelected ? '#7C3AED' : '#475569', borderColor: showOnlySelected ? '#7C3AED' : '#CBD5E1' }}
                    >
                      {showOnlySelected ? 'View All' : 'View Only Selected'}
                    </button>
                  </div>
                </div>

                {/* Search bar */}
                <div style={{ position: 'relative', marginBottom: '16px' }}>
                  <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '13px' }}></i>
                  <input 
                    type="text" 
                    value={searchFilter} 
                    onChange={(e) => setSearchFilter(e.target.value)} 
                    placeholder="Search permissions (e.g. attendance, marks, fees, gate passes)..." 
                    className="form-control" 
                    style={{ width: '100%', height: '42px', padding: '0 14px 0 38px', borderRadius: '10px', border: '1.5px solid var(--c-border)', fontSize: '13px', outline: 'none' }}
                  />
                </div>

                {/* Modules Grid */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {permissionModules.map((mod, idx) => {
                    let filteredPerms = mod.permissions.filter(p => !searchFilter || p.label.toLowerCase().includes(searchFilter.toLowerCase()));
                    if (showOnlySelected) {
                      filteredPerms = filteredPerms.filter(p => selectedPerms.has(p.id));
                    }
                    if (filteredPerms.length === 0) return null;

                    const allChecked = mod.permissions.every(p => selectedPerms.has(p.id));

                    return (
                      <div key={idx} style={{ background: 'var(--c-surface-subtle)', borderRadius: '12px', padding: '18px 20px', border: '1px solid var(--c-border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--c-border)', paddingBottom: '10px' }}>
                          <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'var(--c-brand)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px' }}>
                              <i className={`fa-solid ${mod.icon}`}></i>
                            </div>
                            <span>{mod.category}</span>
                          </div>
                          <button 
                            type="button" 
                            onClick={() => toggleCategory(mod.permissions)}
                            style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--c-text-muted)', padding: '3px 10px', cursor: 'pointer' }}
                          >
                            {allChecked ? 'Deselect All' : 'Select All'}
                          </button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
                          {filteredPerms.map((perm) => {
                            const isChecked = selectedPerms.has(perm.id);
                            return (
                              <label 
                                key={perm.id} 
                                style={{ 
                                  display: 'flex', 
                                  alignItems: 'center', 
                                  gap: '10px', 
                                  padding: '10px 14px', 
                                  borderRadius: '8px', 
                                  background: isChecked ? '#F5F3FF' : '#ffffff', 
                                  border: isChecked ? '1.5px solid #7C3AED' : '1px solid #E2E8F0', 
                                  cursor: 'pointer',
                                  transition: 'all 0.15s ease',
                                  userSelect: 'none'
                                }}
                              >
                                <input 
                                  type="checkbox" 
                                  checked={isChecked} 
                                  onChange={() => togglePerm(perm.id)} 
                                  style={{ width: '16px', height: '16px', accentColor: '#7C3AED' }}
                                />
                                <span style={{ fontSize: '13px', fontWeight: isChecked ? '600' : '400', color: isChecked ? '#5B21B6' : 'var(--text-primary)' }}>
                                  {perm.label}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Bottom Bar */}
          <div 
            style={{ 
              position: 'fixed', 
              bottom: 0, 
              left: 'var(--sidebar-width, 260px)', 
              right: 0, 
              background: 'var(--c-surface)', 
              padding: '16px 32px', 
              boxShadow: '0 -4px 16px rgba(0,0,0,0.08)', 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              zIndex: 1000, 
              borderTop: '1px solid var(--border-color)' 
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ background: 'var(--c-brand-tint)', color: 'var(--c-brand)', padding: '6px 14px', borderRadius: '20px', fontWeight: '700', fontSize: '13px', border: '1px solid rgba(124, 58, 237, 0.2)' }}>
                <span>{selectedPerms.size}</span> Selected
              </div>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                {name ? `Configuring: ${name}` : 'New Access Role'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <Link 
                to="/unilms/org/systems/access_groups"
                className="btn btn-outline"
                style={{ padding: '9px 18px', borderRadius: '8px', border: '1px solid var(--c-border)', color: 'var(--c-text)', textDecoration: 'none', fontWeight: '600', fontSize: '13px' }}
              >
                Cancel
              </Link>
              <button 
                type="submit" 
                className="btn btn-primary" 
                disabled={saving || Boolean(loadError)}
                style={{ opacity: saving ? 0.7 : 1, background: 'var(--c-brand)', color: '#fff', border: 'none', padding: '9px 24px', fontSize: '13.5px', fontWeight: '600', borderRadius: '8px', cursor: 'pointer', boxShadow: '0 2px 8px rgba(124, 58, 237, 0.35)' }}
              >
                <i className="fa-solid fa-check" style={{ marginRight: '8px' }}></i> 
                {saving ? 'Saving…' : editId ? 'Save Changes' : 'Create Access Group'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </>
  );
};

export default OrgSystemsAccessGroupForm;