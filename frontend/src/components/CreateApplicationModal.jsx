import { createSignal } from 'solid-js'
import { api } from '../api.js'

export default function CreateApplicationModal({ onClose, onSuccess }) {
  const [form, setForm] = createSignal({
    title: '',
    borrower_library: '',
    lender_library: '',
    book_title: '',
    book_author: '',
    isbn: '',
    expected_return_date: ''
  })
  const [submitting, setSubmitting] = createSignal(false)
  const [error, setError] = createSignal('')

  const updateField = (field, value) => {
    setForm({ ...form(), [field]: value })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form().title || !form().borrower_library || !form().lender_library ||
        !form().book_title || !form().book_author) {
      setError('请填写必填项')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      await api.createApplication(form())
      onSuccess()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div class="modal-overlay" onClick={onClose}>
      <div class="modal" style="width: 560px;" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <h3>新建互借申请</h3>
          <button class="modal-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={handleSubmit}>
          <div class="modal-body">
            <div class="form-group">
              <label>申请标题 *</label>
              <input
                type="text"
                placeholder="如：北京大学图书馆-XXX申请"
                value={form().title}
                onInput={(e) => updateField('title', e.target.value)}
              />
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
              <div class="form-group">
                <label>借入馆 *</label>
                <input
                  type="text"
                  placeholder="如：北京大学图书馆"
                  value={form().borrower_library}
                  onInput={(e) => updateField('borrower_library', e.target.value)}
                />
              </div>
              <div class="form-group">
                <label>借出馆 *</label>
                <input
                  type="text"
                  placeholder="如：清华大学图书馆"
                  value={form().lender_library}
                  onInput={(e) => updateField('lender_library', e.target.value)}
                />
              </div>
            </div>
            <div class="form-group">
              <label>图书名称 *</label>
              <input
                type="text"
                placeholder="请输入书名"
                value={form().book_title}
                onInput={(e) => updateField('book_title', e.target.value)}
              />
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
              <div class="form-group">
                <label>作者 *</label>
                <input
                  type="text"
                  placeholder="请输入作者"
                  value={form().book_author}
                  onInput={(e) => updateField('book_author', e.target.value)}
                />
              </div>
              <div class="form-group">
                <label>ISBN</label>
                <input
                  type="text"
                  placeholder="可选"
                  value={form().isbn}
                  onInput={(e) => updateField('isbn', e.target.value)}
                />
              </div>
            </div>
            <div class="form-group">
              <label>预计归还日期</label>
              <input
                type="date"
                value={form().expected_return_date}
                onInput={(e) => updateField('expected_return_date', e.target.value)}
              />
            </div>

            {error() && <div class="alert alert-error">{error()}</div>}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" onClick={onClose}>取消</button>
            <button type="submit" class="btn btn-primary" disabled={submitting()}>
              {submitting() ? '创建中...' : '创建申请'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
