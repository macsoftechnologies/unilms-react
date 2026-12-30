const getBase = () => {
  const raw = import.meta.env.BASE_URL || '/';
  return raw.replace(/\/+$/, '');
};

export const appPath = (path = '') => {
  const norm = path.startsWith('/') ? path : `/${path}`;
  return `${getBase()}${norm}`;
};

export const appUrl = (path = '') => {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${appPath(path)}`;
};
