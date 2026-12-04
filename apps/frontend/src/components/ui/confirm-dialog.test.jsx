import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './confirm-dialog.jsx';

const TITLE = 'Delete \u201CEcho Dot\u201D?';

function renderDialog(props) {
  const handlers = { onConfirm: vi.fn(), onCancel: vi.fn() };
  render(
    <ConfirmDialog
      open
      title={TITLE}
      description="Its import history will be removed."
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

describe('ConfirmDialog', () => {
  it('renders nothing while closed', () => {
    renderDialog({ open: false });

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('names the item being deleted and explains the consequence', () => {
    renderDialog();

    expect(screen.getByRole('alertdialog', { name: TITLE })).toBeInTheDocument();
    expect(screen.getByText('Its import history will be removed.')).toBeInTheDocument();
  });

  it('focuses Cancel first so Enter never deletes by accident', () => {
    renderDialog();

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('calls onCancel for Cancel and onConfirm for Delete', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cancels with the Escape key and when the backdrop is clicked', async () => {
    const user = userEvent.setup();
    const { onCancel } = renderDialog();

    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    await user.click(screen.getByTestId('dialog-backdrop'));

    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('blocks every way out and shows progress while the action is running', async () => {
    const user = userEvent.setup();
    const { onCancel } = renderDialog({ loading: true });

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Deleting\u2026' })).toBeDisabled();

    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    await user.click(screen.getByTestId('dialog-backdrop'));

    expect(onCancel).not.toHaveBeenCalled();
  });

  it('shows a failure message inside the dialog', () => {
    renderDialog({ errorMessage: 'Wait for the import to finish.' });

    expect(screen.getByRole('alert')).toHaveTextContent('Wait for the import to finish.');
  });
});
