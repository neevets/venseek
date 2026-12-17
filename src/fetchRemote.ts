interface ParsedUrl {
  platform: 'github' | 'codeberg' | 'radicle'
  apiUrl: string
  filename: string
  raw: boolean
}

function parseRemoteUrl(url: string): ParsedUrl | null {
  let m: RegExpMatchArray | null

  // GitHub blob: github.com/owner/repo/blob/ref/path
  m = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+?)(?:\?.*)?$/)
  if (m) {
    const [, owner, repo, ref, path] = m
    return {
      platform: 'github',
      apiUrl: `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${ref}`,
      filename: path!.split('/').at(-1)!,
      raw: false,
    }
  }

  // GitHub raw: raw.githubusercontent.com/owner/repo/ref/path
  m = url.match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+?)(?:\?.*)?$/)
  if (m) {
    return {
      platform: 'github',
      apiUrl: url.split('?')[0]!,
      filename: m[4]!.split('/').at(-1)!,
      raw: true,
    }
  }

  // Codeberg blob: codeberg.org/owner/repo/src/branch/branch/path
  m = url.match(/^https:\/\/codeberg\.org\/([^/]+)\/([^/]+)\/src\/branch\/([^/]+)\/(.+?)(?:\?.*)?$/)
  if (m) {
    const [, owner, repo, branch, path] = m
    return {
      platform: 'codeberg',
      apiUrl: `https://codeberg.org/api/v1/repos/${owner}/${repo}/contents/${path}?ref=${branch}`,
      filename: path!.split('/').at(-1)!,
      raw: false,
    }
  }

  // Codeberg raw: codeberg.org/owner/repo/raw/branch/branch/path
  m = url.match(/^https:\/\/codeberg\.org\/([^/]+)\/([^/]+)\/raw\/branch\/([^/]+)\/(.+?)(?:\?.*)?$/)
  if (m) {
    return {
      platform: 'codeberg',
      apiUrl: url.split('?')[0]!,
      filename: m[4]!.split('/').at(-1)!,
      raw: true,
    }
  }

  // Radicle: app.radicle.xyz/nodes/{node}/repos/{rid}/tree/{oid}/{path}
  m = url.match(/^https:\/\/app\.radicle\.xyz\/nodes\/([^/]+)\/repos\/(rad:[^/]+)\/tree\/([^/]+)\/(.+?)(?:\?.*)?$/)
  if (m) {
    const [, node, rid, oid, path] = m
    return {
      platform: 'radicle',
      apiUrl: `https://${node}/api/v1/repos/${rid}/blob/${oid}/${path}`,
      filename: path!.split('/').at(-1)!,
      raw: true,
    }
  }

  return null
}

export async function fetchRemoteFile(
  rawUrl: string,
  signal?: AbortSignal,
): Promise<{ name: string; content: string; size: number }> {
  const parsed = parseRemoteUrl(rawUrl.trim())
  if (!parsed) throw new Error('Paste a file URL from GitHub, Codeberg, or Radicle')

  const response = await fetch(parsed.apiUrl, { signal })
  if (!response.ok) {
    const detail =
      response.status === 404 ? 'file not found' :
      response.status === 401 || response.status === 403 ? 'access denied — private repo?' :
      `HTTP ${response.status}`
    throw new Error(`${parsed.platform}: ${detail}`)
  }

  let content: string
  if (parsed.raw) {
    content = await response.text()
  } else {
    const data = await response.json() as { content?: string }
    if (!data.content) throw new Error('No content in API response')
    content = atob(data.content.replace(/\n/g, ''))
  }

  if (content.includes('\0') || /\uFFFD/.test(content)) throw new Error('Not a text file')
  return { name: parsed.filename, content, size: content.length }
}
