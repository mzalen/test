import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import type { Request, Response } from 'express'

dotenv.config()

const app = express()
const port = Number(process.env.PORT ?? 3001)
const githubToken = process.env.GITHUB_TOKEN

type GithubRepo = {
  id: number
  name: string
  html_url: string
  visibility?: string
  private: boolean
  updated_at: string
}

app.use(cors())
app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/repos', async (req: Request, res: Response) => {
  const org = typeof req.query.org === 'string' ? req.query.org.trim() : ''
  const page = Number(req.query.page ?? 0)
  const pageSize = Number(req.query.pageSize ?? 10)

  if (!org) {
    return res.status(400).json({ message: 'Organization is required.' })
  }

  if (!Number.isInteger(page) || page < 0) {
    return res.status(400).json({ message: 'Page must be a non-negative integer.' })
  }

  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    return res.status(400).json({ message: 'pageSize must be between 1 and 100.' })
  }

  const githubPage = page + 1

  try {
    const currentPageResponse = await fetchGithubRepos(org, githubPage, pageSize)

    if (currentPageResponse.status === 404) {
      return res.status(404).json({ message: 'Organization not found.' })
    }

    if (currentPageResponse.status === 401 || currentPageResponse.status === 403) {
      return res.status(currentPageResponse.status).json({
        message: 'GitHub request failed due to authentication or rate limiting.',
      })
    }

    if (!currentPageResponse.ok) {
      return res.status(502).json({ message: 'GitHub request failed.' })
    }

    const repos = (await currentPageResponse.json()) as GithubRepo[]
    const totalCount = await getTotalCount({
      org,
      pageSize,
      currentPage: githubPage,
      currentPageLength: repos.length,
      linkHeader: currentPageResponse.headers.get('link'),
    })

    return res.json({
      items: repos.map((repo) => ({
        id: repo.id,
        name: repo.name,
        htmlUrl: repo.html_url,
        visibility: repo.visibility ?? (repo.private ? 'private' : 'public'),
        updatedAt: repo.updated_at,
      })),
      page,
      pageSize,
      totalCount,
    })
  } catch (error) {
    console.error(error)
    return res.status(500).json({ message: 'Internal server error.' })
  }
})

type TotalCountParams = {
  org: string
  pageSize: number
  currentPage: number
  currentPageLength: number
  linkHeader: string | null
}

async function getTotalCount({
  org,
  pageSize,
  currentPage,
  currentPageLength,
  linkHeader,
}: TotalCountParams): Promise<number> {
  const lastPage = getPageNumberFromLinkHeader(linkHeader, 'last')

  if (lastPage === null) {
    return (currentPage - 1) * pageSize + currentPageLength
  }

  if (lastPage === currentPage) {
    return (lastPage - 1) * pageSize + currentPageLength
  }

  const lastPageResponse = await fetchGithubRepos(org, lastPage, pageSize)

  if (!lastPageResponse.ok) {
    throw new Error(`Failed to fetch last page for total count: ${lastPageResponse.status}`)
  }

  const lastPageRepos = (await lastPageResponse.json()) as GithubRepo[]

  return (lastPage - 1) * pageSize + lastPageRepos.length
}

async function fetchGithubRepos(org: string, page: number, pageSize: number) {
  const url = new URL(`https://api.github.com/orgs/${encodeURIComponent(org)}/repos`)
  url.searchParams.set('sort', 'full_name')
  url.searchParams.set('direction', 'asc')
  url.searchParams.set('page', String(page))
  url.searchParams.set('per_page', String(pageSize))

  const headers = new Headers({
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  })

  if (githubToken) {
    headers.set('Authorization', `Bearer ${githubToken}`)
  }

  return fetch(url, { headers })
}

function getPageNumberFromLinkHeader(linkHeader: string | null, rel: string): number | null {
  if (!linkHeader) {
    return null
  }

  for (const segment of linkHeader.split(',')) {
    const match = segment.match(/<([^>]+)>;\s*rel="([^"]+)"/)

    if (!match || match[2] !== rel) {
      continue
    }

    const url = new URL(match[1])
    const page = Number(url.searchParams.get('page'))

    return Number.isInteger(page) ? page : null
  }

  return null
}

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`)
})
