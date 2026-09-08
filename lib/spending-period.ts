/** Resolve bookmarkable month/year filters using calendar boundaries, without a database. */
export function spendingPeriod(query: { month?: string; year?: string }, months: string[], now = new Date()) {
  if (query.year && /^[1-9]\d{3}$/.test(query.year)) {
    return {
      mode: 'year' as const, value: query.year, label: query.year,
      range: { from: `${query.year}-01-01`, to: `${query.year}-12-31` },
    };
  }
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = query.month && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(query.month)
    ? query.month : (months[0] ?? current);
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    mode: 'month' as const, value: month,
    label: new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    range: { from: `${month}-01`, to: `${month}-${lastDay}` },
  };
}
