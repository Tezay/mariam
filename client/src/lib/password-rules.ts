/** What a new password still lacks. Mirrors `User.validate_password_strength` on the server. */
export function missingFromPassword(password: string): string[] {
  const missing: string[] = [];
  if (password.length < 12) missing.push('Au moins 12 caractères');
  if (!/[A-Z]/.test(password)) missing.push('Une majuscule');
  if (!/[a-z]/.test(password)) missing.push('Une minuscule');
  if (!/\d/.test(password)) missing.push('Un chiffre');
  if (!/[!@#$%^&*(),.?":{}|<>_\-+=[\]\\;'`~]/.test(password)) missing.push('Un caractère spécial');
  return missing;
}
