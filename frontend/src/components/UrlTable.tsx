import {
  Button,
  Link,
  Pagination,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import type { UrlListItem } from '../types/api';

interface UrlTableProps {
  urls: UrlListItem[];
  onDelete: (alias: string) => void;
  page: number;
  numPages: number;
  onPageChange: (page: number) => void;
  loading?: boolean;
  busy?: boolean;
}

export function UrlTable({
  urls,
  onDelete,
  page,
  numPages,
  onPageChange,
  loading = false,
  busy = false,
}: UrlTableProps) {
  if (loading) {
    return (
      <Typography role="status" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
        Loading URLs…
      </Typography>
    );
  }

  if (urls.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
        No shortened URLs yet. Create one above to get started.
      </Typography>
    );
  }

  return (
    <>
      <TableContainer component={Paper} variant="outlined" sx={{ boxShadow: 'none' }}>
        <Table aria-label="Shortened URLs">
          <TableHead>
            <TableRow>
              <TableCell>Short URL</TableCell>
              <TableCell>Original URL</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {urls.map(({ alias, fullUrl, shortUrl }) => (
              <TableRow key={alias} hover>
                <TableCell>
                  <Link href={shortUrl} target="_blank" rel="noopener noreferrer" underline="hover">
                    {shortUrl}
                  </Link>
                </TableCell>
                <TableCell>
                  <Link
                    href={fullUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    color="text.secondary"
                    underline="hover"
                    sx={{ display: 'block', maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {fullUrl}
                  </Link>
                </TableCell>
                <TableCell align="right">
                  <Button color="error" size="small" disabled={busy} onClick={() => onDelete(alias)}>
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {numPages > 1 && (
        <Pagination
          aria-label="URL pages"
          count={numPages}
          page={page}
          disabled={busy}
          onChange={(_, selectedPage) => onPageChange(selectedPage)}
          sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}
        />
      )}
    </>
  );
}
