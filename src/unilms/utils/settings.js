/**
 * Reads the value of a college setting from GET /tenants/settings/:key.
 *
 * The API client already unwraps the response envelope, so the result is the stored value
 * itself. Pages that save `{ value: x }` get back `{ value: x }`; pages that save x directly
 * get back x. This returns x in both cases (and null when nothing is saved yet).
 */
export const settingValue = (res) => {
  if (res === null || res === undefined) return null;
  if (typeof res === 'object' && !Array.isArray(res)) {
    if ('value' in res && Object.keys(res).length === 1) return res.value;
    if (res.data && typeof res.data === 'object' && !Array.isArray(res.data) && 'value' in res.data) {
      return res.data.value;
    }
  }
  return res;
};

export default settingValue;
