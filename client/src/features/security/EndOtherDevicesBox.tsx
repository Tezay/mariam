import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

export function EndOtherDevicesBox({
  checked,
  onCheckedChange,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id="end-other-devices"
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        className="mt-0.5"
      />
      <div className="grid">
        <Label htmlFor="end-other-devices" className="cursor-pointer">
          Déconnecter mes autres appareils
        </Label>
        <p className="text-xs text-muted-foreground">Ils devront se reconnecter.</p>
      </div>
    </div>
  );
}
