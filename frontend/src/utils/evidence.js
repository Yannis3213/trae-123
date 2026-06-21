export const EVIDENCE_PREFIX = '/uploads/'

export function generateEvidenceUrl(fileName) {
  const safeName = String(fileName || 'unnamed').replace(/[\\/:*?"<>|]/g, '_')
  return `${EVIDENCE_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`
}

export function extractEvidenceUrls(fileList) {
  if (!Array.isArray(fileList)) return []
  return fileList
    .filter((f) => f && (f.url || f.name))
    .map((f) => {
      if (f.url && typeof f.url === 'string' && f.url.trim()) {
        return f.url.trim()
      }
      return generateEvidenceUrl(f.name)
    })
}

export function buildUploadState(initialUrls) {
  const urls = Array.isArray(initialUrls) ? initialUrls : []
  return urls.map((url, i) => ({
    uid: i,
    name: extractFileName(url) || `证据文件${i + 1}`,
    status: 'done',
    url
  }))
}

export function handleFileListChange(newList) {
  if (!Array.isArray(newList)) return []
  return newList.map((f) => {
    if (f && f.status === 'done' && !f.url) {
      return { ...f, url: generateEvidenceUrl(f.name) }
    }
    return f
  })
}

function extractFileName(url) {
  if (!url || typeof url !== 'string') return ''
  const parts = url.split('/')
  const last = parts[parts.length - 1] || ''
  const clean = last.replace(/^\d+-[a-z0-9]{6}-/, '')
  return clean || last
}
