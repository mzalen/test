import { type FormEvent, useEffect, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Link,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material'

type RepoItem = {
  id: number
  name: string
  htmlUrl: string
  visibility: string
  updatedAt: string
}

type RepoResponse = {
  items: RepoItem[]
  page: number
  pageSize: number
  totalCount: number
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001'

export default function App() {
  const [orgInput, setOrgInput] = useState('github')
  const [activeOrg, setActiveOrg] = useState('github')
  const [reloadToken, setReloadToken] = useState(0)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState<RepoItem[]>([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const trimmedOrg = activeOrg.trim()

    if (!trimmedOrg) {
      setRows([])
      setCount(0)
      setError(null)
      return
    }

    const controller = new AbortController()

    async function loadRepos() {
      setLoading(true)
      setError(null)

      try {
        const params = new URLSearchParams({
          org: trimmedOrg,
          page: String(page),
          pageSize: String(pageSize),
        })

        const response = await fetch(`${API_BASE_URL}/api/repos?${params.toString()}`, {
          signal: controller.signal,
        })

        const data = (await response.json()) as RepoResponse | { message?: string }

        if (!response.ok) {
          const message =
            'message' in data && typeof data.message === 'string'
              ? data.message
              : 'Failed to fetch repositories.'
          throw new Error(message)
        }

        const repoData = data as RepoResponse

        setRows(repoData.items)
        setCount(repoData.totalCount)
      } catch (fetchError) {
        if (controller.signal.aborted) {
          return
        }

        setRows([])
        setCount(0)
        setError(
          fetchError instanceof Error ? fetchError.message : 'Failed to fetch repositories.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    void loadRepos()

    return () => {
      controller.abort()
    }
  }, [activeOrg, page, pageSize, reloadToken])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedOrg = orgInput.trim()

    if (!trimmedOrg) {
      setActiveOrg('')
      setRows([])
      setCount(0)
      setError('Organization is required.')
      return
    }

    setPage(0)
    setActiveOrg(trimmedOrg)
    setReloadToken((current) => current + 1)
  }

  return (
    <Container maxWidth="md" sx={{ py: 6 }}>
      <Paper component="form" onSubmit={handleSubmit} sx={{ p: 3 }}>
        <Stack spacing={3}>
          <Box>
            <Typography variant="h5">GitHub Organization Repositories</Typography>
            <Typography color="text.secondary" variant="body2">
              Minimal React + MUI UI with server-side pagination.
            </Typography>
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              fullWidth
              label="Organization"
              onChange={(event) => setOrgInput(event.target.value)}
              placeholder="github"
              value={orgInput}
            />
            <Button disabled={loading} sx={{ minWidth: 140 }} type="submit" variant="contained">
              Load Repos
            </Button>
          </Stack>

          {error ? <Alert severity="error">{error}</Alert> : null}

          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Visibility</TableCell>
                  <TableCell>Updated</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell align="center" colSpan={3} sx={{ py: 4 }}>
                      <CircularProgress size={24} />
                    </TableCell>
                  </TableRow>
                ) : rows.length > 0 ? (
                  rows.map((repo) => (
                    <TableRow hover key={repo.id}>
                      <TableCell>
                        <Link href={repo.htmlUrl} rel="noreferrer" target="_blank" underline="hover">
                          {repo.name}
                        </Link>
                      </TableCell>
                      <TableCell sx={{ textTransform: 'capitalize' }}>{repo.visibility}</TableCell>
                      <TableCell>{formatDate(repo.updatedAt)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell align="center" colSpan={3} sx={{ py: 4 }}>
                      No repositories to display.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination
              component="div"
              count={count}
              onPageChange={(_event, nextPage) => setPage(nextPage)}
              onRowsPerPageChange={(event) => {
                setPageSize(Number(event.target.value))
                setPage(0)
              }}
              page={page}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[5, 10, 25]}
            />
          </TableContainer>
        </Stack>
      </Paper>
    </Container>
  )
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString()
}
