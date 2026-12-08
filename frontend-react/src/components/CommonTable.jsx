import FilterDropdown from './FilterDropdown';

const PAGE_SIZES = [5, 10, 20, 50];

/**
 * Single reusable CommonTable component used across all modules.
 * Manages search toolbar, filter popover, active filter chips,
 * column sorting (asc/desc), loading/empty states, and full pagination.
 */
export default function CommonTable({
  columns = [],
  data = [],
  loading = false,
  loadingText = 'Loading records...',
  error = '',
  showToolbar = true,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  filterContent = null,
  activeFilterCount = 0,
  onResetFilters,
  activeChips = null,
  sortBy = '',
  sortDir = 'asc',
  onSortChange,
  showPagination = true,
  pagination = null,
  onPageChange,
  onPerPageChange,
  emptyIcon = 'bi-inbox',
  emptyTitle = 'No records found',
  emptySubtitle = 'Try adjusting your search or filter criteria.',
}) {
  const handleSort = (col) => {
    if (!col.sortable || !onSortChange) return;
    const key = col.sortKey || col.key;
    const nextDir = sortBy === key ? (sortDir === 'asc' ? 'desc' : 'asc') : 'asc';
    onSortChange({ sortBy: key, sortDir: nextDir });
  };

  const getSortIcon = (col) => {
    const key = col.sortKey || col.key;
    if (sortBy !== key) return 'bi-arrow-down-up text-muted opacity-50';
    return sortDir === 'asc' ? 'bi-sort-up text-primary' : 'bi-sort-down text-primary';
  };

  const getPages = () => {
    if (!pagination) return [];
    const start = Math.max(1, pagination.page - 2);
    const end = Math.min(pagination.total_pages, pagination.page + 2);
    const list = [];
    for (let i = start; i <= end; i += 1) list.push(i);
    return list;
  };

  const startItem =
    pagination && pagination.total > 0 ? (pagination.page - 1) * pagination.per_page + 1 : 0;
  const endItem = pagination
    ? Math.min(pagination.page * pagination.per_page, pagination.total)
    : 0;

  return (
    <>
      {error && (
        <div className="alert alert-danger small py-2 mb-3 d-flex align-items-center gap-2">
          <i className="bi bi-exclamation-triangle-fill" />
          <span>{error}</span>
        </div>
      )}

      <div className="odms-surface">
        {showToolbar && (
          <div className="odms-toolbar">
            <div className="d-flex flex-wrap align-items-center gap-2 flex-grow-1">
              {onSearchChange && (
                <div className="odms-search-wrap">
                  <i className="bi bi-search" />
                  <input
                    type="text"
                    className="form-control odms-search-input"
                    value={searchValue}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                  />
                  {searchValue && (
                    <button
                      type="button"
                      className="odms-search-clear"
                      onClick={() => onSearchChange('')}
                      aria-label="Clear search"
                    >
                      <i className="bi bi-x-lg" />
                    </button>
                  )}
                </div>
              )}
              {activeChips}
            </div>

            {filterContent && (
              <FilterDropdown activeCount={activeFilterCount} onReset={onResetFilters}>
                {filterContent}
              </FilterDropdown>
            )}
          </div>
        )}

        {loading && (
          <div className="text-center py-5">
            <div className="spinner-border text-primary spinner-border-sm me-2" />
            <span className="small text-muted">{loadingText}</span>
          </div>
        )}

        {!loading && data.length === 0 && (
          <div className="text-center py-5 px-3">
            <div
              className="d-inline-flex align-items-center justify-content-center rounded-circle bg-primary bg-opacity-10 text-primary mb-3"
              style={{ width: 52, height: 52 }}
            >
              <i className={`bi ${emptyIcon} fs-4`} />
            </div>
            <h6 className="fw-semibold mb-1">{emptyTitle}</h6>
            <p className="text-muted small mb-0">{emptySubtitle}</p>
          </div>
        )}

        {!loading && data.length > 0 && (
          <div className="table-responsive">
            <table className="table odms-table align-middle">
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      style={col.width ? { width: col.width } : undefined}
                      className={[
                        col.sortable ? 'odms-sortable-th' : '',
                        col.align === 'right'
                          ? 'text-end'
                          : col.align === 'center'
                            ? 'text-center'
                            : '',
                        col.headerClass || '',
                      ].join(' ')}
                      onClick={() => handleSort(col)}
                    >
                      <span>{col.label}</span>
                      {col.sortable && <i className={`bi ms-1 ${getSortIcon(col)}`} />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((row, idx) => (
                  <tr key={row.id ?? idx}>
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={[
                          col.align === 'right'
                            ? 'text-end'
                            : col.align === 'center'
                              ? 'text-center'
                              : '',
                          col.cellClass || '',
                        ].join(' ')}
                      >
                        {col.render
                          ? col.render(row, idx)
                          : row[col.key] !== null &&
                              row[col.key] !== undefined &&
                              row[col.key] !== ''
                            ? row[col.key]
                            : '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showPagination && !loading && pagination && pagination.total > 0 && (
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 border-top bg-light bg-opacity-50 rounded-bottom">
            <div
              className="d-flex flex-wrap align-items-center gap-3 text-muted"
              style={{ fontSize: '0.78rem' }}
            >
              <div>
                Showing <strong className="text-dark">{startItem}</strong>&ndash;
                <strong className="text-dark">{endItem}</strong> of{' '}
                <strong className="text-dark">{pagination.total}</strong>
              </div>
              <div className="d-flex align-items-center gap-1">
                <span>Rows:</span>
                <select
                  className="form-select form-select-sm py-0 ps-2 pe-4"
                  style={{ width: 'auto', height: 28, fontSize: '0.78rem' }}
                  value={pagination.per_page}
                  onChange={(e) => onPerPageChange?.(Number(e.target.value))}
                  aria-label="Rows per page"
                >
                  {PAGE_SIZES.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <nav aria-label="Table pagination">
              <ul className="pagination pagination-sm mb-0 gap-1">
                <li className={`page-item ${pagination.page <= 1 ? 'disabled' : ''}`}>
                  <button
                    type="button"
                    className="page-link rounded-2"
                    title="First page"
                    disabled={pagination.page <= 1}
                    onClick={() => onPageChange?.(1)}
                  >
                    <i className="bi bi-chevron-double-left" />
                  </button>
                </li>
                <li className={`page-item ${!pagination.has_prev ? 'disabled' : ''}`}>
                  <button
                    type="button"
                    className="page-link rounded-2"
                    title="Previous page"
                    disabled={!pagination.has_prev}
                    onClick={() => onPageChange?.(pagination.page - 1)}
                  >
                    <i className="bi bi-chevron-left" />
                  </button>
                </li>
                {getPages().map((p) => (
                  <li key={p} className={`page-item ${p === pagination.page ? 'active' : ''}`}>
                    <button
                      type="button"
                      className="page-link rounded-2 fw-medium"
                      onClick={() => onPageChange?.(p)}
                    >
                      {p}
                    </button>
                  </li>
                ))}
                <li className={`page-item ${!pagination.has_next ? 'disabled' : ''}`}>
                  <button
                    type="button"
                    className="page-link rounded-2"
                    title="Next page"
                    disabled={!pagination.has_next}
                    onClick={() => onPageChange?.(pagination.page + 1)}
                  >
                    <i className="bi bi-chevron-right" />
                  </button>
                </li>
                <li
                  className={`page-item ${
                    pagination.page >= pagination.total_pages ? 'disabled' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="page-link rounded-2"
                    title="Last page"
                    disabled={pagination.page >= pagination.total_pages}
                    onClick={() => onPageChange?.(pagination.total_pages)}
                  >
                    <i className="bi bi-chevron-double-right" />
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        )}
      </div>
    </>
  );
}
