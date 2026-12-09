import { useState } from 'react';
import { Type } from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { DisplaySettings } from '@/features/display/DisplaySettings';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

const TITLE = 'Affichage';
const DESCRIPTION = 'Thème, contraste et lecture. Ces réglages restent sur cet appareil.';

function DisplayPanel({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const wide = useMediaQuery('(min-width: 1024px)');
  const settings = open && <DisplaySettings tone="public" />;

  if (wide) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 overflow-y-auto border-site-line bg-site-surface p-0 text-site-text sm:max-w-md"
        >
          <SheetHeader className="border-b border-site-line p-6 text-left">
            <SheetTitle className="text-site-text">{TITLE}</SheetTitle>
            <SheetDescription className="text-site-subtle">{DESCRIPTION}</SheetDescription>
          </SheetHeader>
          <div className="p-6">{settings}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="flex max-h-[92vh] flex-col bg-site-surface text-site-text">
        <DrawerHeader className="px-5 pb-3 pt-2 text-left">
          <DrawerTitle>{TITLE}</DrawerTitle>
          <DrawerDescription className="text-site-subtle">{DESCRIPTION}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-5 pb-8">{settings}</div>
      </DrawerContent>
    </Drawer>
  );
}

/** Opens the reading settings: an icon in a header, a link in the footer. */
export function DisplayButton({
  variant,
  className,
}: {
  variant: 'icon' | 'link';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={variant === 'icon' ? 'Affichage et accessibilité' : undefined}
        className={cn(
          variant === 'icon'
            ? 'flex h-11 w-11 items-center justify-center rounded-full text-site-subtle transition-colors hover:bg-site-raised hover:text-site-text'
            : 'py-3 hover:text-site-text',
          className
        )}
      >
        {variant === 'icon' ? (
          <Type aria-hidden className="h-5 w-5" />
        ) : (
          'Affichage et accessibilité'
        )}
      </button>
      <DisplayPanel open={open} onOpenChange={setOpen} />
    </>
  );
}
