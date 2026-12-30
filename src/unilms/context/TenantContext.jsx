import React, { createContext, useContext, useState, useEffect } from 'react';
import apiClient, { getActiveTenantIdentifier } from '../services/api';

export const DEFAULT_TENANTS = [
  {
    id: '',
    code: '',
    name: 'UniLMS Institution Portal',
    tagline: 'Multi-Tenant Unified Cloud Campus',
    domain: '',
    plan: 'Standard',
    // Placeholder until the signed-in college loads: no plan modules are assumed.
    cms_enabled: false,
    lms_enabled: false,
    obe_enabled: false,
    lms_features: {},
    branding: {
      primaryColor: '#7C3AED',
      primaryHover: '#6D28D9',
      primaryLight: '#F3E8FF',
      accentColor: '#06B6D4',
      logoUrl: '',
      sidebarTheme: 'purple',
    },
  },
];

const TenantContext = createContext(null);

export const TenantProvider = ({ children }) => {
  const [tenantList, setTenantList] = useState(DEFAULT_TENANTS);
  const [currentTenant, setCurrentTenant] = useState(DEFAULT_TENANTS[0]);

  // Load only the college this browser is signed in to (by its code). The public lookup
  // never lists every college.
  useEffect(() => {
    async function fetchActiveTenant() {
      const activeCode = getActiveTenantIdentifier();
      if (!activeCode) return;
      try {
        const res = await apiClient.get('/tenants/lookup', { params: { q: activeCode } });
        const list = Array.isArray(res) ? res : res?.data || [];
        const matched = list.find((t) => String(t.code).toUpperCase() === String(activeCode).toUpperCase());
        if (matched) {
          setTenantList([matched]);
          setCurrentTenant(matched);
        }
      } catch (e) {
        console.warn('Tenant lookup failed:', e.message);
      }
    }
    fetchActiveTenant();
  }, []);

  // Dynamic CSS variables & page title injection
  useEffect(() => {
    if (!currentTenant) return;

    // Only a real college is remembered; the placeholder must not wipe a stored code.
    if (currentTenant.code) {
      localStorage.setItem('unilms_tenant_code', currentTenant.code);
      localStorage.setItem('active_org_code', currentTenant.code);
      localStorage.setItem('unilms_active_tenant_id', currentTenant.id);
      // Printed documents (visitor pass, hall ticket) read the college name from here.
      if (currentTenant.name) localStorage.setItem('unilms_tenant_name', currentTenant.name);
    }

    const branding = currentTenant.branding || {};
    const root = document.documentElement;

    const primaryColor = branding.primaryColor || currentTenant.primaryColor || '#7C3AED';
    const primaryHover = branding.primaryHover || currentTenant.primaryHover || '#6D28D9';

    root.style.setProperty('--primary', primaryColor);
    root.style.setProperty('--primary-color', primaryColor);
    root.style.setProperty('--primary-hover', primaryHover);

    document.title = `${currentTenant.name} — UniLMS Platform`;
  }, [currentTenant]);

  const selectTenantByCode = async (code) => {
    const wanted = String(code || '').trim().toUpperCase();
    if (wanted.length < 2) return null;
    const known = tenantList.find((t) => String(t.code).toUpperCase() === wanted);
    if (known) {
      setCurrentTenant(known);
      return known;
    }
    try {
      const res = await apiClient.get('/tenants/lookup', { params: { q: wanted } });
      const list = Array.isArray(res) ? res : res?.data || [];
      const target = list.find((t) => String(t.code).toUpperCase() === wanted);
      if (target) {
        setTenantList((prev) => [target, ...prev.filter((t) => t.code)]);
        setCurrentTenant(target);
        return target;
      }
    } catch {
      /* ignore */
    }
    return null;
  };

  const registerNewTenant = (newTenantData) => {
    setTenantList((prev) => [newTenantData, ...prev]);
    setCurrentTenant(newTenantData);
  };

  const updateCurrentTenant = (patch) => {
    setCurrentTenant((prev) => (prev ? { ...prev, ...patch } : prev));
    setTenantList((prev) =>
      prev.map((t) => (t.id === currentTenant?.id || t.code === currentTenant?.code ? { ...t, ...patch } : t)),
    );
  };

  return (
    <TenantContext.Provider
      value={{
        tenant: currentTenant,
        currentTenant,
        allTenants: tenantList,
        selectTenantByCode,
        registerNewTenant,
        updateCurrentTenant,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (!context) {
    throw new Error('useTenant must be used within a TenantProvider');
  }
  return context;
};

