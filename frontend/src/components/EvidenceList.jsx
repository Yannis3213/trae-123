import { Space, Tooltip, Tag } from 'antd'

function normalizeEvidenceList(val) {
  if (!val) return []
  if (!Array.isArray(val)) return []
  return val.map((item) => {
    if (typeof item === 'string') {
      return { name: extractFileName(item), url: item }
    }
    if (item && typeof item === 'object') {
      const url = item.url || ''
      return { name: item.name || extractFileName(url) || '证据文件', url }
    }
    return null
  }).filter(Boolean)
}

function extractFileName(url) {
  if (!url || typeof url !== 'string') return ''
  const parts = url.split('/')
  const last = parts[parts.length - 1] || ''
  return last.replace(/^\d+-[a-z0-9]{6}-/, '') || last
}

function EvidenceList({ data, maxShow = 3 }) {
  const list = normalizeEvidenceList(data)
  if (list.length === 0) return <span style={{ color: '#bfbfbf' }}>-</span>
  if (list.length <= maxShow) {
    return (
      <Space direction="vertical" size={4}>
        {list.map((item, idx) => (
          <a
            key={idx}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.preventDefault()}
            style={{ fontSize: 12 }}
          >
            📎 {item.name}
          </a>
        ))}
      </Space>
    )
  }
  return (
    <Tooltip
      title={
        <Space direction="vertical" size={4}>
          {list.map((item, idx) => (
            <span key={idx}>📎 {item.name}</span>
          ))}
        </Space>
      }
    >
      <Tag color="blue" style={{ margin: 0, cursor: 'default' }}>
        📎 {list.length} 个
      </Tag>
    </Tooltip>
  )
}

export { normalizeEvidenceList, extractFileName, EvidenceList }
export default EvidenceList
