import { useState, useRef } from 'react';
import { banApi, BanSuggestion } from '@/lib/api/geocoding';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { MapPin } from 'lucide-react';
import { FORMULAS } from '@/lib/site-profile';
import { validateSiteName, validateEmail, validatePhone } from './settings-shared';
import type { SettingsState } from './useSettingsState';

export function InfosTab({ state }: { state: SettingsState }) {
  const {
    name,
    setName,
    formulas,
    setFormulas,
    nameError,
    setNameError,
    addressLabel,
    setAddressLabel,
    setAddressLat,
    setAddressLon,
    setAddressCity,
    setAddressPostcode,
    addressLat,
    addressLon,
    addressConfirmed,
    setAddressConfirmed,
    email,
    setEmail,
    emailError,
    setEmailError,
    phone,
    setPhone,
    phoneError,
    setPhoneError,
  } = state;

  const [banSuggestions, setBanSuggestions] = useState<BanSuggestion[]>([]);
  const [banOpen, setBanOpen] = useState(false);
  const banDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Informations générales</CardTitle>
          <CardDescription>Nom et coordonnées du restaurant</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="name">Nom du restaurant</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              onBlur={(e) => setNameError(validateSiteName(e.target.value))}
              placeholder="Restaurant Universitaire"
              className={nameError ? 'border-destructive focus-visible:ring-destructive' : ''}
            />
            {nameError ? (
              <p className="mt-1 text-xs text-destructive">{nameError}</p>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                Il s'affiche sur le menu public et dans les invitations envoyées par e-mail.
              </p>
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Formules</legend>
            <p className="mb-3 mt-1 text-xs text-muted-foreground">
              Cochez ce que le restaurant propose : les étudiants peuvent filtrer leur recherche par
              formule.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {FORMULAS.map(({ id, label, icon: Icon }) => (
                <label
                  key={id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-border p-2 text-sm transition-colors hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    checked={formulas.includes(id)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      // In list order, as the server stores them: nothing looks unsaved after saving.
                      setFormulas((prev) =>
                        FORMULAS.map((f) => f.id).filter((f) =>
                          f === id ? checked : prev.includes(f)
                        )
                      );
                    }}
                    className="rounded"
                  />
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="address">Adresse</Label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="address"
                value={addressLabel}
                className="pl-9"
                placeholder="Rechercher une adresse…"
                autoComplete="off"
                onChange={(e) => {
                  const val = e.target.value;
                  setAddressLabel(val);
                  setAddressConfirmed(!val);
                  setAddressLat(null);
                  setAddressLon(null);
                  setAddressCity(null);
                  setAddressPostcode(null);
                  if (!val) {
                    setBanSuggestions([]);
                    setBanOpen(false);
                    return;
                  }
                  if (banDebounceRef.current) clearTimeout(banDebounceRef.current);
                  banDebounceRef.current = setTimeout(async () => {
                    const suggestions = await banApi.search(val);
                    setBanSuggestions(suggestions);
                    setBanOpen(suggestions.length > 0);
                  }, 300);
                }}
                onBlur={() => setTimeout(() => setBanOpen(false), 150)}
                onFocus={() => banSuggestions.length > 0 && setBanOpen(true)}
              />
              {banOpen && banSuggestions.length > 0 && (
                <ul className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg">
                  {banSuggestions.map((s, i) => (
                    <li
                      key={i}
                      className="cursor-pointer px-4 py-2.5 text-sm transition-colors hover:bg-muted"
                      onMouseDown={() => {
                        setAddressLabel(s.label);
                        setAddressLat(s.lat);
                        setAddressLon(s.lon);
                        setAddressCity(s.city);
                        setAddressPostcode(s.postcode);
                        setAddressConfirmed(true);
                        setBanSuggestions([]);
                        setBanOpen(false);
                      }}
                    >
                      {s.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {addressLabel && !addressConfirmed && (
              <p className="mt-1 text-xs text-destructive">
                Sélectionnez une adresse dans la liste pour la valider.
              </p>
            )}
            {addressConfirmed && addressLat != null && addressLon != null && (
              <p className="mt-1 text-xs text-muted-foreground">
                {addressLat.toFixed(5)}, {addressLon.toFixed(5)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="email">Adresse e-mail</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                onBlur={(e) => setEmailError(validateEmail(e.target.value))}
                placeholder="contact@ru.fr"
                className={emailError ? 'border-destructive focus-visible:ring-destructive' : ''}
              />
              {emailError && <p className="mt-1 text-xs text-destructive">{emailError}</p>}
            </div>
            <div>
              <Label htmlFor="phone">Téléphone</Label>
              <Input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (phoneError) setPhoneError(null);
                }}
                onBlur={(e) => setPhoneError(validatePhone(e.target.value))}
                placeholder="+33 1 23 45 67 89"
                className={phoneError ? 'border-destructive focus-visible:ring-destructive' : ''}
              />
              {phoneError && <p className="mt-1 text-xs text-destructive">{phoneError}</p>}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
