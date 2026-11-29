'use strict';
const workflow = (() => {
  const nextStatus = { booked:'accepted', accepted:'repair', repair:'ready', ready:'completed' };
  const active = row => !['cancelled', 'completed'].includes(row.status);
  const available = (rows, candidate) => !rows.some(row => active(row) &&
    row.day === candidate.day && row.branch === candidate.branch &&
    (row.master === candidate.master || row.post === candidate.post) &&
    row.start < candidate.start + candidate.minutes && candidate.start < row.start + row.minutes);
  const advance = row => row.status === 'repair' && row.extras.some(extra => extra.decision === 'pending')
    ? null : nextStatus[row.status] || null;
  const total = row => row.price + row.extras.reduce((sum, extra) => sum + (extra.decision === 'approved' ? extra.price : 0), 0);
  function deduct(part, amount) {
    if (!Number.isInteger(amount) || amount < 1 || amount > part.count) return false;
    part.count -= amount;
    return true;
  }
  return { active, available, advance, total, deduct };
})();
if (typeof module !== 'undefined') module.exports = workflow;
