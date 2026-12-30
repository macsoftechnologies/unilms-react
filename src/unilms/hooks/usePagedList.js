import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const RESERVED_KEYS = new Set(['page', 'pageSize', 'sort']);

/**
 * Shared hook for server-side paged, sorted, and filtered lists.
 * Syncs { page, pageSize, sort, ...filters } with URL query parameters by default.
 * Backward-compatible: if the API returns a plain array, slices client-side seamlessly.
 */
/**
 * Accepts either usePagedList({ fetcher, ...options }) or the older call style
 * usePagedList(fetcher, { defaultPageSize, defaultSortBy, defaultSortOrder, initialFilters }).
 */
function normaliseOptions(arg1, arg2) {
  if (typeof arg1 === 'function') {
    const o = arg2 || {};
    const sortBy = o.defaultSortBy || '';
    const sortOrder = String(o.defaultSortOrder || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';
    return {
      ...o,
      fetcher: arg1,
      defaultSort: o.defaultSort ?? (sortBy ? `${sortBy}:${sortOrder}` : ''),
      defaultFilters: o.defaultFilters ?? o.initialFilters ?? {},
    };
  }
  return arg1 || {};
}

export function usePagedList(arg1, arg2) {
  const {
    fetcher,
    defaultPageSize = 25,
    defaultSort = '',
    defaultFilters = {},
    withCounts = false,
    syncUrl = true,
    autoLoad = true,
  } = normaliseOptions(arg1, arg2);
  const [searchParams, setSearchParams] = useSearchParams();
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const defaultFiltersKey = useMemo(() => JSON.stringify(defaultFilters || {}), [defaultFilters]);

  const readStateFromUrl = useCallback(() => {
    if (!syncUrl) return null;
    const urlPage = Number(searchParams.get('page'));
    const urlSize = Number(searchParams.get('pageSize'));
    const urlSort = searchParams.get('sort') || defaultSort;
    const filters = { ...(defaultFilters || {}) };
    searchParams.forEach((value, key) => {
      if (!RESERVED_KEYS.has(key) && value !== '') {
        filters[key] = value;
      }
    });
    return {
      page: Number.isFinite(urlPage) && urlPage >= 1 ? urlPage : 1,
      pageSize: Number.isFinite(urlSize) && urlSize >= 1 ? urlSize : defaultPageSize,
      sort: urlSort,
      filters,
    };
  }, [syncUrl, searchParams, defaultPageSize, defaultSort, defaultFiltersKey]);

  const initial = useMemo(() => {
    const fromUrl = readStateFromUrl();
    if (fromUrl) return fromUrl;
    return {
      page: 1,
      pageSize: defaultPageSize,
      sort: defaultSort,
      filters: { ...(defaultFilters || {}) },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [page, setPageState] = useState(initial.page);
  const [pageSize, setPageSizeState] = useState(initial.pageSize);
  const [sort, setSortState] = useState(initial.sort);
  const [filters, setFiltersState] = useState(initial.filters);
  // Latest filters, so setters can update the URL outside a state updater (updating the
  // router while React renders logs 'Cannot update a component (BrowserRouter)').
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState(null);
  const [loading, setLoading] = useState(Boolean(autoLoad));
  const [error, setError] = useState('');
  const reqIdRef = useRef(0);
  const searchParamsKey = searchParams.toString();

  // Keep state in sync when browser Back/Forward changes the URL
  useEffect(() => {
    if (!syncUrl) return;
    const fromUrl = readStateFromUrl();
    if (!fromUrl) return;
    setPageState((prev) => (prev === fromUrl.page ? prev : fromUrl.page));
    setPageSizeState((prev) => (prev === fromUrl.pageSize ? prev : fromUrl.pageSize));
    setSortState((prev) => (prev === fromUrl.sort ? prev : fromUrl.sort));
    setFiltersState((prev) =>
      JSON.stringify(prev) === JSON.stringify(fromUrl.filters) ? prev : fromUrl.filters,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsKey, syncUrl]);

  const writeUrl = useCallback(
    (nextPage, nextSize, nextSort, nextFilters) => {
      if (!syncUrl) return;
      const params = new URLSearchParams();
      if (nextPage > 1) params.set('page', String(nextPage));
      if (nextSize !== defaultPageSize) params.set('pageSize', String(nextSize));
      if (nextSort && nextSort !== defaultSort) params.set('sort', nextSort);
      Object.entries(nextFilters || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
          params.set(k, String(v));
        }
      });
      setSearchParams(params, { replace: true });
    },
    [syncUrl, defaultPageSize, defaultSort, setSearchParams],
  );

  const load = useCallback(
    async (override) => {
      const targetPage = override?.page ?? page;
      const targetSize = override?.pageSize ?? pageSize;
      const targetSort = override?.sort ?? sort;
      const targetFilters = override?.filters ?? filters;

      const reqId = ++reqIdRef.current;
      setLoading(true);
      setError('');

      try {
        const cleanParams = { page: targetPage, pageSize: targetSize };
        if (targetSort) cleanParams.sort = targetSort;
        if (withCounts) cleanParams.withCounts = 'status';
        Object.entries(targetFilters || {}).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
            cleanParams[k] = v;
          }
        });

        const res = await fetcherRef.current(cleanParams);
        if (reqId !== reqIdRef.current) return;

        if (Array.isArray(res)) {
          setTotal(res.length);
          const start = (targetPage - 1) * targetSize;
          setItems(res.slice(start, start + targetSize));
          setCounts(null);
        } else if (res && Array.isArray(res.items)) {
          setItems(res.items);
          setTotal(Number(res.total ?? res.items.length));
          setCounts(res.counts || null);
        } else {
          setItems([]);
          setTotal(0);
          setCounts(null);
        }
      } catch (err) {
        if (reqId !== reqIdRef.current) return;
        setError(err?.response?.data?.message || err?.message || 'Failed to load records.');
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [page, pageSize, sort, filters, withCounts],
  );

  useEffect(() => {
    if (autoLoad) {
      load();
    }
  }, [autoLoad, load]);

  const setPage = useCallback(
    (nextPage) => {
      const safe = Math.max(1, Number(nextPage) || 1);
      setPageState(safe);
      writeUrl(safe, pageSize, sort, filters);
    },
    [pageSize, sort, filters, writeUrl],
  );

  const setPageSize = useCallback(
    (nextSize) => {
      const safe = Math.max(1, Number(nextSize) || defaultPageSize);
      setPageSizeState(safe);
      setPageState(1);
      writeUrl(1, safe, sort, filters);
    },
    [defaultPageSize, sort, filters, writeUrl],
  );

  const setSort = useCallback(
    (nextSort) => {
      setSortState(nextSort);
      setPageState(1);
      writeUrl(1, pageSize, nextSort, filters);
    },
    [pageSize, filters, writeUrl],
  );

  const setFilter = useCallback(
    (key, value) => {
      const next = { ...filtersRef.current, [key]: value };
      filtersRef.current = next;
      setFiltersState(next);
      setPageState(1);
      writeUrl(1, pageSize, sort, next);
    },
    [pageSize, sort, writeUrl],
  );

  const setFilters = useCallback(
    (patch) => {
      const prev = filtersRef.current;
      const next = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      filtersRef.current = next;
      setFiltersState(next);
      setPageState(1);
      writeUrl(1, pageSize, sort, next);
    },
    [pageSize, sort, writeUrl],
  );

  const resetFilters = useCallback(() => {
    const next = { ...(defaultFilters || {}) };
    setFiltersState(next);
    setPageState(1);
    setSortState(defaultSort);
    writeUrl(1, pageSize, defaultSort, next);
  }, [defaultFilters, defaultSort, pageSize, writeUrl]);

  return {
    items,
    total,
    page,
    pageSize,
    sort,
    filters,
    counts,
    loading,
    error,
    setPage,
    setPageSize,
    setSort,
    setFilter,
    setFilters,
    resetFilters,
    reload: load,
    // Aliases used by older list pages
    refresh: load,
    search: filters?.search || '',
    setSearch: (value) => setFilter('search', value),
    isTruncated: false,
  };
}

export default usePagedList;
