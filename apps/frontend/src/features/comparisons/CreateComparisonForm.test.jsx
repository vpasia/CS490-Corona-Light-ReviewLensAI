import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api.js';
import CreateComparisonForm from './CreateComparisonForm.jsx';
import { createComparison } from './comparisonsApi.js';

vi.mock('./comparisonsApi.js', () => ({ createComparison: vi.fn() }));

const products = [
  { productId: 'A', productName: 'Headphones' },
  { productId: 'B', productName: 'Speaker' },
];

function showForm(onSaved = vi.fn()) {
  render(<CreateComparisonForm products={products} onClose={vi.fn()} onSaved={onSaved} />);
  return onSaved;
}

beforeEach(() => {
  createComparison.mockReset();
});

describe('CreateComparisonForm', () => {
  it('saves a trimmed name and two selected analyses once', async () => {
    const user = userEvent.setup();
    const onSaved = showForm();
    createComparison.mockResolvedValue({
      comparisonId: 'C1',
      name: 'Headphones vs speaker',
      firstAnalysisId: 'A',
      secondAnalysisId: 'B',
    });

    await user.type(
      screen.getByRole('textbox', { name: 'Comparison name' }),
      '  Headphones vs speaker  ',
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'B');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith({
        comparisonId: 'C1',
        name: 'Headphones vs speaker',
        firstAnalysisId: 'A',
        secondAnalysisId: 'B',
      }),
    );
    expect(createComparison).toHaveBeenCalledTimes(1);
    expect(createComparison).toHaveBeenCalledWith({
      name: 'Headphones vs speaker',
      firstAnalysisId: 'A',
      secondAnalysisId: 'B',
    });
  });

  it('shows field errors and focuses the first invalid field', async () => {
    const user = userEvent.setup();
    showForm();
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(screen.getByRole('textbox', { name: 'Comparison name' })).toHaveFocus();
    expect(screen.getByText('Enter a comparison name.')).toBeInTheDocument();
    expect(createComparison).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'x'.repeat(201));
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(screen.getByText('Use 200 characters or fewer.')).toBeInTheDocument();
  });

  it('requires two different analyses', async () => {
    const user = userEvent.setup();
    showForm();
    await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'Pair');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(screen.getByRole('combobox', { name: 'First analysis' })).toHaveFocus();
    await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'A');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(screen.getByText('Choose a different second analysis.')).toBeInTheDocument();
    expect(createComparison).not.toHaveBeenCalled();
  });

  it('maps a server field error and preserves the form values', async () => {
    const user = userEvent.setup();
    showForm();
    createComparison.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Check the comparison details.',
        details: [{ field: 'name', message: 'Choose another name.' }],
      }),
    );
    await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'Pair');
    await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'B');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(await screen.findByText('Choose another name.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Comparison name' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Comparison name' })).toHaveValue('Pair');
    expect(screen.getByRole('combobox', { name: 'First analysis' })).toHaveValue('A');
  });

  it('shows an eligibility failure without losing selections', async () => {
    const user = userEvent.setup();
    showForm();
    createComparison.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'REVIEWS_NOT_READY',
        message: 'Import or reimport reviews for both analyses before saving a comparison.',
      }),
    );
    await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'Pair');
    await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'B');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(await screen.findByText(/Import or reimport reviews/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Second analysis' })).toHaveValue('B');
  });

  it('shows a usable message after a network failure', async () => {
    const user = userEvent.setup();
    showForm();
    createComparison.mockRejectedValue(new Error('fetch failed'));
    await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'Pair');
    await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'B');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(
      await screen.findByText('Could not save this comparison. Please try again.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Comparison name' })).toHaveValue('Pair');
  });

  it('disables the form while a request is pending', async () => {
    const user = userEvent.setup();
    showForm();
    createComparison.mockReturnValue(new Promise(() => {}));
    await user.type(screen.getByRole('textbox', { name: 'Comparison name' }), 'Pair');
    await user.selectOptions(screen.getByRole('combobox', { name: 'First analysis' }), 'A');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Second analysis' }), 'B');
    await user.click(screen.getByRole('button', { name: 'Save comparison' }));
    expect(screen.getByRole('button', { name: /Saving/ })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Comparison name' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('button', { name: /Saving/ }).closest('form'));
    expect(createComparison).toHaveBeenCalledTimes(1);
  });
});
