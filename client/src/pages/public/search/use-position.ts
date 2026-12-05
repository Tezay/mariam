import { useCallback, useState } from 'react';
import type { Position } from './search-params';

export type PositionState =
  | { status: 'idle' | 'locating' | 'unavailable'; position: null }
  | { status: 'located'; position: Position };

// About a kilometre: enough to sort restaurants, too coarse to tell where someone lives.
const round = (value: number) => Math.round(value * 100) / 100;

/** The visitor's position, asked on demand and kept in memory only. */
export function usePosition() {
  const [state, setState] = useState<PositionState>({ status: 'idle', position: null });

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'unavailable', position: null });
      return;
    }
    setState({ status: 'locating', position: null });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setState({
          status: 'located',
          position: [round(coords.latitude), round(coords.longitude)],
        }),
      () => setState({ status: 'unavailable', position: null }),
      { maximumAge: 600_000, timeout: 15_000 }
    );
  }, []);

  const forget = useCallback(() => setState({ status: 'idle', position: null }), []);

  return { ...state, locate, forget };
}
