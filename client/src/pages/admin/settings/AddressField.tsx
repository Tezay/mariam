import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { banApi, type BanSuggestion } from '@/lib/api/geocoding';
import type { SettingsState } from './useSettingsState';

const TYPING_PAUSE_MS = 300;

export function AddressField({ state }: { state: SettingsState }) {
  const { form, update, addressUnlocated, addressSearchDown, setAddressSearchDown } = state;
  const [suggestions, setSuggestions] = useState<BanSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined);
  const typed = useRef('');
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => () => clearTimeout(pending.current), []);

  const search = async (text: string) => {
    try {
      const found = await banApi.search(text);
      if (typed.current !== text) return;
      setAddressSearchDown(false);
      setSuggestions(found);
      setOpen(true);
    } catch {
      if (typed.current === text) setAddressSearchDown(true);
    }
  };

  const type = (text: string) => {
    typed.current = text;
    clearTimeout(pending.current);
    setSuggestions([]);
    update({
      addressLabel: text,
      addressLat: null,
      addressLon: null,
      addressCity: null,
      addressPostcode: null,
    });
    if (text) pending.current = setTimeout(() => search(text), TYPING_PAUSE_MS);
  };

  const choose = (address: BanSuggestion) => {
    field.current?.focus();
    typed.current = '';
    setSuggestions([]);
    update({
      addressLabel: address.label,
      addressLat: address.lat,
      addressLon: address.lon,
      addressCity: address.city,
      addressPostcode: address.postcode,
    });
  };

  return (
    <div>
      <Label htmlFor="address">Adresse</Label>
      <div
        className="relative"
        onFocus={() => setOpen(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
        }}
      >
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={field}
          id="address"
          value={form.addressLabel}
          className="pl-9"
          placeholder="Rechercher une adresse…"
          autoComplete="off"
          maxLength={300}
          aria-describedby="address-help"
          onChange={(event) => type(event.target.value)}
        />
        {open && suggestions.length > 0 && (
          <ul
            aria-label="Adresses proposées"
            className="absolute z-50 mt-1 w-full overflow-hidden rounded-lg border border-border bg-popover shadow-lg"
          >
            {suggestions.map((address, index) => (
              <li key={index}>
                <button
                  type="button"
                  // Safari does not focus a clicked button: the field would lose the focus to
                  // nothing, and close the list before the click.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(address)}
                  className="w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  {address.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div id="address-help">
        {addressUnlocated && addressSearchDown && (
          <p className="mt-1 text-xs text-muted-foreground">
            La recherche d'adresses ne répond pas. Vous pouvez enregistrer celle-ci : le restaurant
            sera absent de la carte tant que son adresse n'est pas choisie dans la liste.
          </p>
        )}
        {addressUnlocated && !addressSearchDown && (
          <p className="mt-1 text-xs text-destructive">
            Sélectionnez une adresse dans la liste pour la valider.
          </p>
        )}
        {form.addressLat !== null && form.addressLon !== null && (
          <p className="mt-1 text-xs text-muted-foreground">
            {form.addressLat.toFixed(5)}, {form.addressLon.toFixed(5)}
          </p>
        )}
      </div>
    </div>
  );
}
