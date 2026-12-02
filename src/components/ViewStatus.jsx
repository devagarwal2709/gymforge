export default function ViewStatus({ kind = 'empty', title, children, retry }) {
  return <div className="card view-status" data-kind={kind}>
    <div className="view-status-copy" role={kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined}>
      <span aria-hidden="true" className="view-status-mark">{kind === 'error' ? '!' : kind === 'loading' ? '…' : '–'}</span>
      <div><strong>{title}</strong>{children && <p className="muted small">{children}</p>}</div>
    </div>
    {retry && <button className="btn-ghost sm" type="button" onClick={retry}>Try again</button>}
  </div>
}
