export default function ViewStatus({ kind = 'empty', title, children, retry }) {
  return <div className="card view-status" data-kind={kind}>
    <div role={kind === 'error' ? 'alert' : kind === 'loading' ? 'status' : undefined}>
      <strong>{title}</strong>
      {children && <p className="muted small">{children}</p>}
    </div>
    {retry && <button className="btn-ghost sm" type="button" onClick={retry}>Try again</button>}
  </div>
}
