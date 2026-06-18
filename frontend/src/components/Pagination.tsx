export default function Pagination({ page, totalPages, onPageChange }) {
  const pages = [];
  const maxVisible = 7;
  let start = Math.max(1, page - Math.floor(maxVisible / 2));
  let end = Math.min(totalPages, start + maxVisible - 1);
  if (end - start + 1 < maxVisible) {
    start = Math.max(1, end - maxVisible + 1);
  }
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  const btnBase = {
    padding: '6px 12px',
    border: '1px solid #d1d5db',
    backgroundColor: '#fff',
    color: '#374151',
    cursor: 'pointer',
    fontSize: '14px',
    minWidth: '36px',
    textAlign: 'center' as const,
  };

  const btnActive = {
    ...btnBase,
    backgroundColor: '#2563eb',
    color: '#fff',
    borderColor: '#2563eb',
  };

  const btnDisabled = {
    ...btnBase,
    opacity: 0.5,
    cursor: 'not-allowed',
  };

  return (
    <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', marginTop: '16px' }}>
      <button
        style={page <= 1 ? btnDisabled : btnBase}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >上一页</button>
      {pages.map(p => (
        <button
          key={p}
          style={p === page ? btnActive : btnBase}
          onClick={() => onPageChange(p)}
        >{p}</button>
      ))}
      <button
        style={page >= totalPages ? btnDisabled : btnBase}
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >下一页</button>
    </div>
  );
}
