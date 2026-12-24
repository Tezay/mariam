import { useState } from 'react';
import { expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function Row() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Modifier</button>
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => setOpen(true)}>Renommer</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Nom</DialogTitle>
            <DialogDescription>Le nom du site.</DialogDescription>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

it('gives the focus back to the button that opened a dialog', async () => {
  render(<Row />);
  await userEvent.click(screen.getByRole('button', { name: 'Modifier' }));
  await userEvent.keyboard('{Escape}');

  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Modifier' }))
  );
});

it('gives it back to the button of the menu the dialog was opened from', async () => {
  render(<Row />);
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Renommer' }));
  await screen.findByRole('dialog');
  await userEvent.keyboard('{Escape}');

  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Actions' }))
  );
});

function Duplicate() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => setOpen(true)}>Dupliquer</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor />
        <PopoverContent>
          <button>Copier</button>
        </PopoverContent>
      </Popover>
    </>
  );
}

it('leaves the focus in a popover opened from a menu, which would close without it', async () => {
  render(<Duplicate />);
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Dupliquer' }));
  await new Promise((resolve) => setTimeout(resolve, 100));

  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Copier' }));
});
