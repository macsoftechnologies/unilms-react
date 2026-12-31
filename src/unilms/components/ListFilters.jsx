import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import apiClient from '../services/api';
import IndianDateInput from './IndianDateInput';
import { notify } from '../utils/notify';

/**
 * Download an array of row objects as a client-side XLSX file.
 */
export function downloadRowsAsExcel(rows = [], fallbackFilename = 'export.xlsx') {
  const filename = fallbackFilename.endsWith('.xlsx') ? fallbackFilename : `${fallbackFilename}.xlsx`;
  const ws = XLSX.utils.json_to_sheet(Array.isArray(rows) ? rows : []);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, filename);
}

/**
 * Download an XLSX/CSV export from a backend /export endpoint using the authenticated apiClient.
 */
export async function downloadTableExport(endpoint, params = {}, fallbackFilename = 'export.xlsx') {
  const cleanParams = {};
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
      cleanParams[k] = v;
    }
  });
  const res = await apiClient.get(endpoint, { params: cleanParams, responseType: 'blob' });
  if (String(res.headers?.['x-export-truncated'] || '').toLowerCase() === 'true') {
    const limit = res.headers?.['x-export-limit'] || '50,000';
    notify(`Showing first ${Number(limit).toLocaleString('en-IN')} rows; please apply filters to export all matching records.`, 'warning', 7000);
  }
  const disposition = res.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement('a');
  a.href = blobUrl;
  a.setAttribute('download', filename);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(blobUrl);
}

/**
 * Shared filter bar for list pages:
 * - 300ms debounced search input
 * - Dependent Department -> Program -> Batch -> Section dropdowns (clearing parent clears children)
 * - Semester dropdown
 * - Status chips with optional server counts
 * - Date range (DD/MM/YYYY)
 * - Clear filters + Export (XLSX / CSV)
 */
