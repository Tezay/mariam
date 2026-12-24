import type { Config } from '@react-router/dev/config';

export default {
  appDirectory: 'src',
  ssr: true,
  // Discovered lazily, a page not visited yet asks the server for its route, and opens on an
  // error while a deployment replaces that server.
  routeDiscovery: { mode: 'initial' },
} satisfies Config;
