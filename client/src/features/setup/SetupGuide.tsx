import { useState } from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSidebar } from '@/contexts/SidebarContext';
import { useSitePage, useSiteRef } from '@/contexts/SiteContext';
import { ACCOUNT_PATH } from '@/lib/dashboard-routes';
import { publicPageUrl } from '@/lib/public-page';
import { cn } from '@/lib/utils';
import { SETUP, type SetupKey } from './setup-steps';
import type { SetupStep } from './useSiteTodo';

function Ring({
  done,
  total,
  size,
  children,
}: {
  done: number;
  total: number;
  size: number;
  children?: React.ReactNode;
}) {
  const stroke = size > 40 ? 5 : 3;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - done / total)}
          className="stroke-primary transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      {children && (
        <span className="absolute inset-0 flex items-center justify-center">{children}</span>
      )}
    </span>
  );
}

function doneKeys(steps: SetupStep[]): Set<SetupKey> {
  return new Set(steps.filter((step) => step.done).map((step) => step.key));
}

function progress(steps: SetupStep[]) {
  const done = steps.filter((step) => step.done).length;
  return { done, total: steps.length, next: steps.find((step) => !step.done) };
}

export function SetupTrigger({
  steps,
  onOpen,
  place,
}: {
  steps: SetupStep[];
  onOpen: () => void;
  place: 'sidebar' | 'topbar';
}) {
  const { isCollapsed } = useSidebar();
  const { done, total } = progress(steps);
  const label = `Démarrage : ${done} sur ${total}`;

  if (place === 'topbar') {
    return (
      <button
        type="button"
        data-tour="setup-mobile"
        onClick={onOpen}
        aria-label={label}
        className="flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2 text-xs font-semibold text-primary hover:bg-muted sidebar:hidden"
      >
        <Ring done={done} total={total} size={22} />
        {done}/{total}
      </button>
    );
  }

  if (isCollapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-tour="setup"
            onClick={onOpen}
            aria-label={label}
            className="flex w-full justify-center rounded-lg py-2 hover:bg-muted"
          >
            <Ring done={done} total={total} size={28} />
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {label}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <button
      type="button"
      data-tour="setup"
      onClick={onOpen}
      aria-label={label}
      className="flex w-full items-center gap-3 rounded-lg border border-border bg-background px-3 py-2.5 text-left transition-colors hover:bg-muted"
    >
      <Ring done={done} total={total} size={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">Démarrage</span>
        <span className="block truncate text-xs text-muted-foreground">
          {done} {done > 1 ? 'étapes' : 'étape'} sur {total}
        </span>
      </span>
    </button>
  );
}

function StepAction({ step, onGo }: { step: SetupKey; onGo: () => void }) {
  const sitePage = useSitePage();
  const site = useSiteRef();
  const { action, icon: Icon, page, anchor } = SETUP[step];
  const hash = anchor ? `#${anchor}` : '';
  const content = (
    <>
      <Icon className="h-4 w-4" />
      {action}
    </>
  );
  if (page === 'tv') {
    return (
      <Button asChild size="sm">
        <a
          href={`${publicPageUrl(site.org, site.site)}/tv`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onGo}
        >
          {content}
        </a>
      </Button>
    );
  }
  return (
    <Button asChild size="sm">
      <Link to={`${page === ACCOUNT_PATH ? page : sitePage(page)}${hash}`} onClick={onGo}>
        {content}
      </Link>
    </Button>
  );
}

export function SetupPanel({
  steps,
  open,
  onOpenChange,
}: {
  steps: SetupStep[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { done, total, next } = progress(steps);
  // Undefined until a step is chosen: the next one to take opens on its own.
  const [chosen, setChosen] = useState<SetupKey | null>();
  const expanded = chosen === undefined ? next?.key : chosen;
  const groups = [...new Set(steps.map((step) => SETUP[step.key].group))];
  // The steps taken since the panel was last closed get their check drawn.
  const [seen, setSeen] = useState(() => doneKeys(steps));
  const reducedMotion = useReducedMotion();

  const change = (value: boolean) => {
    if (!value) {
      setChosen(undefined);
      setSeen(doneKeys(steps));
    }
    onOpenChange(value);
  };

  return (
    <Sheet open={open} onOpenChange={change}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="flex-row items-center gap-4 space-y-0 border-b border-border p-5 text-left">
          <Ring done={done} total={total} size={56}>
            <span className="text-sm font-bold text-foreground">
              {`${Math.round((done / total) * 100)}\u00a0%`}
            </span>
          </Ring>
          <div>
            <SheetTitle>Pour bien démarrer</SheetTitle>
            <SheetDescription>
              {done === total
                ? 'Toutes les étapes sont franchies'
                : `${done} ${done > 1 ? 'étapes franchies' : 'étape franchie'} sur ${total}`}
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto p-3">
          {groups.map((group) => (
            <section key={group}>
              <h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{group}</h3>
              <ol>
                {steps
                  .filter((step) => SETUP[step.key].group === group)
                  .map((step) => {
                    const info = SETUP[step.key];
                    const isOpen = expanded === step.key;
                    return (
                      <li key={step.key}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={() => setChosen(isOpen ? null : step.key)}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left text-sm hover:bg-muted"
                        >
                          {step.done ? (
                            <motion.span
                              data-testid={`step-done-${step.key}`}
                              initial={seen.has(step.key) || reducedMotion ? false : { scale: 0.3 }}
                              animate={{ scale: 1 }}
                              transition={{ type: 'spring', stiffness: 500, damping: 15 }}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"
                            >
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </motion.span>
                          ) : (
                            <span
                              className={cn(
                                'h-5 w-5 shrink-0 rounded-full border-2',
                                isOpen ? 'border-primary' : 'border-muted-foreground/30'
                              )}
                            />
                          )}
                          <span
                            className={cn(
                              'flex-1',
                              step.done
                                ? 'text-muted-foreground line-through'
                                : 'font-medium text-foreground'
                            )}
                          >
                            {info.label}
                          </span>
                          <ChevronDown
                            className={cn(
                              'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
                              isOpen && 'rotate-180'
                            )}
                          />
                        </button>
                        {isOpen && (
                          <div className="space-y-3 pb-3 pl-10 pr-2">
                            <p className="text-sm text-muted-foreground">{info.description}</p>
                            <StepAction step={step.key} onGo={() => change(false)} />
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ol>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
