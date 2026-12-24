import { useLocation, useParams } from 'react-router';

/** The token of a link, emailed or shown as a QR code, after its `#`: a browser sends that part to no server. */
export function useLinkToken(): string | undefined {
  const { hash } = useLocation();
  // The links sent by 0.24.0 carry it in the path, and serve until they expire.
  const { token } = useParams<{ token: string }>();
  return hash.slice(1) || token;
}