const ModernListFilters = ({
  filters = {},
  onFilterChange,
  onFiltersChange,
  onReset,
  searchPlaceholder = 'Search...',
  departments,
  programs,
  cohorts,
  sections,
  showSemester = false,
  semesters = [1, 2, 3, 4, 5, 6, 7, 8],
  statusOptions,
  counts,
  showDateRange = false,
  onExport,
  exporting = false,
  extra,
  className = '',
}) => {
  const [localSearch, setLocalSearch] = useState(filters.search || '');

  useEffect(() => {
    setLocalSearch(filters.search || '');
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if ((filters.search || '') !== localSearch) {
        if (onFiltersChange) {
          onFiltersChange({ search: localSearch });
        } else if (onFilterChange) {
          onFilterChange('search', localSearch);
        }
      }
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localSearch]);

  const patchFilters = (patch) => {
    if (onFiltersChange) {
      onFiltersChange(patch);
    } else if (onFilterChange) {
      Object.entries(patch).forEach(([k, v]) => onFilterChange(k, v));
    }
  };

  const filteredPrograms = Array.isArray(programs)
    ? (filters.departmentId && filters.departmentId !== 'ALL'
        ? programs.filter((p) => (p.departmentId || p.department_id) === filters.departmentId)
        : programs)
    : null;

  const filteredCohorts = Array.isArray(cohorts)
    ? (filters.programId && filters.programId !== 'ALL'
        ? cohorts.filter((c) => (c.programId || c.program_id) === filters.programId)
        : cohorts)
    : null;

  const filteredSections = Array.isArray(sections)
    ? (filters.cohortId && filters.cohortId !== 'ALL'
        ? sections.filter((s) => (s.cohortId || s.cohort_id) === filters.cohortId)
        : sections)
    : null;

  const hasActiveFilters = Object.entries(filters || {}).some(
    ([, v]) => v !== undefined && v !== null && v !== '' && v !== 'ALL',
  );

  const normalizedStatuses = Array.isArray(statusOptions)
    ? statusOptions.map((opt) =>
        typeof opt === 'string' ? { value: opt, label: opt === 'ALL' ? 'All' : opt } : opt,
      )
    : null;

  const totalCount = counts
    ? Object.values(counts).reduce((sum, n) => sum + Number(n || 0), 0)
    : null;

  return (
    <div
      className={`list-filters-bar ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px 14px',
        background: 'var(--bg-surface, #ffffff)',
        border: '1px solid var(--border-color, var(--c-border))',
        borderRadius: '10px',
        marginBottom: '14px',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '200px' }}>
          <i
            className="fa-solid fa-magnifying-glass"
            style={{
              position: 'absolute',
              left: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--c-text-muted)',
              fontSize: '13px',
              pointerEvents: 'none',
            }}
          ></i>
          <input
            type="text"
            className="form-control"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            style={{ paddingLeft: '32px', paddingRight: localSearch ? '28px' : '10px', height: '36px' }}
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => setLocalSearch('')}
              aria-label="Clear search"
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--c-text-muted)',
                padding: '2px',
              }}
            >
              <i className="fa-solid fa-xmark" style={{ fontSize: '12px' }}></i>
            </button>
          )}
        </div>

        {Array.isArray(departments) && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px', height: '36px' }}
            value={filters.departmentId || 'ALL'}
            onChange={(e) =>
              patchFilters({
                departmentId: e.target.value,
                programId: 'ALL',
                cohortId: 'ALL',
                sectionId: 'ALL',
              })
            }
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}

        {Array.isArray(filteredPrograms) && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '160px', height: '36px' }}
            value={filters.programId || 'ALL'}
            onChange={(e) =>
              patchFilters({
                programId: e.target.value,
                cohortId: 'ALL',
                sectionId: 'ALL',
              })
            }
          >
            <option value="ALL">All Programs</option>
            {filteredPrograms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code ? `${p.code} — ${p.name}` : p.name}
              </option>
            ))}
          </select>
        )}

        {Array.isArray(filteredCohorts) && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px', height: '36px' }}
            value={filters.cohortId || 'ALL'}
            onChange={(e) =>
              patchFilters({
                cohortId: e.target.value,
                sectionId: 'ALL',
              })
            }
          >
            <option value="ALL">All Batches</option>
            {filteredCohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        {Array.isArray(filteredSections) && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '130px', height: '36px' }}
            value={filters.sectionId || 'ALL'}
            onChange={(e) => patchFilters({ sectionId: e.target.value })}
          >
            <option value="ALL">All Sections</option>
            {filteredSections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}

        {showSemester && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '125px', height: '36px' }}
            value={filters.semester || 'ALL'}
            onChange={(e) => patchFilters({ semester: e.target.value })}
          >
            <option value="ALL">All Semesters</option>
            {semesters.map((sem) => (
              <option key={sem} value={String(sem)}>
                Semester {sem}
              </option>
            ))}
          </select>
        )}

        {showDateRange && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <div style={{ width: '165px' }}>
              <IndianDateInput
                value={filters.from || ''}
                onChange={(val) => patchFilters({ from: val })}
                placeholder="From DD/MM/YYYY"
                style={{ height: '36px' }}
              />
            </div>
            <span style={{ color: 'var(--c-text-muted)', fontSize: '12px' }}>to</span>
            <div style={{ width: '150px' }}>
              <IndianDateInput
                value={filters.to || ''}
                onChange={(val) => patchFilters({ to: val })}
                placeholder="To DD/MM/YYYY"
                style={{ height: '36px' }}
              />
            </div>
          </div>
        )}

        {extra}

        {hasActiveFilters && onReset && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setLocalSearch('');
              onReset();
            }}
            style={{ height: '36px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <i className="fa-solid fa-xmark" style={{ fontSize: '12px' }}></i> Clear
          </button>
        )}

        {onExport && (
          <div style={{ display: 'inline-flex', gap: '4px', marginLeft: 'auto' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={exporting}
              onClick={() => onExport('xlsx')}
              style={{ height: '36px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <i className="fa-solid fa-download" style={{ fontSize: '12px' }}></i> {exporting ? 'Exporting...' : 'Export Excel'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={exporting}
              onClick={() => onExport('csv')}
              style={{ height: '36px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              CSV
            </button>
          </div>
        )}
      </div>

      {normalizedStatuses && normalizedStatuses.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          {normalizedStatuses.map((opt) => {
            const currentVal = filters.status || 'ALL';
            const isActive = String(currentVal).toLowerCase() === String(opt.value).toLowerCase();
            const countVal =
              opt.value === 'ALL'
                ? totalCount
                : counts
                  ? counts[opt.value] ??
                    Object.entries(counts).find(
                      ([k]) => k.toLowerCase() === String(opt.value).toLowerCase(),
                    )?.[1] ??
                    0
                  : null;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => patchFilters({ status: opt.value })}
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: isActive ? 600 : 500,
                  border: isActive ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                  background: isActive ? '#eef2ff' : '#f8fafc',
                  color: isActive ? '#4338ca' : '#475569',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <span>{opt.label}</span>
                {countVal !== null && countVal !== undefined && (
                  <span
                    style={{
                      fontSize: '12px',
                      padding: '0 6px',
                      borderRadius: '999px',
                      background: isActive ? '#4f46e5' : '#e2e8f0',
                      color: isActive ? '#ffffff' : '#334155',
                    }}
                  >
                    {countVal}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * Older prop style used by some list pages (hostel, library, placements, internships):
 * search / onSearchChange, statusChips / activeStatus / onStatusChange, extraFilters.
 */
const LegacyListFilters = ({
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  statusChips = [],
  activeStatus,
  onStatusChange,
  extraFilters = [],
  onReset,
  onExport,
  exporting = false,
  exportWarning,
  isTruncated,
  total,
  className = '',
}) => {
  const [localSearch, setLocalSearch] = useState(search || '');

  useEffect(() => {
    setLocalSearch(search || '');
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if ((search || '') !== localSearch && onSearchChange) onSearchChange(localSearch);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localSearch]);

  const firstChip = statusChips[0]?.value;
  const hasActive =
    Boolean(localSearch) ||
    (activeStatus !== undefined && activeStatus !== firstChip) ||
    extraFilters.some((f) => f.value !== undefined && f.value !== (f.options?.[0]?.value));

  return (
    <div
      className={`list-filters-bar ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '12px 14px',
        background: 'var(--bg-surface, #ffffff)',
        border: '1px solid var(--border-color, var(--c-border))',
        borderRadius: '10px',
        marginBottom: '14px',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '200px' }}>
          <i
            className="fa-solid fa-magnifying-glass"
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--c-text-muted)', fontSize: '13px', pointerEvents: 'none' }}
          ></i>
          <input
            type="text"
            className="form-control"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            style={{ paddingLeft: '32px', height: '36px' }}
          />
        </div>

        {extraFilters.map((f) => (
          <select
            key={f.key}
            className="form-control"
            aria-label={f.label}
            title={f.label}
            style={{ width: 'auto', minWidth: '150px', height: '36px' }}
            value={f.value ?? ''}
            onChange={(e) => f.onChange && f.onChange(e.target.value)}
          >
            {(f.options || []).map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        ))}

        {hasActive && onReset && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setLocalSearch('');
              onReset();
            }}
            style={{ height: '36px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <i className="fa-solid fa-xmark" style={{ fontSize: '12px' }}></i> Clear
          </button>
        )}

        {onExport && (
          <div style={{ display: 'inline-flex', gap: '4px', marginLeft: 'auto' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={exporting}
              onClick={() => onExport('xlsx')}
              style={{ height: '36px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <i className="fa-solid fa-download" style={{ fontSize: '12px' }}></i> {exporting ? 'Exporting...' : 'Export Excel'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={exporting}
              onClick={() => onExport('csv')}
              style={{ height: '36px' }}
            >
              CSV
            </button>
          </div>
        )}
      </div>

      {statusChips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          {statusChips.map((opt) => {
            const isActive = String(activeStatus ?? firstChip).toLowerCase() === String(opt.value).toLowerCase();
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onStatusChange && onStatusChange(opt.value)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: isActive ? 600 : 500,
                  border: isActive ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                  background: isActive ? '#eef2ff' : '#f8fafc',
                  color: isActive ? '#4338ca' : '#475569',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <span>{opt.label}</span>
                {opt.count !== null && opt.count !== undefined && (
                  <span style={{ fontSize: '12px', padding: '0 6px', borderRadius: '999px', background: isActive ? '#4f46e5' : '#e2e8f0', color: isActive ? '#ffffff' : '#334155' }}>
                    {opt.count}
                  </span>
                )}
              </button>
            );
          })}
          {typeof total === 'number' && (
            <span style={{ marginLeft: 'auto', fontSize: '12px', color: 'var(--c-text-muted)' }}>
              {total.toLocaleString('en-IN')} record{total === 1 ? '' : 's'}
            </span>
          )}
        </div>
      )}

      {(exportWarning || isTruncated) && (
        <div style={{ fontSize: '12px', color: 'var(--c-warning-fg)' }}>
          {exportWarning || 'Only part of the list is shown. Use the filters to narrow it down.'}
        </div>
      )}
    </div>
  );
};

const ListFilters = (props) =>
  props.onSearchChange || props.statusChips || props.extraFilters ? (
    <LegacyListFilters {...props} />
  ) : (
    <ModernListFilters {...props} />
  );

export default ListFilters;
