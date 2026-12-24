export function stubCookies(cookies: string): void {
  Object.defineProperty(document, 'cookie', { value: cookies, configurable: true });
}
