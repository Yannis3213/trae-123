import { useState, useEffect } from 'preact/hooks'
import { route } from 'preact-router'
import { useAuth } from '../context/auth.jsx'
import { orderApi } from '../api.js'
import dayjs from 'dayjs'

const emptyBook = () => ({
  isbn: '',
  book_title: '',
  author: '',
  publisher: '',
  quantity: 1,
  unit_price: 0
})

export default function CreateOrder({ id }) {
  const { user } = useAuth()
  const isEdit = !!id && id !== 'new'

  const [form, setForm] = useState({
    title: '',
    description: '',
    priority: 'medium',
    deadline: '',
    supplier: '',
    books: [emptyBook()]
  })
  const [loading, setLoading] = useState(false)
  const [submitLoading, setSubmitLoading] = useState(false)
  const [alert, setAlert] = useState(null)

  useEffect(() => {
    if (isEdit) {
      loadOrder()
    }
  }, [id])

  const loadOrder = async () => {
    setLoading(true)
    try {
      const res = await orderApi.get(id)
      const order = res.data
      setForm({
        title: order.title,
        description: order.description || '',
        priority: order.priority,
        deadline: order.deadline ? dayjs(order.deadline).format('YYYY-MM-DDTHH:mm') : '',
        supplier: order.supplier || '',
        books: order.books?.length > 0 ? order.books.map(b => ({
          isbn: b.isbn || '',
          book_title: b.book_title,
          author: b.author || '',
          publisher: b.publisher || '',
          quantity: b.quantity,
          unit_price: b.unit_price
        })) : [emptyBook()]
      })
    } catch (err) {
      setAlert({ type: 'error', message: '加载采购单失败' })
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }))
  }

  const handleBookChange = (index, field, value) => {
    const newBooks = [...form.books]
    if (field === 'quantity' || field === 'unit_price') {
      value = parseInt(value) || 0
    }
    newBooks[index] = { ...newBooks[index], [field]: value }
    setForm(prev => ({ ...prev, books: newBooks }))
  }

  const addBook = () => {
    setForm(prev => ({ ...prev, books: [...prev.books, emptyBook()] }))
  }

  const removeBook = (index) => {
    if (form.books.length <= 1) return
    const newBooks = form.books.filter((_, i) => i !== index)
    setForm(prev => ({ ...prev, books: newBooks }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!form.title.trim()) {
      setAlert({ type: 'error', message: '请输入采购单标题' })
      return
    }

    const validBooks = form.books.filter(b => b.book_title.trim())
    if (validBooks.length === 0) {
      setAlert({ type: 'error', message: '请至少添加一本图书' })
      return
    }

    setSubmitLoading(true)
    try {
      const payload = {
        ...form,
        books: validBooks,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null
      }

      let res
      if (isEdit) {
        res = await orderApi.update(id, payload)
      } else {
        res = await orderApi.create(payload)
      }

      setAlert({ type: 'success', message: isEdit ? '更新成功' : '创建成功' })
      setTimeout(() => {
        route(`/orders/${res.data.id}`)
      }, 1000)
    } catch (err) {
      setAlert({
        type: 'error',
        message: err.response?.data?.detail || (isEdit ? '更新失败' : '创建失败')
      })
    } finally {
      setSubmitLoading(false)
    }
  }

  const totalCount = form.books.reduce((sum, b) => sum + (b.quantity || 0), 0)
  const totalAmount = form.books.reduce((sum, b) => sum + (b.quantity || 0) * (b.unit_price || 0), 0)

  if (loading) return <div class="loading">加载中...</div>

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
      {alert && (
        <div class={`alert alert-${alert.type}`}>
          {alert.message}
        </div>
      )}

      <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button class="btn btn-sm btn-outline" onClick={() => route('/')}>
          ← 返回列表
        </button>
      </div>

      <div class="table-container" style={{ padding: '24px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '24px' }}>
          {isEdit ? '✏️ 编辑采购单' : '➕ 新建采购单'}
        </h2>

        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label class="form-label">采购单标题 *</label>
            <input
              type="text"
              class="form-input"
              value={form.title}
              onChange={(e) => handleChange('title', e.target.value)}
              placeholder="请输入采购单标题"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label">采购说明</label>
            <textarea
              class="form-input form-textarea"
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="请输入采购说明..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
            <div class="form-group">
              <label class="form-label">优先级</label>
              <select
                class="form-input"
                value={form.priority}
                onChange={(e) => handleChange('priority', e.target.value)}
              >
                <option value="low">低</option>
                <option value="medium">中</option>
                <option value="high">高</option>
                <option value="urgent">紧急</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">截止时间</label>
              <input
                type="datetime-local"
                class="form-input"
                value={form.deadline}
                onChange={(e) => handleChange('deadline', e.target.value)}
              />
            </div>

            <div class="form-group">
              <label class="form-label">供应商</label>
              <input
                type="text"
                class="form-input"
                value={form.supplier}
                onChange={(e) => handleChange('supplier', e.target.value)}
                placeholder="请输入供应商"
              />
            </div>
          </div>

          <div class="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <label class="form-label" style={{ margin: 0 }}>📖 图书清单</label>
              <button type="button" class="btn btn-sm btn-outline" onClick={addBook}>
                ➕ 添加图书
              </button>
            </div>

            {form.books.map((book, index) => (
              <div key={index} class="book-input-row">
                <input
                  type="text"
                  class="form-input"
                  placeholder="书名 *"
                  value={book.book_title}
                  onChange={(e) => handleBookChange(index, 'book_title', e.target.value)}
                />
                <input
                  type="text"
                  class="form-input"
                  placeholder="ISBN"
                  value={book.isbn}
                  onChange={(e) => handleBookChange(index, 'isbn', e.target.value)}
                />
                <input
                  type="text"
                  class="form-input"
                  placeholder="作者"
                  value={book.author}
                  onChange={(e) => handleBookChange(index, 'author', e.target.value)}
                />
                <input
                  type="number"
                  class="form-input"
                  placeholder="数量"
                  min="1"
                  value={book.quantity}
                  onChange={(e) => handleBookChange(index, 'quantity', e.target.value)}
                />
                <input
                  type="number"
                  class="form-input"
                  placeholder="单价(元)"
                  min="0"
                  value={book.unit_price}
                  onChange={(e) => handleBookChange(index, 'unit_price', e.target.value)}
                />
                <button
                  type="button"
                  class="btn btn-sm btn-secondary"
                  onClick={() => removeBook(index)}
                  disabled={form.books.length <= 1}
                >
                  ×
                </button>
              </div>
            ))}

            <div style={{
              marginTop: '16px',
              padding: '12px',
              background: '#f9fafb',
              borderRadius: '6px',
              fontSize: '14px',
              display: 'flex',
              gap: '24px',
              justifyContent: 'flex-end'
            }}>
              <span>图书总数：<strong>{totalCount} 册</strong></span>
              <span>总金额：<strong style={{ color: '#dc2626' }}>¥{totalAmount.toLocaleString()}</strong></span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '24px' }}>
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => route('/')}
              disabled={submitLoading}
            >
              取消
            </button>
            <button
              type="submit"
              class="btn btn-primary"
              disabled={submitLoading}
            >
              {submitLoading ? '提交中...' : (isEdit ? '保存修改' : '创建采购单')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
